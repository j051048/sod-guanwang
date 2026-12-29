import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Pool } from 'pg';
import { newReference, sameRequest, type Inquiry } from './inquiry';

let database: Promise<Pool> | undefined;

export function pool() {
  if (database) return database;
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error('Database is not configured');
  // Share initialization across the first wave of submissions. Local previews
  // and health checks without a mail queue never need the database driver.
  database = import('pg').then(({ Pool }) => {
    const db = new Pool({
      connectionString,
      max: 4,
      connectionTimeoutMillis: 4000,
      statement_timeout: 5000,
      query_timeout: 6500,
      idleTimeoutMillis: 30000,
    });
    db.on('error', () => console.error('[inquiry] idle database connection lost'));
    return db;
  }).catch(error => {
    database = undefined;
    throw error;
  });
  return database;
}

async function writeOnline(data: Inquiry) {
  const db = await pool();
  const inserted = await db.query<{ reference: string }>(
    'INSERT INTO public.inquiries(request_id,reference,intent,contact,city,message) ' +
    'VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (request_id) DO NOTHING RETURNING reference',
    [data.requestId, newReference(), data.intent, data.contact, data.city, data.message],
  );
  if (inserted.rows.length) return inserted.rows[0].reference;

  // A second statement sees an overlapping transaction that has now committed.
  const duplicate = await db.query(
    'SELECT reference,intent,contact,city,message FROM public.inquiries WHERE request_id=$1',
    [data.requestId],
  );
  sameRequest(duplicate.rows[0], data);
  return duplicate.rows[0].reference as string;
}

// Share only in-flight writes per storage mode. Later retries always consult
// durable storage, and the database remains authoritative across processes.
function coalesce(write: (data: Inquiry) => Promise<string>) {
  const pending = new Map<string, { data: Inquiry; receipt: Promise<string> }>();
  return async (data: Inquiry) => {
    const inFlight = pending.get(data.requestId);
    if (inFlight) {
      sameRequest(inFlight.data, data);
      return inFlight.receipt;
    }
    const receipt = write(data);
    pending.set(data.requestId, { data, receipt });
    try {
      return await receipt;
    } finally {
      pending.delete(data.requestId);
    }
  };
}

export const saveOnline = coalesce(writeOnline);
export const saveLocal = coalesce(writeLocal);

async function writeLocal(data: Inquiry) {
  const directory = join(process.cwd(), '.data', 'inquiries');
  const reference = newReference();
  const target = join(directory, data.requestId + '.json');
  const record = { ...data, reference, createdAt: new Date().toISOString(), consentVersion: 'v1' };
  const save = () => writeFile(target, JSON.stringify(record) + '\n', { flag: 'wx', flush: true, mode: 0o600 });
  try {
    await save().catch(async error => {
      if (error.code !== 'ENOENT') throw error;
      await mkdir(directory, { recursive: true, mode: 0o700 });
      await save();
    });
    return reference;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    const previous = JSON.parse(await readFile(target, 'utf8'));
    sameRequest(previous, data);
    return previous.reference as string;
  }
}

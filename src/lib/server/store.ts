import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Pool } from 'pg';
import { newReference, sameRequest, type Inquiry } from './inquiry';

let database: Pool | undefined;

export function pool() {
  if (!database) {
    if (!process.env.DATABASE_URL) throw new Error('Database is not configured');
    database = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 4,
      connectionTimeoutMillis: 4000,
      statement_timeout: 5000,
      query_timeout: 6500,
      idleTimeoutMillis: 30000,
    });
    database.on('error', () => console.error('[inquiry] idle database connection lost'));
  }
  return database;
}

export async function saveOnline(data: Inquiry) {
  const db = pool();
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

// Local previews run in one process. Repeated clicks share the in-flight
// write so no caller sees a partially written document.
const pending = new Map<string, { data: Inquiry; receipt: Promise<string> }>();

export async function saveLocal(data: Inquiry): Promise<string> {
  const inFlight = pending.get(data.requestId);
  if (inFlight) {
    sameRequest(inFlight.data, data);
    return inFlight.receipt;
  }
  const receipt = writeLocal(data);
  pending.set(data.requestId, { data, receipt });
  try {
    return await receipt;
  } finally {
    pending.delete(data.requestId);
  }
}

async function writeLocal(data: Inquiry) {
  const directory = join(process.cwd(), '.data', 'inquiries');
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const reference = newReference();
  const target = join(directory, data.requestId + '.json');
  const record = { ...data, reference, createdAt: new Date().toISOString(), consentVersion: 'v1' };
  try {
    await writeFile(target, JSON.stringify(record) + '\n', { flag: 'wx', flush: true, mode: 0o600 });
    return reference;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    const previous = JSON.parse(await readFile(target, 'utf8'));
    sameRequest(previous, data);
    return previous.reference as string;
  }
}

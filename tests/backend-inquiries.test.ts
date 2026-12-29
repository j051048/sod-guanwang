import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, readdir, rmdir, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import type { APIContext } from 'astro';
import { GET, POST } from '../src/pages/api/inquiries';
import { validateInquiry } from '../src/lib/server/inquiry';
import { notifyOne, notificationRunner } from '../src/lib/server/notify';
import { pool, saveOnline } from '../src/lib/server/store';

// Never connect to an external service, even when run in a configured shell.
delete process.env.SMTP_HOST;
delete process.env.DATABASE_URL;
delete process.env.INQUIRY_MODE;
delete process.env.PUBLIC_SITE_URL;

const sample = {
  requestId: randomUUID(), intent: 'channel', city: '台江', message: '测试咨询',
  contact: 'example@example.test', website: '', consent: true,
};

function ctx(body?: string, headers = {}, clientAddress = '127.0.0.1') {
  const request = new Request('http://localhost:4321/api/inquiries', {
    method: body === undefined ? 'GET' : 'POST', body,
    headers: { host: 'localhost:4321', origin: 'http://localhost:4321', 'content-type': 'application/json', ...headers },
  });
  return { request, clientAddress } as APIContext;
}

test('disabled by default, no writes outside the configured mode', async () => {
  const response = await GET(ctx());
  assert.deepEqual(await response.json(), { enabled: false, mode: 'disabled' });
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal((await POST(ctx(JSON.stringify(sample)))).status, 503);
  process.env.INQUIRY_MODE = 'postgres';
  assert.equal((await POST(ctx(JSON.stringify(sample)))).status, 503);
});

test('local mode requires direct loopback host and address', async () => {
  process.env.INQUIRY_MODE = 'local';
  assert.deepEqual(await (await GET(ctx())).json(), { enabled: true, mode: 'local' });
  for (const context of [
    ctx(undefined, { host: 'example.test' }),
    ctx(undefined, { 'x-forwarded-for': '127.0.0.1' }),
    ctx(undefined, {}, '192.0.2.1'),
  ]) {
    assert.deepEqual(await (await GET(context)).json(), { enabled: false, mode: 'disabled' });
  }
});

test('validates type, length, consent, honeypot, phone, email and request id', () => {
  for (const patch of [
    { consent: 'true' }, { intent: '__proto__' }, { website: 'spam' },
    { city: '台'.repeat(41) }, { contact: 'notanemail' }, { contact: 123 },
    { message: '字'.repeat(601) }, { requestId: '../file' }, { contact: 'name@example.test\ncc@example.test' },
  ]) assert.throws(() => validateInquiry({ ...sample, ...patch }));
  assert.equal(validateInquiry({ ...sample, contact: '+86 138-0000-0000' }).contact, '+86 138-0000-0000');
  assert.equal(validateInquiry({ ...sample, message:'第一行\r\n第二行' }).message, '第一行\n第二行');
  for (const ch of ['\0', '\t', '\x0b', '\x1f', '\x7f']) {
    assert.throws(() => validateInquiry({ ...sample, message:'第一行' + ch + '第二行' }));
  }
});

test('request guards reject cross-origin, malformed, oversized and non-JSON POSTs', async () => {
  process.env.INQUIRY_MODE = 'local';
  const data = JSON.stringify(sample);
  assert.equal((await POST(ctx(data, { origin: 'https://other.example.test' }))).status, 403);
  assert.equal((await POST(ctx(data, { 'content-type': 'text/plain' }))).status, 415);
  assert.equal((await POST(ctx('bad-json'))).status, 400);
  assert.equal((await POST(ctx('x'.repeat(8200)))).status, 413);
});

test('concurrent local retries return the original receipt, mismatches are rejected', async t => {
  process.env.INQUIRY_MODE = 'local';
  const old = process.cwd();
  const tmp = await mkdtemp(join(tmpdir(), 'sx-inquiry-'));
  const directory = join(tmp, '.data', 'inquiries');
  const file = join(directory, sample.requestId + '.json');
  t.after(async () => {
    process.chdir(old);
    await unlink(file);
    await rmdir(directory);
    await rmdir(join(tmp, '.data'));
    await rmdir(tmp);
  });
  process.chdir(tmp);
  const replies = await Promise.all([1, 2].map(async () => (await POST(ctx(JSON.stringify(sample)))).json()));
  assert.equal(replies[0].ok, true);
  assert.match(replies[0].reference, /^SX-[0-9A-F]{16}$/);
  assert.deepEqual(replies[0], replies[1]);
  assert.equal((await readdir(directory)).length, 1);
  assert.equal(JSON.parse(await readFile(file, 'utf8')).reference, replies[0].reference);
  assert.equal((await POST(ctx(JSON.stringify({ ...sample, message: '修改后' })))).status, 409);
});

test('rate limit returns retry delay', async () => {
  process.env.INQUIRY_MODE = 'local';
  for (let i = 0; i < 10; i++) assert.equal((await POST(ctx('{}', {}, '::1'))).status, 400);
  const limited = await POST(ctx('{}', {}, '::1'));
  assert.equal(limited.status, 429);
  assert.equal(limited.headers.get('retry-after'), '60');
});

test('online request checks canonical HTTPS origin even behind an HTTP proxy', async t => {
  process.env.PUBLIC_SITE_URL = 'https://example.test/';
  process.env.INQUIRY_MODE = 'postgres';
  process.env.DATABASE_URL = 'postgresql://localhost:1/mock';
  const reference = 'SX-1234567812345678';
  const calls = t.mock.method(await pool(), 'query', async () => ({ rows: [{ reference }] }));
  const accepted = { host: 'example.test', origin: 'https://example.test' };
  const payload = JSON.stringify(sample);
  assert.equal((await POST(ctx(payload, { ...accepted, origin: 'http://example.test' }))).status, 403);
  assert.equal((await POST(ctx(payload, { ...accepted, host: 'other.test' }))).status, 503);
  assert.equal(calls.mock.calls.length, 0);
  assert.deepEqual(await (await POST(ctx(payload, accepted))).json(), { ok: true, reference });
  assert.equal(calls.mock.calls.length, 1);
  process.env.PUBLIC_SITE_URL = 'invalid';
  assert.equal((await POST(ctx(payload, accepted))).status, 503);
  delete process.env.PUBLIC_SITE_URL;
  assert.equal((await POST(ctx(payload, accepted))).status, 503);
  assert.equal(calls.mock.calls.length, 1);
});

test('fragmented UTF-8 bodies respect the byte limit without a Content-Length header', async t => {
  process.env.PUBLIC_SITE_URL = 'https://example.test/';
  process.env.INQUIRY_MODE = 'postgres';
  process.env.DATABASE_URL = 'postgresql://localhost:1/mock';
  let stored: string[] = [];
  t.mock.method(await pool(), 'query', async (_sql:string, values:string[]) => {
    stored = values;
    return {rows:[{reference:'SX-1234567812345678'}]};
  });
  function fragmented(bytes: Uint8Array[]) {
    const stream = new ReadableStream({
      start(controller) {
        for (const bytesOfChunk of bytes) controller.enqueue(bytesOfChunk);
        controller.close();
      },
    });
    const request = new Request('https://example.test/api/inquiries', {
      method:'POST', body:stream, duplex:'half',
      headers:{host:'example.test',origin:'https://example.test','content-type':'application/json'},
    } as RequestInit);
    return { request, clientAddress:'192.0.2.42' } as APIContext;
  }
  const bytes = Buffer.from(JSON.stringify(sample));
  const chunks = Array.from(bytes, byte => Uint8Array.of(byte));
  chunks.push(Buffer.alloc(8192-bytes.length, 32));
  assert.equal((await POST(fragmented(chunks))).status, 200);
  assert.equal(stored[5], sample.message);
  assert.equal((await POST(fragmented([...chunks,Uint8Array.of(32)]))).status, 413);
});

test('concurrent online retries share one write and recheck durable storage afterwards', async t => {
  process.env.DATABASE_URL = 'postgresql://localhost:1/mock';
  const data = validateInquiry(sample);
  const reference = 'SX-1234567812345678';
  const sqlLog: string[] = [];
  t.mock.method(await pool(), 'query', async (sql: string) => {
    sqlLog.push(sql);
    if (sqlLog.length === 2) return { rows: [] };
    return { rows: [{...data, reference}] };
  });
  const burst = Array.from({length:24}, () => saveOnline(data));
  await assert.rejects(saveOnline({...data, city:'已变更'}), { status:409 });
  assert.deepEqual(await Promise.all(burst), Array(24).fill(reference));
  assert.equal(sqlLog.length,1);
  assert.equal(await saveOnline(data),reference);
  assert.equal(sqlLog.length,3);
  assert.match(sqlLog[2],/^SELECT/);
});

test('a failed database write clears the in-flight entry for another attempt',async t=>{
  process.env.DATABASE_URL = 'postgresql://localhost:1/mock';
  let calls = 0;
  t.mock.method(await pool(),'query',async()=>{
    if (++calls===1) throw new Error('simulated timeout');
    return {rows:[{reference:'SX-1234567812345678'}]};
  });
  const data=validateInquiry(sample);
  await assert.rejects(saveOnline(data),/simulated timeout/);
  assert.equal(await saveOnline(data),'SX-1234567812345678');
  assert.equal(calls,2);
});

test('mail backlog drains beyond 10 rows and a wake-up during an empty poll is retained', async t => {
  process.env.DATABASE_URL = 'postgresql://localhost:1/mock';
  const deliveries:string[] = [];
  const queue=notificationRunner(async row=>{ deliveries.push(row.reference); });
  let polls = 0;
  t.mock.method(await pool(),'query',async (sql:string)=>{
    if (!sql.includes('SKIP LOCKED')) return {rows:[]};
    if (++polls===1) {
      void queue();
      return {rows:[]};
    }
    return {rows:polls<=24 ? [{...sample, reference:'SX-'+polls,mail_attempts:1}] : []};
  });
  await queue();
  assert.equal(polls,25);
  assert.deepEqual(deliveries,Array.from({length:23},(_,i)=>'SX-'+(i+2)));
});

test('SMTP failures queue a retry without logging message data', async t => {
  process.env.DATABASE_URL = 'postgresql://localhost:1/mock';
  const statements: string[] = [];
  t.mock.method(await pool(), 'query', async (sql: string) => {
    statements.push(sql);
    return { rows: [{ ...sample, reference: 'SX-1234567812345678', mail_attempts: 1 }] };
  });
  const logs = t.mock.method(console, 'error', () => {});
  assert.equal(await notifyOne(async () => { throw new Error(sample.contact); }), true);
  assert.match(statements[1], /SET next_attempt_at/);
  assert.equal(JSON.stringify(logs.mock.calls).includes(sample.contact), false);
  assert.equal(await notifyOne(async () => {}), true);
  assert.match(statements[3], /SET notified_at/);
});

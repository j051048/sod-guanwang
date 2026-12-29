import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import type { APIContext } from 'astro';
import { POST } from '../src/pages/api/inquiries';

test('full rate window evicts only expired entries and preserves live limits', async t => {
  process.env.INQUIRY_MODE = 'postgres';
  process.env.PUBLIC_SITE_URL = 'https://example.test';
  process.env.DATABASE_URL = 'postgresql://localhost:1/mock';
  delete process.env.SMTP_HOST;
  let clock = 0;
  t.mock.method(performance,'now',()=>clock);
  // Unsupported content stops at the request guard, without any disk or DB access.
  const request = new Request('https://example.test/api/inquiries', {
    method:'POST',
    headers:{host:'example.test',origin:'https://example.test','content-type':'text/plain'},
  });
  const submit = async (id:number) =>
    (await POST({request, clientAddress:'address-'+id} as APIContext)).status;
  assert.equal(await submit(0),415);
  clock = 100;
  for (let i=1; i<2000; i++) assert.equal(await submit(i),415);
  assert.equal(await submit(2000),429);
  for (let i=1; i<10; i++) assert.equal(await submit(1),415);
  assert.equal(await submit(1),429);
  clock = 60000;
  assert.equal(await submit(2000),415);
  assert.equal(await submit(0),429);
  assert.equal(await submit(1),429);
  clock = 60100;
  assert.equal(await submit(1),415);
  assert.equal(await submit(0),415);
  assert.equal(await submit(2000),415);
});

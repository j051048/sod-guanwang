import type { APIRoute } from 'astro';
import { InputError, validateInquiry } from '../../lib/server/inquiry';
import { saveLocal, saveOnline } from '../../lib/server/store';
import { startNotifications } from '../../lib/server/notify';

export const prerender = false;

const response = (data: object, status = 200) => Response.json(data, {
  status,
  headers: {
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...(status === 429 ? { 'Retry-After': '60' } : {}),
  },
});

function resolveMode(request: Request, address: string) {
  // Astro may rewrite untrusted Request URLs to localhost. Only accept a
  // local Host on a loopback connection without reverse proxy headers.
  const host = request.headers.get('host')?.toLowerCase();
  const mode = process.env.INQUIRY_MODE ??
    (import.meta.env?.DEV ? import.meta.env.INQUIRY_MODE : undefined);
  if (mode === 'local' && host &&
    /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host) &&
    ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(address) &&
    ![...request.headers.keys()].some(key => key === 'forwarded' || key.startsWith('x-forwarded-'))) {
    return { mode: 'local', origin: new URL(new URL(request.url).protocol + '//' + host).origin } as const;
  }
  if (mode === 'postgres' && process.env.DATABASE_URL && process.env.PUBLIC_SITE_URL) {
    try {
      const site = new URL(process.env.PUBLIC_SITE_URL);
      if (site.protocol === 'https:' && site.host === host) {
        return { mode: 'online', origin: site.origin } as const;
      }
    } catch { /* Invalid configuration must never enable submissions. */ }
  }
  return { mode: 'disabled', origin: '' } as const;
}

// Single application instance, bounded cardinality. No IPs are persisted.
const buckets = new Map<string, { count: number; until: number }>();
function checkRate(address: string) {
  const now = Date.now();
  if (buckets.size >= 2000) {
    for (const [key, value] of buckets) if (value.until <= now) buckets.delete(key);
  }
  let bucket = buckets.get(address);
  if (!bucket || bucket.until <= now) {
    if (buckets.size >= 2000) throw new InputError('请求较多，请稍后再试。', 429);
    bucket = { count: 0, until: now + 60000 };
    buckets.set(address, bucket);
  }
  if (++bucket.count > 10) throw new InputError('提交过于频繁，请一分钟后重试。', 429);
}

async function body(request: Request) {
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    throw new InputError('请使用网站表单提交。', 415);
  }
  const max = 8192;
  if (Number(request.headers.get('content-length')) > max) {
    throw new InputError('提交内容过长，请精简后重试。', 413);
  }
  const reader = request.body?.getReader();
  if (!reader) throw new InputError('请检查提交内容。');
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      throw new InputError('提交内容过长，请精简后重试。', 413);
    }
    chunks.push(value);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new InputError('请检查提交内容。');
  }
}

export const GET: APIRoute = ({ request, clientAddress }) => {
  const { mode } = resolveMode(request, clientAddress);
  if (mode === 'online') startNotifications();
  return response({ enabled: mode !== 'disabled', mode });
};

export const POST: APIRoute = async ({ request, clientAddress }) => {
  try {
    const { mode, origin } = resolveMode(request, clientAddress);
    if (mode === 'disabled') throw new InputError('在线咨询暂未开放。', 503);
    if (request.headers.get('origin') !== origin) throw new InputError('请从本站提交咨询。', 403);
    checkRate(clientAddress);
    const data = validateInquiry(await body(request));
    const reference = mode === 'online' ? await saveOnline(data) : await saveLocal(data);
    if (mode === 'online') startNotifications(true);
    return response({ ok: true, reference });
  } catch (error) {
    if (error instanceof InputError) return response({ ok: false, error: error.message }, error.status);
    console.error('[inquiry] unable to record request');
    return response({ ok: false, error: '暂时无法确认收件，请稍后重试。' }, 503);
  }
};

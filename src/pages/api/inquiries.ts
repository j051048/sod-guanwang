import type { APIRoute } from 'astro';
import { InputError, validateInquiry } from '../../lib/server/inquiry';
import { saveLocal, saveOnline } from '../../lib/server/store';
import { startNotifications } from '../../lib/server/notify';

export const prerender = false;

const headers = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Content-Type': 'application/json',
};
const retryHeaders = { ...headers, 'Retry-After': '60' };
const response = (data: object, status = 200) => Response.json(data, {
  status,
  headers: status === 429 ? retryHeaders : headers,
});
// Only constant payloads are shared. Every request gets a fresh response
// stream, and the mode still depends on its host and connection.
const availability = {
  local: JSON.stringify({ enabled:true, mode:'local' }),
  online: JSON.stringify({ enabled:true, mode:'online' }),
  disabled: JSON.stringify({ enabled:false, mode:'disabled' }),
};

function throughProxy(headers: Headers) {
  for (const key of headers.keys()) {
    if (key === 'forwarded' || key.startsWith('x-forwarded-')) return true;
  }
  return false;
}

let configuredSite: string | undefined;
let site: URL | undefined;

function resolveMode(request: Request, address: string) {
  // Astro may rewrite untrusted Request URLs to localhost. Only accept a
  // local Host on a loopback connection without reverse proxy headers.
  const mode = process.env.INQUIRY_MODE ??
    (import.meta.env?.DEV ? import.meta.env.INQUIRY_MODE : undefined);
  if (mode !== 'local' && mode !== 'postgres') return { mode: 'disabled', origin: '' } as const;
  const host = request.headers.get('host')?.toLowerCase();
  if (mode === 'local' && host &&
    /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host) &&
    ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(address) &&
    !throughProxy(request.headers)) {
    const origin = request.method === 'GET' ? '' : new URL(new URL(request.url).protocol + '//' + host).origin;
    return { mode: 'local', origin } as const;
  }
  if (mode === 'postgres' && process.env.DATABASE_URL) {
    const configured = process.env.PUBLIC_SITE_URL;
    if (configuredSite !== configured) {
      configuredSite = configured;
      site = configured ? URL.parse(configured) ?? undefined : undefined;
    }
    if (site?.protocol === 'https:' && site.host === host) {
      return { mode: 'online', origin: site.origin } as const;
    }
  }
  return { mode: 'disabled', origin: '' } as const;
}

// Single application instance, bounded cardinality. No IPs are persisted.
const buckets = new Map<string, { count: number; until: number }>();
function checkRate(address: string) {
  const now = performance.now();
  let bucket = buckets.get(address);
  if (!bucket || bucket.until <= now) {
    // Fixed windows plus monotonic time keep Map insertion order in expiry
    // order. Evict at most one expired entry instead of scanning all 2,000.
    if (bucket) buckets.delete(address);
    if (buckets.size >= 2000) {
      const oldest = buckets.keys().next().value!;
      if (buckets.get(oldest)!.until > now) return '请求较多，请稍后再试。';
      buckets.delete(oldest);
    }
    bucket = { count: 0, until: now + 60000 };
    buckets.set(address, bucket);
  }
  if (bucket.count >= 10) return '提交过于频繁，请一分钟后重试。';
  bucket.count++;
}

const utf8 = new TextDecoder('utf-8', { ignoreBOM: true });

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
  // Decode the common single-chunk case directly. Fragmented requests get
  // one bounded buffer regardless of how many chunks the transport yields.
  let first: Uint8Array | undefined;
  let joined: Uint8Array | undefined;
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (size + value.byteLength > max) {
      await reader.cancel();
      throw new InputError('提交内容过长，请精简后重试。', 413);
    }
    if (!first) first = value;
    else {
      if (!joined) {
        joined = new Uint8Array(max);
        joined.set(first);
      }
      joined.set(value, size);
    }
    size += value.byteLength;
  }
  try {
    return JSON.parse(utf8.decode(joined ? joined.subarray(0,size) : first));
  } catch {
    throw new InputError('请检查提交内容。');
  }
}

export const GET: APIRoute = ({ request, clientAddress }) => {
  const { mode } = resolveMode(request, clientAddress);
  if (mode === 'online') startNotifications();
  return new Response(availability[mode], { headers });
};

export const POST: APIRoute = async ({ request, clientAddress }) => {
  try {
    const { mode, origin } = resolveMode(request, clientAddress);
    if (mode === 'disabled') throw new InputError('在线咨询暂未开放。', 503);
    if (request.headers.get('origin') !== origin) throw new InputError('请从本站提交咨询。', 403);
    const limited = checkRate(clientAddress);
    if (limited) return response({ ok:false, error:limited }, 429);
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

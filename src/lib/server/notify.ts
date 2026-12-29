import { setImmediate as yieldToIO } from 'node:timers/promises';
import { intents, type Inquiry } from './inquiry';
import { pool } from './store';

type Notification = Omit<Inquiry, 'requestId'> & { reference: string; mail_attempts: number };
type Deliver = (row: Notification) => Promise<void>;

// Only the configured company mailbox may receive messages. Never forward
// visitor input into recipient addresses, headers or HTML.
function getDelivery(): Deliver | null {
  const { SMTP_HOST, SMTP_USER, SMTP_PASS, SMTP_FROM, INQUIRY_TO } = process.env;
  const port = Number(process.env.SMTP_PORT || 465);
  const address = /^[^\s@<>,;]+@[^\s@<>,;]+$/;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS || !SMTP_FROM || !INQUIRY_TO ||
    !Number.isInteger(port) || port < 1 || port > 65535 ||
    !address.test(SMTP_FROM) || !address.test(INQUIRY_TO)) return null;

  // Open one reusable TLS session lazily, only once a row has been claimed.
  // The durable queue owns retries; do not add an extra SMTP retry loop.
  const connect = () => import('nodemailer').then(({ default: nodemailer }) => nodemailer.createTransport({
    pool: true, maxConnections: 1, maxMessages: 64, maxRequeues: 0,
    host: SMTP_HOST, port, secure: port === 465, requireTLS: true,
    auth: { user: SMTP_USER, pass: SMTP_PASS },
    connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 20000,
    disableFileAccess: true, disableUrlAccess: true,
  }));
  let transport: ReturnType<typeof connect> | undefined;
  return async row => {
    const smtp = await (transport ??= connect().catch(error => {
      transport = undefined;
      throw error;
    }));
    const title = intents[row.intent];
    await smtp.sendMail({
      from: SMTP_FROM, to: INQUIRY_TO,
      subject: '圣心生物官网 · ' + title + ' · ' + row.reference,
      text: [
        '咨询编号　' + row.reference, '意向　' + title,
        '联系方式　' + row.contact, '城市　' + (row.city || '未填写'),
        '', '访客留言', row.message || '未填写',
      ].join('\n'),
    });
  };
}

// A single atomic UPDATE reserves one pending message. The lease expires
// after a crash. Delivery is at least once, identified by the stable receipt.
export async function notifyOne(deliver: Deliver) {
  const db = await pool();
  const result = await db.query<Notification>(`
    UPDATE public.inquiries SET mail_attempts=mail_attempts+1, next_attempt_at=now()+interval '5 minutes'
    WHERE request_id = (
      SELECT request_id FROM public.inquiries
      WHERE notified_at IS NULL AND next_attempt_at <= now() AND mail_attempts < 6
      ORDER BY next_attempt_at LIMIT 1 FOR UPDATE SKIP LOCKED
    )
    RETURNING reference, intent, contact, city, message, mail_attempts`);
  const row = result.rows[0];
  if (!row) return false;
  try {
    await deliver(row);
  } catch {
    await db.query(
      "UPDATE public.inquiries SET next_attempt_at=now()+$3::int*interval '1 minute' " +
      'WHERE reference=$1 AND mail_attempts=$2 AND notified_at IS NULL',
      [row.reference, row.mail_attempts, 2 ** (row.mail_attempts - 1)],
    );
    console.error(row.mail_attempts >= 6
      ? '[inquiry] notification requires manual review'
      : '[inquiry] notification deferred');
    return true;
  }
  await db.query('UPDATE public.inquiries SET notified_at=now() WHERE reference=$1', [row.reference]);
  return true;
}

// Coalesce wake-ups without missing an arrival during the final empty query.
// Yield after each batch instead of leaving the backlog until the next tick.
export function notificationRunner(deliver: Deliver) {
  let active: Promise<void> | undefined;
  let requested = false;
  async function drain() {
    try {
      let processed = 0;
      do {
        requested = false;
        if (await notifyOne(deliver)) requested = true;
        if (++processed % 10 === 0 && requested) await yieldToIO();
      } while (requested);
    } catch {
      console.error('[inquiry] notification queue offline');
    } finally {
      active = undefined;
    }
  }
  return () => {
    requested = true;
    return active ??= drain();
  };
}

let run: ReturnType<typeof notificationRunner> | undefined;

export function startNotifications(flush = false) {
  if (process.env.INQUIRY_MODE !== 'postgres' || !process.env.DATABASE_URL || !process.env.SMTP_HOST) return;
  if (!run) {
    const deliver = getDelivery();
    if (!deliver) return;
    run = notificationRunner(deliver);
    setInterval(run, 30000).unref();
    run();
  } else if (flush) run();
}

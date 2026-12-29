import { randomBytes } from 'node:crypto';

export const intents = {
  channel: '渠道经销',
  gift: '企业礼赠',
  experience: '场景体验',
  industry: '产业协作',
  product: '产品咨询',
  report: '检测资料咨询',
  support: '售后服务',
} as const;

export interface Inquiry {
  requestId: string;
  intent: keyof typeof intents;
  contact: string;
  city: string;
  message: string;
}

export class InputError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

const uuid = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i;
const email = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/;
const mobile = /^(?:\+?86)?1[3-9]\d{9}$/;
const controls = /[\x00-\x1f\x7f]/;
const controlsExceptNewline = /[\x00-\x09\x0b-\x1f\x7f]/;

function clean(value: unknown, max: number, multiline = false) {
  if (value === undefined) return '';
  if (typeof value !== 'string' || value.length > max) {
    throw new InputError('填写内容过长或格式不正确，请检查后再试。');
  }
  const s = value.includes('\r') ? value.replace(/\r\n?/g, '\n') : value;
  if ((multiline ? controlsExceptNewline : controls).test(s)) {
    throw new InputError('填写内容含特殊控制字符，请检查后再试。');
  }
  return s.trim();
}

export function validateInquiry(value: unknown): Inquiry {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new InputError('请检查提交内容。');
  }
  const data = value as Record<string, unknown>;
  if (data.website !== undefined && data.website !== '') throw new InputError('请检查提交内容。');
  if (typeof data.requestId !== 'string' || !uuid.test(data.requestId)) {
    throw new InputError('请求编号无效，请刷新页面后重试。');
  }
  if (typeof data.intent !== 'string' || !Object.hasOwn(intents, data.intent)) {
    throw new InputError('请选择咨询方向。');
  }
  if (data.consent !== true) throw new InputError('请阅读并同意隐私说明。');
  const contact = clean(data.contact, 120);
  if (!email.test(contact) && !mobile.test(contact.replace(/[ -]/g, ''))) {
    throw new InputError('请输入有效的手机号码或邮箱。');
  }
  return {
    requestId: data.requestId.toLowerCase(),
    intent: data.intent as Inquiry['intent'],
    contact,
    city: clean(data.city, 40),
    message: clean(data.message, 600, true),
  };
}

export function newReference() {
  return 'SX-' + randomBytes(8).toString('hex').toUpperCase();
}

export function sameRequest(original: Omit<Inquiry, 'requestId'>, incoming: Inquiry) {
  if (original.intent !== incoming.intent || original.contact !== incoming.contact ||
    original.city !== incoming.city || original.message !== incoming.message) {
    throw new InputError('本次咨询内容已变更，请重新提交。', 409);
  }
}

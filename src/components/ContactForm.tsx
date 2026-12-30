import { useEffect, useRef, useState, type KeyboardEvent, type SubmitEvent } from 'react';
import { Button } from './ui/button-clean';
import { Dialog } from './ui/dialog-clean';
import { TextField } from './ui/text-field-clean';
import styles from './ContactForm.module.css';

const topics = {
  channel: ['渠道经销', '请介绍您所在的区域和销售渠道，例如门店、社群或企业集采。'],
  gift: ['企业礼赠', '请说明礼赠场合、预计数量和希望交付的时间。'],
  experience: ['场景体验', '请介绍您的门店或活动，以及希望如何展示圣果酶原液。'],
  industry: ['产业协作', '可以从原料供应、技术交流或产业合作的想法谈起。'],
  product: ['产品咨询', '欢迎了解圣果酶原液的配料、包装与贮存方式。'],
  report: ['品质资料咨询', '请注明需要核对的资料，若有实物，可提供包装上的生产日期。'],
  support: ['售后服务', '请简述购买渠道和遇到的问题，请勿填写身份证号或健康信息。'],
} as const;
type Intent = keyof typeof topics;
type Mode = 'pending' | 'disabled' | 'offline' | 'local' | 'online';
// Short labels are visible even at 320px. Only an explicit tap inserts the
// corresponding question, which the visitor can edit like any other line.
const questions: Record<Intent, [string, string][]> = {
  channel: [['经销条件', '成为经销商需要满足哪些条件？'], ['首批订货', '首次订货有数量要求吗？'], ['供货区域', '目前可以向哪些地区供货？']],
  gift: [['礼盒规格', '有哪些礼盒规格可选？'], ['批量采购', '批量采购如何报价？'], ['交付时间', '确认订单后多久可以交付？']],
  experience: [['门店展示', '门店展示需要准备什么？'], ['试饮活动', '可以安排试饮活动吗？'], ['产品资料', '能否提供产品介绍资料？']],
  industry: [['原料供应', '原料供应商需要提供哪些资料？'], ['技术交流', '如何安排技术交流？'], ['项目对接', '产业合作项目可以与谁对接？']],
  product: [['原液配料', '原液有哪些配料？'], ['包装规格', '有哪些包装规格可选？'], ['贮存方法', '开封后应该如何保存？']],
  report: [['核对批次', '如何核对手中产品的批次与对应资料？'], ['资料原件', '能否提供可供核验的资料原件？'], ['最新资料', '这些资料有更新版本吗？']],
  support: [['售后流程', '如何申请售后服务？'], ['所需凭证', '需要保留哪些购买凭证？'], ['处理进度', '如何查询售后进度？']],
};
const documents = {
  license: '食品生产许可证 SC10652263011148',
  business: '营业执照（2016 年留存副本）',
  artwork: '《圣果酶标识图》作品登记证书 国作登字-2022-F-10008583',
  standard: '企业标准 Q/SX 0002 S-2024',
  report: '检测报告 HC20240614396A',
};

type ContactProps = { business?: string; support?: string; address: string };
// Enter moves to the next field on touch keyboards. Let the IME consume its
// own Enter while composing Chinese, and preserve normal desktop submission.
// Safari may end composition before dispatching its final Enter (code 229).
function advance(event: KeyboardEvent<HTMLInputElement>, next: string) {
  if (event.key !== 'Enter' || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229 ||
      !matchMedia('(pointer:coarse)').matches) return;
  const field = event.currentTarget.form?.elements.namedItem(next);
  if (field instanceof HTMLElement) {
    event.preventDefault();
    field.focus();
  }
}

const errorMessage = '未能确认咨询是否送达，请保留当前内容并重试。';

// HTTP previews on a private LAN may not provide randomUUID().
function uuid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, (x) => x.toString(16).padStart(2, '0')).join('');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
}

function PrivacyNotice({ mode, address }: { mode: Mode; address: string }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const sync = () => setOpen(window.location.hash === '#privacy');
    sync();
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);

  function toggle(next: boolean) {
    setOpen(next);
    if (!next && window.location.hash === '#privacy') {
      window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={toggle}
      title="隐私说明"
      closeLabel="关闭"
      trigger={<button type="button" className={styles.privacy}>隐私说明</button>}
    >
      <div className={styles.privacyText}>
        <p>贵州圣心生物技术有限公司仅使用您主动提交的咨询方向、联系方式、所在城市和需求说明来处理及回复咨询。所在城市和需求说明可不填写。</p>
        <p>请勿提交身份证号码、健康资料、支付信息或他人的联系方式。点击“复制咨询内容”仅在本机操作，不会向企业提交表单。</p>
        {mode === 'local' && <p>当前为演示环境，测试信息仅保存在本地服务器。</p>}
        <p>如需查询、更正或删除已提交的信息，请注明咨询编号，来信至{address}。</p>
      </div>
    </Dialog>
  );
}

export default function ContactForm({ business, support, address }: ContactProps) {
  const [mode, setMode] = useState<Mode>('pending');
  const [attempt, setAttempt] = useState(0);
  const [intent, setIntent] = useState<Intent>('channel');
  const [archive, setArchive] = useState('');
  const [message, setMessage] = useState('');
  const [copy, setCopy] = useState<'ready' | 'copied' | 'manual'>('ready');
  const [invalid, setInvalid] = useState('');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const [reference, setReference] = useState('');
  const receipt = useRef<HTMLHeadingElement>(null);
  const intentRef = useRef<HTMLSelectElement>(null);
  const resume = useRef(false);
  const contactRef = useRef<HTMLInputElement>(null);
  const messageRef = useRef<HTMLTextAreaElement>(null);
  const copyVersion = useRef(0);
  const request = useRef<{ body: string; id: string } | null>(null);

  useEffect(() => {
    // Some mobile keyboards resize only the visual viewport, leaving the
    // focused field underneath them. Correct only an actual overlap.
    const viewport = window.visualViewport;
    if (!viewport || !matchMedia('(pointer:coarse)').matches) return;
    let timer: number;
    const fit = () => {
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        const field = document.activeElement;
        if (!field?.matches('form input:not([type="checkbox"]),form textarea') || viewport.scale !== 1) return;
        const box = field.getBoundingClientRect();
        const bottom = viewport.offsetTop + viewport.height - 16;
        const masthead = document.querySelector('.site-header')?.getBoundingClientRect().bottom ?? 0;
        const top = Math.max(viewport.offsetTop, masthead) + 34;
        const dy = box.top < top ? box.top - top : Math.min(box.bottom - bottom, box.top - top);
        if (box.top < top || box.bottom > bottom) window.scrollBy({ top:dy, behavior:'instant' });
      }, 120);
    };
    viewport.addEventListener('resize', fit);
    document.addEventListener('focusin', fit);
    return () => {
      viewport.removeEventListener('resize', fit);
      document.removeEventListener('focusin', fit);
      clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const source = query.get('intent');
    if (source && Object.hasOwn(topics, source)) setIntent(source as Intent);
    const doc = query.get('doc');
    if (source === 'report' && doc && Object.hasOwn(documents, doc)) {
      setArchive(documents[doc as keyof typeof documents]);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 6000);
    let active = true;
    fetch('/api/inquiries', { cache: 'no-store', signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const config = await response.json();
        if (active) {
          setMode(config.enabled && ['online', 'local'].includes(config.mode) ? config.mode : 'disabled');
        }
      })
      .catch(() => { if (active) setMode('offline'); })
      .finally(() => window.clearTimeout(timer));
    return () => {
      active = false;
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [attempt]);

  useEffect(() => {
    if (reference) receipt.current?.focus();
    else if (resume.current) {
      resume.current = false;
      intentRef.current?.focus();
    }
  }, [reference]);

  const enabled = mode === 'online' || mode === 'local';
  const phone = intent === 'support' ? support || business : business;
  const archiveLine = archive ? `咨询资料：${archive}\n` : '';
  const prefix = intent === 'report' ? archiveLine : '';
  const limit = 600 - archiveLine.length;
  const heading = ['report', 'support', 'product'].includes(intent) ? topics[intent][0] : '洽谈合作';
  const note = `圣心生物，您好！我想了解${topics[intent][0]}。\n${prefix}${message.trim()}`.trim();

  useEffect(() => {
    if (copy !== 'copied') return;
    const timer = window.setTimeout(() => setCopy('ready'), 3000);
    return () => window.clearTimeout(timer);
  }, [copy]);

  function resetFeedback() {
    ++copyVersion.current;
    setCopy('ready');
    setProblem('');
  }

  const lines = message.split('\n');
  const separator = message ? '\n' : '';
  function toggleQuestion(question: string) {
    const index = lines.indexOf(question);
    if (index !== -1) {
      // Never remove an edited sentence, a substring or a neighbouring line.
      const kept = [...lines];
      kept.splice(index, 1);
      setMessage(kept.join('\n'));
    } else {
      const next = message + separator + question;
      if (next.length > limit) return;
      setMessage(next);
      requestAnimationFrame(() => {
        const field = messageRef.current;
        if (field && field.value === next) field.scrollTop = field.scrollHeight;
      });
    }
    resetFeedback();
  }

  async function copyNote() {
    const version = ++copyVersion.current;
    try {
      await navigator.clipboard.writeText(note);
      if (copyVersion.current === version) setCopy('copied');
    } catch {
      if (copyVersion.current === version) setCopy('manual');
    }
  }

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!enabled || busy || reference) return;
    const fields = new FormData(event.currentTarget);
    const contact = String(fields.get('contact') || '').trim();
    if (!/^(?:\+?86)?1[3-9]\d{9}$/.test(contact.replace(/[ -]/g, '')) &&
        !/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(contact)) {
      setInvalid('请填写有效的中国大陆手机号或邮箱。');
      contactRef.current?.focus();
      return;
    }
    const data = {
      intent, contact, city: fields.get('city'), message: prefix + message.trim(),
      consent: fields.has('consent'), website: fields.get('website'),
    };
    const body = JSON.stringify(data);
    if (request.current?.body !== body) request.current = { body, id: uuid() };
    setBusy(true);
    setProblem('');
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch('/api/inquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...data, requestId: request.current.id }),
        signal: controller.signal,
      });
      const result = await response.json();
      if (!response.ok || !result.ok || typeof result.reference !== 'string' || !result.reference) {
        setProblem(typeof result.error === 'string' && result.error ? result.error : errorMessage);
        return;
      }
      request.current = null;
      setMessage('');
      setReference(result.reference);
    } catch {
      setProblem(errorMessage);
    } finally {
      window.clearTimeout(timer);
      setBusy(false);
    }
  }

  if (reference) return (
    <section className={styles.receipt} role="status">
      <h2 tabIndex={-1} ref={receipt}>
        <svg aria-hidden="true" viewBox="0 0 48 48" width="48" height="48" fill="none" stroke="currentColor"
          strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="24" cy="24" r="22" pathLength="1" />
          <path d="m14 24 7 7 14-15" pathLength="1" />
        </svg>
        {mode === 'local' ? '演示咨询已保存在本地' : '已收到咨询'}
      </h2>
      <p>{mode === 'local' ? '本次测试未发送给企业。' : '请保存以下咨询编号，方便后续核对。'}</p>
      <p>咨询编号　<strong>{reference}</strong></p>
      <div className={styles.actions}>
        <Button variant="secondary" size="lg" onClick={() => {
          resume.current = true;
          setReference('');
        }}>继续咨询</Button>
        <PrivacyNotice mode={mode} address={address} />
      </div>
    </section>
  );

  return (
    <form className={styles.form} method="post" onSubmit={submit} aria-busy={busy}>
      <div className={styles.heading}>
        <h2 key={heading}>{heading}</h2>
        {phone && <a className={styles.tel} href={`tel:${phone}`}>
          <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.6"
            strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M5.4 3H8l2 5-2.5 2.4a14 14 0 0 0 6.1 6.1L16 14l5 2v2.6c0 1.4-1.2 2.6-2.6 2.4C10.7 20 4 13.3 3 5.6 2.8 4.2 4 3 5.4 3Z"/>
          </svg>
          <span>{intent === 'support' && support ? '售后服务' : '商务咨询'} <strong>{phone}</strong></span>
        </a>}
      </div>
      {mode === 'local' && <p className={styles.local}>本地演示 · 请使用测试信息，记录仅保存在本地服务器，不会发送给企业。</p>}
      <div className={styles.intent}>
        <label className={styles.label} htmlFor="intent">咨询方向</label>
        <div className={styles.control}>
          <select id="intent" name="intent" ref={intentRef} value={intent} disabled={busy} onChange={(event) => {
            setIntent(event.target.value as Intent);
            resetFeedback();
          }}>
            {Object.entries(topics).map(([key, [label]]) => <option key={key} value={key}>{label}</option>)}
          </select>
          <svg viewBox="0 0 24 24" className={styles.chevron} width="22" height="22" aria-hidden="true"><path d="m5 9 7 7 7-7"/></svg>
        </div>
        {prefix && <p className={styles.explain}>{prefix}</p>}
      </div>
      {enabled && (
        <div className={styles.fields}>
          <TextField label="手机号或邮箱" name="contact" size="lg" required maxLength={120}
            inputMode="email" enterKeyHint="next" autoCapitalize="none" autoCorrect="off" spellCheck={false}
            onKeyDown={event => advance(event, 'city')}
            ref={contactRef} error={invalid || undefined} disabled={busy}
            onChange={() => { setInvalid(''); setProblem(''); }} />
          <TextField label="所在城市（选填）" name="city" size="lg" autoComplete="address-level2"
            enterKeyHint="next" onKeyDown={event => advance(event, 'message')}
            maxLength={40} disabled={busy} />
          <input hidden type="text" name="website" autoComplete="off" tabIndex={-1} aria-hidden="true" />
        </div>
      )}
      <div>
        <div className={styles.messageLabel}>
          <label className={styles.label} htmlFor="message">需求说明（选填）</label>
          <span id="message-count" className={styles.count} data-near={limit - message.length <= 50 || undefined}>
            {message.length} / {limit}
          </span>
        </div>
        <div className={styles.questions} role="group" aria-label="点选问题加入需求说明，再点一次移除未编辑的问题">
          {questions[intent].map(([label, question]) => {
            const selected = lines.includes(question);
            const full = !selected && message.length + separator.length + question.length > limit;
            return <button key={question} type="button" title={full ? '剩余字数不足' : question}
              aria-controls="message" aria-pressed={selected} disabled={busy || full}
              onPointerDown={event => {
                // Keep the keyboard open and the layout still while composing.
                if (document.activeElement === messageRef.current) event.preventDefault();
              }}
              onClick={() => toggleQuestion(question)}>
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16">
                <path d="M2.5 8h11M8 2.5v11"/>
                <path d="m2 8 4 4 8-9"/>
              </svg>
              {label}
            </button>;
          })}
        </div>
        <div className={styles.control}>
          <textarea id="message" name="message" rows={3} ref={messageRef} placeholder={topics[intent][1]} value={message}
            aria-describedby="message-count" maxLength={limit} disabled={busy} onChange={(event) => {
              setMessage(event.target.value);
              resetFeedback();
            }} />
        </div>
      </div>
      {mode === 'pending' && <p role="status" className={styles.help}>正在确认在线咨询服务…</p>}
      {(mode === 'disabled' || mode === 'offline') && (
        <div>
          <p className={styles.help}>
            {mode === 'offline' ? '暂时无法连接在线服务。' : '在线提交暂未开放。'}
            可复制咨询内容，{phone ? '通过电话或来信联系圣心生物。' : '来信联系圣心生物。'}
          </p>
          {mode === 'offline' && <button type="button" className={styles.privacy} onClick={() => {
            setMode('pending');
            setAttempt((n) => n + 1);
          }}>重新连接</button>}
          {copy === 'manual' && <label className={styles.manual}>请手动复制以下内容
            <textarea readOnly rows={3} value={note} onFocus={(e) => e.currentTarget.select()} />
          </label>}
        </div>
      )}
      {problem && <p className={styles.error} role="alert">{problem}</p>}
      <div className={styles.actions}>
        <div className={styles.consent}>
          {enabled && <label><input type="checkbox" required disabled={busy} name="consent" />我已阅读并同意</label>}
          <PrivacyNotice mode={mode} address={address} />
        </div>
        {enabled ? (
          <Button type="submit" size="lg" loading={busy}
            iconRight={<svg viewBox="0 0 22 16" width="22" height="16" stroke="currentColor" fill="none" strokeWidth="1.5"><path d="M1 8h19m-7-7 7 7-7 7"/></svg>}>
            {busy ? '正在提交' : problem ? '重新提交' : '提交咨询'}
          </Button>
        ) : mode !== 'pending' && (
          <Button type="button" size="lg" aria-live="polite" onClick={copyNote}
            icon={<svg viewBox="0 0 24 24" width="19" height="19" stroke="currentColor" fill="none" strokeWidth="1.6">
              {copy === 'copied' ? <path d="m3 12 6 6L21 5"/> :
                <><rect x="8" y="8" width="13" height="13" rx="2"/><path d="M5 16H4a1 1 0 0 1-1-1V5a2 2 0 0 1 2-2h10a1 1 0 0 1 1 1v1"/></>}
            </svg>}>
            {copy === 'copied' ? '已复制咨询内容' : '复制咨询内容'}
          </Button>
        )}
      </div>
    </form>
  );
}

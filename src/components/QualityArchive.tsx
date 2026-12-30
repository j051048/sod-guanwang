import { useEffect, useState, useRef, type ReactNode } from 'react';
import { preload } from 'react-dom';
import { SegmentedControl } from './ui/segmented-control-clean';
import { DocumentReader, Icon, ReportPage, reportImage, reportUrl } from './DocumentReader';
import Certificate from './Certificate';
import { usePageSwipe } from './DocumentReaderSwipe';
import { allowWarmup } from './network';
import s from './QualityArchive.module.css';

const company = '贵州圣心生物技术有限公司';
const records = {
  license: {
    tab: '生产许可', title: '食品生产许可证', caption: '食品生产许可证 · 副本',
    file: '/documents/production.png',
    rows: [
      ['许可证编号', 'SC10652263011148'],
      ['生产者', company],
      ['食品类别', '饮料'],
      ['发证日期', '2023 年 2 月 6 日'],
      ['有效期至', '2028 年 2 月 5 日'],
    ],
    note: '发证机关为黔东南苗族侗族自治州市场监督管理局。',
  },
  business: {
    tab: '营业执照', title: '营业执照', caption: '营业执照 · 2016 年留存副本',
    file: '/documents/business.png',
    rows: [
      ['信用代码', '91522630322474161J'],
      ['企业名称', company],
      ['成立日期', '2014 年 11 月 6 日'],
      ['副本落款', '2016 年 1 月 28 日'],
    ],
    note: '此处展示 2016 年留存的副本。当前登记信息请通过国家企业信用信息公示系统核对。',
  },
  artwork: {
    tab: '作品登记', title: '作品登记证书', caption: '《圣果酶标识图》作品登记证书',
    file: '/documents/artwork.png',
    rows: [
      ['登记号', '国作登字-2022-F-10008583'],
      ['作品名称', '《圣果酶标识图》'],
      ['作品类别', '美术作品'],
      ['著作权人', company],
      ['登记日期', '2022 年 1 月 13 日'],
    ],
    note: '本证书记录的是「圣果酶」标识图的作品著作权登记。',
  },
  report: {
    tab: '检测资料', title: '圣果酶原液检测报告', caption: '检测报告 · 全文 3 页',
    file: reportUrl,
    rows: [
      ['报告编号', 'HC20240614396A'],
      ['检测机构', '潍坊海润华辰检测技术有限公司'],
      ['样品生产日', '2024 年 4 月 7 日'],
      ['签发日期', '2024 年 7 月 3 日'],
      ['适用范围', '仅对应本次送检样品'],
    ],
    note: '报告中的 SOD 活性项目委托广东省微生物分析检测中心完成，该项目不在 CNAS 认可范围内。',
  },
  standard: {
    tab: '执行标准', title: '企业标准引用', caption: '贵州台江 · 生产车间实景',
    file: '',
    rows: [
      ['标准编号', 'Q/SX 0002 S-2024'],
      ['对应产品', '圣果酶原液'],
      ['引用来源', '《圣果酶原液生产工艺全解析》第 4 页'],
    ],
    note: '目前仅有工艺资料中的编号引用。请以产品包装所标示的执行标准为准，需要标准全文可联系圣心生物。',
  },
};

type Archive = keyof typeof records;
const keys = Object.keys(records) as Archive[];
const tabs = keys.map((key) => ({
  value: key, label: records[key].tab, controls: 'quality-' + key,
}));

function currentTab(): Archive {
  const url = new URL(window.location.href);
  const key = url.hash.slice(1) || url.searchParams.get('tab');
  return tabs.find((tab) => tab.value === key)?.value ?? 'license';
}

// A new sheet owns its load state. A slow response from an earlier selection
// cannot reveal a different document under the current caption.
function Sheet({ selected, incoming }: { selected: Archive; incoming: boolean }) {
  const [status, setStatus] = useState<'initial' | 'loading' | 'ready' | 'failed'>(incoming ? 'loading' : 'initial');
  const record = records[selected];
  return <span className={s.sheet} data-moving-page="" data-image={status}
    onLoadCapture={status === 'loading' ? () => setStatus('ready') : undefined}>
    {selected === 'report' ? <ReportPage preview /> : status === 'failed' ?
      <span role="status">无法预览，请打开原图</span> :
      <>
        <Certificate alt={record.caption} src={record.file.replace('.png','.webp')}
          onError={() => setStatus('failed')} />
        {status === 'loading' && <span role="status" className={s.loading}>正在载入证照…</span>}
      </>}
  </span>;
}

function CopyNumber({label, text}: {label:string; text:string}) {
  const [status, setStatus] = useState('');
  const value = useRef<HTMLSpanElement>(null);
  useEffect(()=>{
    if (!status) return;
    const timeout = setTimeout(()=>setStatus(''), 1900);
    return ()=>clearTimeout(timeout);
  }, [status]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setStatus('已复制');
    } catch {
      if (!value.current) return;
      const range=document.createRange();
      range.selectNodeContents(value.current);
      const selection=window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      setStatus('请手动复制');
    }
  }
  return <div className={s.identity}>
    <span ref={value}>{text}</span>
    <button type="button" onClick={copy} aria-label={'复制'+label} title={'复制'+label}>
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
        {status==='已复制' ? <path key="done" d="m4 12 5 5 11-11"/> :
          <path d="M9 8h10v13H9zM5 16H4V3h11v2"/>}
      </svg>
    </button>
    <span role="status">{status}</span>
  </div>;
}

type Selection = { selected: Archive; direction?: 'forward' | 'back' };
export default function QualityArchive({ children }: { children?: ReactNode }) {
  const [{ selected, direction }, setSelection] = useState<Selection>({ selected: 'license' });
  const position = keys.indexOf(selected);
  const [reading, setReading] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const swipe = usePageSwipe(position, keys.length, step => select(keys[position + step]), true,
    records[selected].file ? open : undefined, index=>{
      if (!allowWarmup()) return;
      const file = records[keys[index]].file;
      if (!file) return;
      // Match Certificate's responsive AVIF source. Never fetch originals on drag.
      if (file === reportUrl) { preload(file.replace('.pdf','-sm.webp'),{as:'image'}); return; }
      const stem = file.replace('/documents/','/media/').replace('.png','');
      preload(stem + '-sm.avif', {
        as: 'image', type: 'image/avif',
        imageSrcSet: `${stem}-sm.avif 820w, ${stem}.avif ${stem.endsWith('business') ? 887 : 1320}w`,
        imageSizes: '(max-width: 780px) 92vw, (max-width: 1100px) 52vw, 610px',
      });
    });
  useEffect(() => {
    function sync(event?: Event) {
      if (event) setReading(false);
      const selected = currentTab();
      setSelection(prev => prev.selected === selected ? prev : { selected });
    }
    sync();
    window.addEventListener('hashchange', sync);
    window.addEventListener('popstate', sync);
    return () => {
      window.removeEventListener('hashchange', sync);
      window.removeEventListener('popstate', sync);
    };
  }, []);

  function select(key: Archive) {
    if (key === selected) return;
    setSelection({ selected: key, direction: keys.indexOf(key) > position ? 'forward' : 'back' });
    const url = new URL(window.location.href);
    url.hash = '';
    url.searchParams.set('tab', key);
    window.history.replaceState(window.history.state, '', url);
  }

  const active = records[selected];
  function open() {
    // Fetch the original in parallel with the viewer, only on explicit intent.
    preload(active.file === reportUrl ? reportImage : active.file, { as: 'image' });
    setReading(true);
  }
  return <section className={s.archive} data-direction={direction} aria-labelledby="quality-title">
    <header className={s.intro}>
      <h1 id="quality-title">品质档案</h1>
      <SegmentedControl className={s.tabs} aria-label="档案类别" kind="tabs" variant="underline"
        size="lg" fullWidth value={selected} onChange={select} options={tabs} />
    </header>

    <div ref={stage} className={s.stage} {...swipe}>
      {children}
      <div className={s.index} aria-hidden="true">
        <span>{selected === 'standard' ? '资料引用' : selected === 'report' ? '报告原文' : '证照原图'}</span>
        <span>
          <span className={s.number}>0<span className={s.digit}>
            <span className={s.roll} style={{ transform: `translateY(${-position * 100}%)` }}>
              {keys.map((key, i) => <span key={key}>{i + 1}</span>)}
            </span>
          </span></span>
          <i><span style={{ transform: `scaleX(${(position + 1) / tabs.length})` }} /></i>
          0{tabs.length}
        </span>
      </div>
      {active.file ? <button className={s.preview} onClick={open}
        aria-label={'放大查看' + active.title} aria-haspopup="dialog" type="button">
        <Sheet key={selected} selected={selected} incoming={!!direction} />
        <span className={s.caption}><span key={selected}>{active.caption}</span><span className={s.maximize}><Icon name="expand" /></span></span>
      </button> : <figure className={s.reference}>
        <img data-moving-page="" src="/images/workroom.webp" alt="台江生产车间的实景照片"/>
        <figcaption className={s.caption}>{active.caption}</figcaption>
      </figure>}
    </div>

    <div className={s.details}>
      {tabs.map(({ value, controls, label }) => {
        const record = records[value];
        return <section key={value} id={controls} role="tabpanel" aria-label={label}
          hidden={selected !== value} className={s.record}>
          <h2>{record.title}</h2>
          <dl>{record.rows.map(([field, text],i) =>
            <div key={field}><dt>{field}</dt>
              <dd>{i===0 ? <CopyNumber label={field} text={text}/> : text}</dd>
            </div>)}</dl>
          <p>{record.note}</p>
          <div className={s.actions}>
            {record.file && <>
              <button type="button" className={'cta ' + s.view} onClick={open} aria-haspopup="dialog">
                查看详情 <Icon name="expand"/>
              </button>
              <a href={record.file} className={'cta ' + s.plain}>打开{value === 'report' ? '完整 PDF' : '原图'}</a>
            </>}
            <a href={'/contact?intent=report&doc=' + value} className={record.file ? 'text-link' : 'cta'}>咨询{label}</a>
          </div>
        </section>;
      })}
    </div>
    {reading && active.file && <DocumentReader title={active.caption} src={active.file}
      sample={stage.current?.querySelector('img')?.currentSrc} onClose={() => setReading(false)} />}
  </section>;
}

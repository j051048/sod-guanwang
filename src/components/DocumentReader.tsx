import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { ReactZoomPanPinchRef } from 'react-zoom-pan-pinch';
import Certificate from './Certificate';
import s from './DocumentReader.module.css';

export const reportUrl = '/documents/HC20240614396A.pdf';

// One complete, unchanged report. Only the report tab loads PDF.js and its local worker.
async function loadReport() {
  const [pdf, worker] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);
  pdf.GlobalWorkerOptions.workerSrc = worker.default;
  return pdf.getDocument({ url: reportUrl }).promise;
}
let source: ReturnType<typeof loadReport> | undefined;
const sheets = new Map<number, Promise<Blob>>();
function getSheet(page: number) {
  const cached = sheets.get(page);
  if (cached) return cached;
  const result = (async () => {
    const doc = await (source ??= loadReport());
    const sheet = await doc.getPage(page);
    const canvas = document.createElement('canvas');
    const viewport = sheet.getViewport({ scale: 2.8 });
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    await sheet.render({ canvas, viewport }).promise;
    // Retain compressed pages in memory only, not three full-size canvas buffers.
    return new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('PDF preview failed'))));
  })().catch(error => {
    source = undefined;
    sheets.delete(page);
    throw error;
  });
  sheets.set(page, result);
  return result;
}

export function ReportPage({ page = 1, preview = false }: { page?: number; preview?: boolean }) {
  const [src, setSrc] = useState<string>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    let url: string | undefined;
    let timer: number | undefined;
    getSheet(page).then(blob => {
      if (!active) return;
      url = URL.createObjectURL(blob);
      setSrc(url);
      if (!preview && page < 3) {
        timer = window.setTimeout(() => { void getSheet(page + 1).catch(() => {}); }, 150);
      }
    }).catch(() => { if (active) setFailed(true); });
    return () => {
      active = false;
      clearTimeout(timer);
      if (url) URL.revokeObjectURL(url);
    };
  }, [page, preview]);

  return src && !failed
    ? <img className={s.report} src={src} draggable={false} alt={'检测报告第 ' + page + ' 页'} onError={() => setFailed(true)} />
    : <span role="status" className={s.message}>
      {!failed ? '正在载入检测报告…' : preview ? '请查看完整 PDF' : '无法预览，请打开完整 PDF'}
    </span>;
}

const icons = {
  expand: 'M9 4H4v5M15 4h5v5M4 15v5h5M20 15v5h-5',
  close: 'm5 5 14 14M19 5 5 19', plus: 'M4 12h16M12 4v16', minus: 'M4 12h16',
  previous: 'm15 5-7 7 7 7', next: 'm9 5 7 7-7 7', open: 'M5 19 19 5m-12 0h12v12',
};
export function Icon({ name }: { name: keyof typeof icons }) {
  return <svg width="22" height="22" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.6"
    strokeLinejoin="round" strokeLinecap="round" fill="none" aria-hidden="true"><path d={icons[name]} /></svg>;
}

type Props = { src: string; title: string; onClose: () => void };

export function DocumentReader({ src, title, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const transform = useRef<ReactZoomPanPinchRef>(null);
  const [viewer, setViewer] = useState<typeof import('./readerZoom')>();
  const [page, setPage] = useState(1);
  const [percent, setPercent] = useState(100);
  const [failed, setFailed] = useState(false);
  const pdf = src === reportUrl;
  const ms = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 180;

  useEffect(() => {
    // Show the native dialog immediately so Escape and focus work during loading.
    const el = dialog.current!;
    el.showModal();
    el.querySelector('button')?.focus({ preventScroll: true });
    import('./readerZoom').then(
      module => { if (el.open) setViewer(module); },
      () => { if (el.open) setFailed(true); },
    );
    return () => { el.close(); };
  }, []);

  function turn(delta: number) {
    const target = page + delta;
    if (!pdf || target < 1 || target > 3) return;
    setPage(target);
    setPercent(100);
  }
  function zoom(direction: number) {
    const view = transform.current;
    if (direction > 0) void view?.zoomIn(.4, ms);
    else if (direction < 0) void view?.zoomOut(.4, ms);
    else void view?.resetTransform(ms);
  }
  function key(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    switch (event.key) {
      case 'ArrowLeft': turn(-1); break;
      case 'ArrowRight': turn(1); break;
      case '+': case '=': zoom(1); break;
      case '-': zoom(-1); break;
      case '0': zoom(0); break;
      default: return;
    }
    event.preventDefault();
  }

  return <dialog ref={dialog} className={s.reader} aria-labelledby="reader-title"
    onClose={onClose} onKeyDown={key}>
    <header className={s.top}>
      <h2 id="reader-title">{title}</h2>
      <a href={src} target="_blank" rel="noopener noreferrer">
        {pdf ? '打开完整 PDF' : '打开原图'} <Icon name="open"/>
      </a>
      <button className={s.close} onClick={() => dialog.current?.close()} aria-label="关闭"><Icon name="close"/></button>
    </header>
    <div className={s.viewport} data-scale={percent}>
      {viewer ? <viewer.TransformWrapper ref={transform} key={page} minScale={1} maxScale={6}
        doubleClick={{ mode: 'toggle', step: .8, animationTime: ms }}
        onTransform={(_, state) => setPercent(Math.round(state.scale * 100))}>
        <viewer.TransformComponent wrapperStyle={{width:'100%',height:'100%'}}
          contentStyle={{width:'100%',height:'100%',alignItems:'center',justifyContent:'center'}}>
          {pdf ? <ReportPage page={page} /> : failed ? <p>无法预览，请打开原图。</p> :
            <Certificate src={src} alt={title + '原图'} onError={() => setFailed(true)} />}
        </viewer.TransformComponent>
      </viewer.TransformWrapper> :
        <span className={s.message} role="status" style={{display:'grid', placeItems:'center', height:'100%'}}>
          {!failed ? '正在载入…' : pdf ? '无法预览，请打开完整 PDF' : '无法预览，请打开原图'}
        </span>}
    </div>
    <div className={s.toolbar}>
      {pdf && <div className={s.paging}>
        <button disabled={page === 1} onClick={() => turn(-1)} aria-label="上一页"><Icon name="previous"/></button>
        <span aria-live="polite">{page} / 3</span>
        <button disabled={page === 3} onClick={() => turn(1)} aria-label="下一页"><Icon name="next"/></button>
      </div>}
      <div>
        <button disabled={percent <= 100} onClick={() => zoom(-1)} aria-label="缩小"><Icon name="minus"/></button>
        <button disabled={!viewer} onClick={() => zoom(0)} aria-label="适应窗口" title="适应窗口（0）" className={s.percent}>{percent}%</button>
        <button disabled={!viewer || percent >= 600} onClick={() => zoom(1)} aria-label="放大"><Icon name="plus"/></button>
      </div>
      <p>双击缩放，放大后可拖动</p>
    </div>
  </dialog>;
}

import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { ReactZoomPanPinchRef } from 'react-zoom-pan-pinch';
import Certificate, { scanRatio } from './Certificate';
import { usePageSwipe } from './DocumentReaderSwipe';
import s from './DocumentReader.module.css';

export const reportUrl = '/documents/HC20240614396A.pdf';

// One file per resolution, each with all three pages in their original order.
// The reader slides the crop over the decoded strip without re-rendering a PDF.
export const reportImage = reportUrl.replace('.pdf', '.webp');
export function ReportPage({ page = 1, preview = false, sample, onLoad, onError }: {
  page?: number; preview?: boolean; sample?: string; onLoad?: () => void; onError?: () => void;
}) {
  const [failed, setFailed] = useState(false);
  if (failed) return <span role="status" className={s.message}>请打开完整 PDF</span>;
  const position = '50% ' + (page - 1) * 50 + '%';
  return <img src={preview ? reportUrl.replace('.pdf', '-sm.webp') : reportImage}
    style={{ objectPosition: position, backgroundImage:sample ? 'url("' + sample + '")' : undefined,
      backgroundSize:'100% 300%', backgroundPosition:position }}
    data-moving-page={preview ? undefined : ''} draggable={false}
    alt={'检测报告第 ' + page + ' 页'} className={s.report}
    onLoad={onLoad} onError={() => { setFailed(true); onError?.(); }} />;
}

const icons = {
  expand: 'M9 4H4v5M15 4h5v5M4 15v5h5M20 15v5h-5',
  close: 'm5 5 14 14M19 5 5 19', plus: 'M4 12h16M12 4v16', minus: 'M4 12h16',
  previous: 'm15 5-7 7 7 7', next: 'm9 5 7 7-7 7', open: 'M5 19 19 5m-12 0h12v12',
  locate: 'M12 2v4m0 12v4M2 12h4m12 0h4M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16m0 6a2 2 0 1 0 0 4 2 2 0 0 0 0-4',
};
export function Icon({ name }: { name: keyof typeof icons }) {
  return <svg width="22" height="22" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.6"
    strokeLinejoin="round" strokeLinecap="round" fill="none" aria-hidden="true"><path d={icons[name]} /></svg>;
}

type Props = { src: string; title: string; sample?: string; onClose: () => void };

export function DocumentReader({ src, title, sample, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const transform = useRef<ReactZoomPanPinchRef>(null);
  const [viewer, setViewer] = useState<typeof import('./readerZoom')>();
  const [page, setPage] = useState(1);
  const [percent, setPercent] = useState(100);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [showMap, setShowMap] = useState(true);
  const pdf = src === reportUrl;
  const canLocate = !failed && !loading && percent > 100;
  const ratio = pdf ? 1666 / 2358 : scanRatio(src);
  const swipe = usePageSwipe(page - 1, 3, turn, pdf && percent === 100 && !!viewer);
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
    if (percent !== 100) void transform.current?.resetTransform(0);
    setPage(target);
    setPercent(100);
  }
  function magnify(target: number, duration = 0) {
    const view = transform.current;
    const box = view?.instance.wrapperComponent?.getBoundingClientRect();
    if (!view || !box) return;
    if (target === 100) void view.resetTransform(duration);
    else void view.zoomToPoint(target / 100, box.x + box.width / 2, box.y + box.height / 2, duration);
  }
  function zoom(direction: number) {
    const levels = [100, 150, 200, 300, 400, 500, 600];
    const next = direction > 0 ? levels.find(n => n > percent) :
      direction < 0 ? levels.findLast(n => n < percent) : 100;
    if (next) magnify(next, ms);
  }
  function key(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    // Radix owns the thumb's arrow keys. They must not also turn the page.
    if ((event.target as HTMLElement).role === 'slider' && event.key.startsWith('Arrow')) return;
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
      <div className={s.title}>
        <h2 id="reader-title">{title}</h2>
        <p>{percent > 100 ? (canLocate && showMap ? '拖动缩略图定位' : '拖动查看细节') :
          pdf ? <><span className={s.touch}>左右滑动翻页</span><span className={s.mouse}>方向键翻页</span></> : '双击缩放'}
          <span className={s.more}> · {percent > 100 ? '双击复位' :
            <><span className={s.touch}>双指放大</span><span className={s.mouse}>滚轮放大</span></>}</span>
        </p>
      </div>
      <a href={src} target="_blank" rel="noopener noreferrer">
        {pdf ? '打开完整 PDF' : '打开原图'} <Icon name="open"/>
      </a>
      <button className={s.close} onClick={() => dialog.current?.close()} aria-label="关闭"><Icon name="close"/></button>
    </header>
    <div className={s.viewport} data-scale={percent} {...swipe}>
      {viewer ? <viewer.TransformWrapper ref={transform} minScale={1} maxScale={6} centerOnInit centerZoomedOut disablePadding
        panning={{ velocityDisabled:ms === 0 }}
        doubleClick={{ mode: 'toggle', step: .8, animationTime: ms }}
        onTransform={(_, state) => setPercent(Math.round(state.scale * 100))}>
        <viewer.TransformComponent wrapperStyle={{width:'100%',height:'100%'}}
          contentClass={s.page} contentStyle={{aspectRatio:String(ratio),width:'min(100%, (100cqh - var(--air)) * ' + ratio + ')'}}>
          {pdf ? <ReportPage page={page} sample={loading ? sample : undefined}
            onLoad={() => setLoading(false)} onError={() => setFailed(true)} /> :
            failed ? <p>无法预览，请打开原图。</p> :
            <Certificate src={src} alt={title + '原图'} preview={loading ? sample : undefined}
              onLoad={() => setLoading(false)} onError={() => setFailed(true)} />}
        </viewer.TransformComponent>
        {canLocate && showMap && <viewer.Navigator src={src} page={page} ratio={ratio} ms={ms} />}
      </viewer.TransformWrapper> :
        <span className={s.message} role="status" style={{display:'grid', placeItems:'center', height:'100%'}}>
          {!failed ? '正在载入…' : pdf ? '无法预览，请打开完整 PDF' : '无法预览，请打开原图'}
        </span>}
      {viewer && loading && !failed && <span className={s.loading} role="status">正在载入高清原件…</span>}
    </div>
    <div className={s.toolbar}>
      {pdf && <div className={s.paging}>
        <button disabled={page === 1} onClick={() => turn(-1)} aria-label="上一页"><Icon name="previous"/></button>
        <span aria-live="polite">{page} / 3</span>
        <button disabled={page === 3} onClick={() => turn(1)} aria-label="下一页"><Icon name="next"/></button>
      </div>}
      <div className={s.zoom}>
        <button disabled={failed || percent <= 100} onClick={() => zoom(-1)} aria-label="缩小"><Icon name="minus"/></button>
        <span className={s.ruler}>
          {viewer && !failed && <viewer.Magnification percent={percent} onChange={magnify} />}
        </span>
        <button disabled={!viewer || failed || percent >= 600} onClick={() => zoom(1)} aria-label="放大"><Icon name="plus"/></button>
        <button disabled={!viewer} onClick={() => zoom(0)} aria-label="适应窗口" title="适应窗口（0）" className={s.percent}>{percent}%</button>
        <button disabled={!canLocate} onClick={() => setShowMap(value => !value)} className={s.locate}
          aria-label="定位缩略图" aria-pressed={canLocate && showMap}
          title={!canLocate ? '放大后可定位' : showMap ? '收起定位缩略图' : '显示定位缩略图'}>
          <Icon name="locate" />
        </button>
      </div>
    </div>
  </dialog>;
}

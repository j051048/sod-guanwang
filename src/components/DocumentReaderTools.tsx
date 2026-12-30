import { memo, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import * as Slider from '@radix-ui/react-slider';
import { MiniMap, useControls } from 'react-zoom-pan-pinch';
import { scanWindow } from './Certificate';
import s from './DocumentReaderTools.module.css';

export function Magnification({percent, onChange}: {percent: number; onChange: (n: number) => void}) {
  return <Slider.Root className={s.scale} min={100} max={600} step={5}
    value={[percent]} onValueChange={([n]) => onChange(n)}>
    <Slider.Track className={s.track}>
      <Slider.Range className={s.range} />
    </Slider.Track>
    <Slider.Thumb className={s.thumb} aria-label="原件缩放比例" aria-valuetext={percent + '%'} />
  </Slider.Root>;
}

const compact = '(max-width: 680px), (max-height: 540px)';

// The map shares the original's decoded pixels and the exact scan crop. Only
// rasterise this small copy once per page, never on a pan or a zoom frame.
export const Navigator = memo(function Navigator({src, page, ratio, ms}: {
  src:string; page:number; ratio:number; ms:number;
}) {
  const {instance, panBy} = useControls();
  const canvas = useRef<HTMLCanvasElement>(null);
  const map = useRef<HTMLDivElement>(null);
  const [small, setSmall] = useState(() => matchMedia(compact).matches);
  const side = small ? 96 : 148;
  const width = Math.round(side * Math.min(1, ratio));
  const height = Math.round(side * Math.min(1, 1 / ratio));

  useEffect(() => {
    const query = matchMedia(compact);
    const resize = () => setSmall(query.matches);
    query.addEventListener('change', resize);
    return () => query.removeEventListener('change', resize);
  }, []);

  useEffect(() => {
    // MiniMap handles touch directly. Avoid a second synthetic mouse tap and
    // Chromium's post-fling suppression of the next toolbar click.
    const element = map.current!;
    const consume = (event: TouchEvent) => {
      if (event.cancelable && event.touches.length === 1) event.preventDefault();
    };
    element.addEventListener('touchstart', consume, { passive: false });
    return () => element.removeEventListener('touchstart', consume);
  }, []);

  useEffect(() => {
    const img = instance.contentComponent?.querySelector('img');
    const ctx = canvas.current?.getContext('2d');
    if (!img?.naturalWidth || !ctx) return;
    const scan = scanWindow(src);
    const w = scan ? scan.width - scan.left - scan.right : img.naturalWidth;
    const h = scan ? scan.height - scan.top - scan.bottom : img.naturalHeight / 3;
    ctx.drawImage(img, scan?.left ?? 0, scan?.top ?? (page - 1) * h, w, h, 0, 0, width * 2, height * 2);
  }, [src, page, instance, width, height]);

  function locate(x: number, y: number) {
    const {wrapperComponent: box, state} = instance;
    if (!box) return;
    void panBy(box.clientWidth / 2 - x * state.scale - state.positionX,
      box.clientHeight / 2 - y * state.scale - state.positionY, ms);
  }

  function move(event: KeyboardEvent) {
    const {wrapperComponent: box} = instance;
    if (!box || event.ctrlKey || event.metaKey || event.altKey) return;
    const x = Number(event.key === 'ArrowLeft') - Number(event.key === 'ArrowRight');
    const y = Number(event.key === 'ArrowUp') - Number(event.key === 'ArrowDown');
    if (!x && !y) return;
    event.preventDefault();
    void panBy(x * box.clientWidth / 4, y * box.clientHeight / 4, 0);
  }

  return <div ref={map} className={s.navigator}>
    <MiniMap width={width} height={height} offsetScale={0} maskColor="#1f1027a6"
      role="group" tabIndex={0} aria-label="定位缩略图，点按、拖动或用方向键平移"
      onClick={(_, point) => locate(point.x, point.y)} onKeyDown={move}
      previewClassName={s.finder} borderColor="#ffda82" zoomable>
      <canvas ref={canvas} width={width * 2} height={height * 2} aria-hidden="true" />
    </MiniMap>
  </div>;
});

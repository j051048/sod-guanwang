import { useRef, type MouseEvent, type PointerEvent } from 'react';

type Drag = {
  id: number; x: number; y: number; locked: boolean;
  page: HTMLElement | null; lastX: number; lastTime: number; speed: number;
};

// A light drag previews the motion. Commit only on release. Native vertical
// scrolling and the reader's two-finger zoom always take precedence.
export function usePageSwipe(position: number, count: number, go: (step: number) => void,
  enabled = true, tap?: () => void, approach?: (index:number) => void) {
  const gesture = useRef<Drag | null>(null);
  const suppress = useRef(false);
  function finish(event?: PointerEvent<HTMLElement>) {
    const drag = gesture.current;
    if (!drag) return;
    gesture.current = null;
    if (!drag.locked) {
      // Chromium can omit click just after a fast swipe. A stationary touch
      // still opens the preview. A vertical scroll or pinch cancels first.
      if (event && tap && event.timeStamp - drag.lastTime < 500 &&
          Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 8) {
        suppress.current = true;
        tap();
      }
      return;
    }
    if (drag.page) {
      const from = drag.page.style.translate;
      drag.page.style.removeProperty('translate');
      if (from) drag.page.animate({translate:[from,'0px']}, {duration:180,easing:'cubic-bezier(.2,.82,.3,1)'});
    }
    if (!event || !enabled) return;
    const dx = event.clientX - drag.x;
    const speed = event.timeStamp - drag.lastTime < 90 ? drag.speed : 0;
    const step = dx < 0 ? 1 : -1;
    if (step * speed > .35 || position + step < 0 || position + step >= count) return;
    if (Math.abs(dx) > 48 || (Math.abs(dx) > 16 && Math.abs(speed) > .45)) go(step);
  }
  return {
    onPointerDown(event: PointerEvent<HTMLElement>) {
      if (!event.isPrimary) return finish();
      suppress.current = false;
      if (event.pointerType === 'mouse' || !enabled) return;
      gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY, locked: false,
        lastTime:event.timeStamp, lastX:event.clientX, speed:0, page:null };
    },
    onPointerMove(event: PointerEvent<HTMLElement>) {
      const drag = gesture.current;
      if (!drag || drag.id !== event.pointerId) return;
      const dx = event.clientX - drag.x;
      if (!drag.locked) {
        const dy = event.clientY - drag.y;
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 8) return;
        if (Math.abs(dy) * 1.25 > Math.abs(dx)) return finish();
        drag.locked = suppress.current = true;
        event.currentTarget.setPointerCapture(event.pointerId);
        const adjacent=position+(dx<0?1:-1);
        if(adjacent>=0 && adjacent<count)approach?.(adjacent);
        if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
          drag.page = event.currentTarget.querySelector('[data-moving-page]');
      }
      const elapsed = event.timeStamp - drag.lastTime;
      if (elapsed > 0) drag.speed = (event.clientX - drag.lastX) / elapsed;
      drag.lastTime = event.timeStamp;
      drag.lastX = event.clientX;
      const edge = (dx > 0 && position === 0) || (dx < 0 && position === count - 1);
      if (drag.page) drag.page.style.translate = dx * (edge ? .11 : .68) + 'px';
    },
    onPointerUp(event: PointerEvent<HTMLElement>) {
      if (event.pointerId === gesture.current?.id) finish(event);
    },
    onPointerCancel() { finish(); },
    onClickCapture(event: MouseEvent<HTMLElement>) {
      if (suppress.current && event.detail) {
        event.preventDefault();
        event.stopPropagation();
      }
      suppress.current = false;
    },
  };
}

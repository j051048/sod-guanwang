import { enablePostDragTap } from './touch-activation';

export function bindArchive(root: HTMLElement) {
  const entries = [...root.querySelectorAll<HTMLAnchorElement>('[data-entry]')];
  const sheets = [...root.querySelectorAll<HTMLElement>('[data-page]')];
  const preview = root.querySelector<HTMLAnchorElement>('[data-preview]')!;
  enablePostDragTap(preview);
  const legend = preview.querySelector<HTMLElement>('[data-legend]')!;
  const count = root.querySelector<HTMLElement>('[data-order]')!;
  const quiet = matchMedia('(prefers-reduced-motion:reduce)');
  let current = 0, revision = 0, timer = 0;
  let start: { id:number; x:number; y:number; w:number; moved:boolean } | undefined;
  let suppress = false;

  function show(index:number) {
    clearTimeout(timer);
    const next = (index + entries.length) % entries.length;
    const direction = next >= current ? 1 : -1;
    const sheet = sheets[next];
    const tpl = sheet.querySelector('template');
    if (next === current && !tpl) return;
    const run = ++revision;
    entries[current].removeAttribute('data-current');
    sheets[current].hidden = true;
    current = next;
    sheet.hidden = false;
    const item = entries[current];
    item.setAttribute('data-current','');
    preview.setAttribute('href',item.getAttribute('href')!);
    legend.textContent = item.dataset.entry!;
    count.textContent = String(current+1).padStart(2,'0');
    root.style.setProperty('--page',String(current));
    if (tpl) tpl.replaceWith(tpl.content);
    const image = sheet.querySelector('img')!;
    image.loading = 'eager';
    preview.setAttribute('aria-busy','true');
    image.decode().catch(()=>{}).then(()=>{
      if (run !== revision) return;
      preview.removeAttribute('aria-busy');
      if (!image.naturalWidth) {
        sheet.setAttribute('data-failed','');
        image.hidden = true;
        return;
      }
      if (!quiet.matches) sheet.animate({
        transform:['translateX('+direction*14+'px) rotateY('+direction*11+'deg)','none'],
        opacity:[.3,1],
      },{duration:300,easing:'cubic-bezier(.2,.72,.18,1)'});
    });
  }
  entries.forEach((item,i)=>{
    item.addEventListener('pointerenter',e=>{
      if(e.pointerType!=='mouse')return;
      clearTimeout(timer);
      timer=window.setTimeout(()=>show(i),85);
    });
    item.addEventListener('pointerleave',()=>clearTimeout(timer));
    item.addEventListener('focus',()=>{if(item.matches(':focus-visible'))show(i)});
  });
  root.querySelectorAll<HTMLButtonElement>('[data-turn]').forEach(button=>{
    enablePostDragTap(button);
    button.onclick=()=>show(current+Number(button.dataset.turn));
  });
  preview.onkeydown = e=>{
    if (e.key!=='ArrowRight' && e.key!=='ArrowLeft') return;
    e.preventDefault();
    show(current+(e.key==='ArrowRight'?1:-1));
  };
  preview.ondragstart = e=>e.preventDefault();
  preview.onpointerdown = e=>{
    if(!e.isPrimary || e.button!==0)return;
    suppress = false;
    start = { id:e.pointerId, x:e.clientX, y:e.clientY, w:preview.clientWidth, moved:false };
  };
  preview.onpointermove = e=>{
    if (start?.id !== e.pointerId) return;
    const dx=e.clientX-start.x;
    if (!start.moved) {
      if (Math.abs(dx)<7) return;
      if (Math.abs(dx)<Math.abs(e.clientY-start.y)) { start=undefined; return; }
      start.moved = suppress = true;
      preview.setPointerCapture(e.pointerId);
    }
    if (!quiet.matches) sheets[current].style.translate = Math.sign(dx)*Math.sqrt(Math.abs(dx))*3+'px 0';
  };
  function release(e:PointerEvent) {
    if (start?.id !== e.pointerId) return;
    const {x,w,moved} = start;
    start=undefined;
    if (!moved) return;
    const dx=e.clientX-x;
    const sheet=sheets[current];
    const from=sheet.style.translate;
    sheet.style.translate='';
    if(e.type==='pointerup' && Math.abs(dx)>Math.min(60,w*.14)) show(current+(dx<0?1:-1));
    else if(!quiet.matches) sheet.animate({translate:[from,'0px 0']},{duration:165,easing:'ease-out'});
  }
  // Touch implicitly captures the original child (e.g. the scan). Its loss
  // bubbles when the link takes over and must not cancel the new drag.
  preview.onlostpointercapture = e=>{ if(e.target===preview) release(e); };
  preview.onpointercancel = preview.onpointerup = release;
  preview.onclick=e=>{ if(suppress && e.detail) e.preventDefault(); };
  show(0);
}

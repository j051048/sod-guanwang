// Use one marker per navigation bar. It also responds to keyboard focus.
export function siteMotion(){
  const nav=document.querySelector<HTMLElement>('.main-nav')!;
  const marker=nav.querySelector<HTMLElement>('[data-nav-marker]')!;
  const current=nav.querySelector<HTMLElement>('[aria-current]');
  let highlighted:HTMLElement|null=null;
  function moveTo(link:HTMLElement|null){
    highlighted=link;
    if(link){
      marker.style.width=link.offsetWidth+'px';
      marker.style.transform='translateX('+link.offsetLeft+'px)';
    }
    marker.style.opacity=link?'1':'0';
  }
  function restore(){
    const active=nav.querySelector<HTMLElement>('a:focus-visible');
    moveTo(active||current);
  }
  nav.querySelectorAll('a').forEach(link=>{
    link.addEventListener('pointerenter',()=>moveTo(link));
    link.addEventListener('focus',()=>moveTo(link));
  });
  nav.addEventListener('pointerleave',restore);
  nav.addEventListener('focusout',()=>queueMicrotask(restore));
  new ResizeObserver(()=>{
    if(nav.offsetWidth){
      moveTo(highlighted||current);
      nav.setAttribute('data-ready','');
    }
  }).observe(nav);

  // Keep the hit area still. Only the highlight and the inner arrow follow the pointer.
  const fine=matchMedia('(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)');
  let active:HTMLElement|undefined,box:DOMRect|undefined,frame=0;
  let x=0,y=0;
  function paint(){
    frame=0;
    if(!active || !box)return;
    const xp=(x-box.left)/box.width-.5,yp=(y-box.top)/box.height-.5;
    active.style.setProperty('--hot-x',(xp+.5)*100+'%');
    active.style.setProperty('--hot-y',(yp+.5)*100+'%');
    active.style.setProperty('--tip-x',(xp*8)+'px');
    active.style.setProperty('--tip-y',(yp*6)+'px');
  }
  function follow(event:PointerEvent){
    x=event.clientX;y=event.clientY;
    if(!frame)frame=requestAnimationFrame(paint);
  }
  function end(){
    if(!active)return;
    active.removeEventListener('pointermove',follow);
    active.removeEventListener('pointerleave',end);
    active.removeAttribute('data-lit');
    for(const prop of ['--hot-x','--hot-y','--tip-x','--tip-y'])active.style.removeProperty(prop);
    active=box=undefined;
    cancelAnimationFrame(frame);
    frame=0;
  }
  document.addEventListener('pointerover',e=>{
    if(!fine.matches || e.pointerType!=='mouse' || !(e.target instanceof Element))return;
    const target=e.target.closest<HTMLElement>('.head-contact,.cta,.explore,[data-direction],[data-magnify]');
    if(!target || target===active)return;
    end();
    active=target;
    box=target.getBoundingClientRect();
    active.dataset.lit='';
    active.addEventListener('pointermove',follow,{passive:true});
    active.addEventListener('pointerleave',end);
    follow(e);
  },{passive:true});
  fine.addEventListener('change',end);
  window.addEventListener('pagehide',end);
}

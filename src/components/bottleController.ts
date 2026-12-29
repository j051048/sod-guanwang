const radians = Math.PI / 180;
const wrap = (angle:number) => ((angle%360)+360)%360;

export function mountBottle(root:HTMLElement){
  const canvas = root.querySelector('canvas')!;
  const poster = root.querySelector('img')!;
  const dock = root.querySelector<HTMLElement>('.rotation')!;
  const prompt = dock.querySelector('span')!;
  const reset = dock.querySelector<HTMLButtonElement>('[data-rotate="0"]')!;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  if((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
  const ctx = canvas.getContext('webgl2', {
    alpha:true,antialias:true,powerPreference:'low-power',preserveDrawingBuffer:false,
  });
  if(!ctx) return;

  const abort = new AbortController();
  const options = {signal:abort.signal};
  let scene:Awaited<ReturnType<typeof import('./bottleScene').bottleScene>> | undefined;
  let frame = 0, angle = 0, target = 0;
  let drag:{id:number; x:number; angle:number}|undefined;
  let intro = 0;
  const resize = new ResizeObserver(()=>{
    if(canvas.clientHeight && scene) {
      scene.size();
      scene.paint(angle*radians);
    }
  });

  function fallback(){
    cancelAnimationFrame(frame);
    resize.disconnect();
    abort.abort();
    canvas.hidden = dock.hidden = true;
    poster.hidden = false;
    scene?.dispose();
    scene = undefined;
  }

  function tick(time:number){
    frame=0;
    if(!scene) return;
    if(intro && !motion.matches) {
      const p=Math.min(1,Math.max(0,(time-intro)/1640));
      angle=-23*Math.sin(p*Math.PI)**2;
      if(p===1) intro=0;
    } else {
      intro=0;
      angle=motion.matches || drag || Math.abs(target-angle)<.15 ? target : angle+(target-angle)*.22;
    }
    scene.paint(angle*radians);
    if(intro || angle!==target) schedule();
    else {
      const degrees=wrap(Math.round(angle));
      canvas.setAttribute('aria-valuenow',String(degrees));
      canvas.setAttribute('aria-valuetext',degrees===0?'正面':degrees+' 度');
    }
  }
  function schedule(){ if(!frame) frame=requestAnimationFrame(tick); }
  function turn(degrees:number){
    intro=0;
    target=degrees;
    const offCenter=wrap(target)>1 && wrap(target)<359;
    prompt.hidden=offCenter;
    reset.hidden=!offCenter;
    schedule();
  }
  function step(direction:number){
    if(!direction) {
      const fromReset=document.activeElement===reset;
      turn(Math.round(target/360)*360);
      if(fromReset) canvas.focus({preventScroll:true});
    } else turn(target+direction*45);
  }

  async function start(){
    if(!ctx) return;
    const {bottleScene}=await import('./bottleScene');
    if(abort.signal.aborted) return;
    canvas.hidden=false;
    const model=await bottleScene(canvas,ctx);
    if(abort.signal.aborted) { model.dispose(); return; }
    scene=model;
    scene.paint(0);
    poster.hidden=true;
    dock.hidden=false;
    if(!motion.matches && matchMedia('(hover:hover)').matches) {
      intro=performance.now();schedule();
    }
    resize.observe(canvas);
    canvas.addEventListener('pointerdown',event=>{
      if(event.button!==0 || !event.isPrimary) return;
      canvas.setPointerCapture(event.pointerId);
      turn(angle);
      drag={id:event.pointerId,x:event.clientX,angle};
    },options);
    canvas.addEventListener('pointermove',event=>{
      if(!drag || event.pointerId!==drag.id) return;
      turn(drag.angle+(event.clientX-drag.x)*216/canvas.clientWidth);
    },options);
    canvas.addEventListener('lostpointercapture',()=>{drag=undefined;},options);
    canvas.addEventListener('keydown',event=>{
      switch(event.key) {
        case 'ArrowLeft': case 'ArrowDown': step(-1); break;
        case 'ArrowRight': case 'ArrowUp': step(1); break;
        case 'Home': case '0': step(0); break;
        case 'End': turn(Math.round((target-359)/360)*360+359); break;
        default: return;
      }
      event.preventDefault();
    },options);
    dock.querySelectorAll<HTMLButtonElement>('[data-rotate]').forEach(button=>
      button.addEventListener('click',()=>step(Number(button.dataset.rotate)),options));
  }

  canvas.addEventListener('webglcontextlost',fallback,options);
  window.addEventListener('pagehide',event=>{if(!event.persisted) fallback();},options);
  start().catch(fallback);
}

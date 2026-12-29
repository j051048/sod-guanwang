const radians = Math.PI / 180;
const wrap = (angle:number) => ((angle%360)+360)%360;

// A browser can suppress the first synthetic click immediately after a fling.
// Handle a stationary touch on release, keeping native keyboard clicks intact.
export function enablePostDragTap(control:HTMLElement, signal?:AbortSignal){
  let start:Touch|undefined;
  control.addEventListener('touchstart',event=>{
    start=event.touches.length===1 ? event.touches[0] : undefined;
  },{signal,passive:true});
  control.addEventListener('touchend',event=>{
    const finger=event.changedTouches[0];
    if(!start || event.touches.length || !event.cancelable || finger.identifier!==start.identifier)return;
    if(Math.hypot(finger.clientX-start.clientX,finger.clientY-start.clientY)>10)return;
    event.preventDefault();
    const action=control instanceof HTMLLabelElement ? control.control : control;
    action?.click();
  },{signal,passive:false});
}

export function mountBottle(root:HTMLElement){
  const canvas = root.querySelector('canvas')!;
  const poster = root.querySelector('img')!;
  const ticks = root.querySelector<SVGSVGElement>('.ticks')!;
  const readout = root.querySelector<HTMLElement>('[data-angle]')!;
  const dock = root.querySelector<HTMLElement>('.rotation')!;
  const prompt = dock.querySelector('span')!;
  const reset = dock.querySelector<HTMLButtonElement>('[data-rotate="0"]')!;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const connection=(navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  if(connection?.saveData || connection?.effectiveType?.endsWith('2g')) return;

  const abort = new AbortController();
  const options = {signal:abort.signal};
  let scene:Awaited<ReturnType<typeof import('./bottleScene').bottleScene>> | undefined;
  let frame = 0, angle = 0, displayed = 0;
  let spin:{from:number; to:number; start:number; duration:number; flick:boolean}|undefined;
  let drag:{
    id:number; x:number; y:number; angle:number; degreesPerPixel:number;
    lastX:number; time:number; speed:number; moved:boolean;
  }|undefined;
  let intro = 0, visible=false, started=false;
  const resize = new ResizeObserver(()=>{
    if(canvas.clientHeight && scene) {
      scene.size();
      schedule();
    }
  });
  const inView=new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting;
    sync();
  });

  function fallback(){
    cancelAnimationFrame(frame);
    resize.disconnect();
    inView.disconnect();
    abort.abort();
    canvas.hidden = dock.hidden = readout.hidden = true;
    ticks.style.transform = '';
    poster.hidden = false;
    scene?.dispose();
    scene = undefined;
  }

  function indicate(){
    ticks.style.transform='rotate('+angle+'deg)';
    const degrees=wrap(Math.round(angle));
    if(degrees!==displayed) {
      displayed=degrees;
      readout.textContent=String(degrees).padStart(3,'0')+'°';
    }
    // Don't announce every intermediate frame of a keyboard turn.
    if(!intro && !spin){
      canvas.setAttribute('aria-valuenow',String(degrees));
      canvas.setAttribute('aria-valuetext',degrees===0?'正面':degrees+' 度');
    }
    const offCenter=!intro && degrees!==0;
    if(prompt.hidden!==offCenter){
      prompt.hidden=offCenter;
      reset.hidden=!offCenter;
    }
  }

  function tick(time:number){
    frame=0;
    if(!scene) return;
    if(intro) {
      const p=motion.matches ? 1 : Math.min(1,Math.max(0,(time-intro)/1640));
      angle=p===1 ? 0 : -23*Math.sin(p*Math.PI)**2;
      if(p===1) intro=0;
    } else if(spin){
      const p=motion.matches ? 1 : Math.min(1,Math.max(0,(time-spin.start)/spin.duration));
      angle=spin.to+(spin.from-spin.to)*(1-p)**3;
      if(p===1) spin=undefined;
    }
    scene.paint(angle*radians);
    indicate();
    if(intro || spin) schedule();
  }
  function schedule(){ if(!frame && visible && !document.hidden) frame=requestAnimationFrame(tick); }
  function turn(to:number,duration=310,flick=false){
    intro=0;
    drag=undefined;
    spin={from:angle,to,start:performance.now(),duration,flick};
    schedule();
  }
  function step(direction:number){
    // Repeated key presses queue exact steps. Interrupt a free spin at the visible angle.
    const at=intro ? 0 : spin && !spin.flick ? spin.to : angle;
    if(!direction) {
      const fromReset=document.activeElement===reset;
      turn(Math.round(angle/360)*360,380);
      if(fromReset) canvas.focus({preventScroll:true});
    } else turn(at+direction*45);
  }

  function grab(event:PointerEvent){
    if(event.button!==0 || !event.isPrimary || drag) return;
    // A thumb can start anywhere on the dial. Leave the controls and vertical scroll alone.
    if(event.target!==canvas && (event.pointerType!=='touch' ||
        (event.target as Element).closest('figcaption'))) return;
    canvas.setPointerCapture(event.pointerId);
    spin=undefined;
    intro=0;
    // The label projects to a radius of 15.7% of the canvas height. One CSS
    // pixel under the finger moves the front of the label by one CSS pixel.
    const degreesPerPixel=1/(.157*canvas.clientHeight*radians);
    drag={id:event.pointerId,x:event.clientX,y:event.clientY,angle,degreesPerPixel,
      lastX:event.clientX,time:event.timeStamp,speed:0,moved:false};
    schedule();
  }
  function move(event:PointerEvent){
    if(!drag || event.pointerId!==drag.id || event.clientX===drag.lastX) return;
    const dx=event.clientX-drag.x;
    if(!drag.moved && event.pointerType==='touch' &&
      Math.abs(dx)<Math.max(5,Math.abs(event.clientY-drag.y))) return;
    // Filter only the release velocity. The angle itself is never interpolated during a drag.
    const elapsed=Math.max(1,event.timeStamp-drag.time);
    const speed=(event.clientX-drag.lastX)/elapsed;
    const weight=1-Math.exp(-elapsed/30);
    if(speed*drag.speed<0) drag.speed=0;
    drag.speed+=weight*(speed-drag.speed);
    drag.lastX=event.clientX;
    drag.time=event.timeStamp;
    drag.moved=true;
    angle=drag.angle+dx*drag.degreesPerPixel;
    schedule();
  }
  function release(event:PointerEvent){
    if(!drag || event.pointerId!==drag.id) return;
    if(event.type==='pointerup') move(event);
    const {speed,time,degreesPerPixel}=drag;
    drag=undefined;
    if(event.type!=='pointerup' || motion.matches) return;
    const velocity=speed*Math.max(0,1-(event.timeStamp-time)/80);
    if(Math.abs(velocity)<.23) return;
    // The cubic's initial derivative is 3. Match the release speed and cap travel
    // below a quarter turn even for a very fast flick on a short screen.
    const duration=Math.min(340,110+Math.abs(velocity)*160);
    const distance=velocity*degreesPerPixel*duration/3;
    turn(angle+Math.max(-72,Math.min(72,distance)),duration,true);
  }

  function sync(){
    if(document.hidden || !visible){
      cancelAnimationFrame(frame);
      frame=0;
      drag=undefined;
    } else if(scene) schedule();
    else if(!started){
      started=true;
      start().catch(fallback);
    }
  }

  async function start(){
    // Let the static product paint before requesting GPU resources.
    await poster.decode().catch(()=>{});
    await new Promise<void>(resolve=>{
      if('requestIdleCallback' in window) requestIdleCallback(()=>resolve(),{timeout:300});
      else requestAnimationFrame(()=>resolve());
    });
    if(abort.signal.aborted) return;
    if(!visible || document.hidden){started=false;return}
    const ctx=canvas.getContext('webgl2',{
      alpha:true,antialias:true,powerPreference:'low-power',preserveDrawingBuffer:false,
    });
    if(!ctx) return fallback();
    // Start the label download alongside the renderer, after the WebGL and data checks.
    const foil=new Image();
    foil.decoding='async';
    foil.fetchPriority='low';
    foil.src='/study/foil.webp?v=sgm2';
    const {bottleScene}=await import('./bottleScene');
    if(abort.signal.aborted) return;
    // Size the surface without exposing a slider before its handlers are ready.
    canvas.style.visibility='hidden';
    canvas.hidden=false;
    const model=await bottleScene(canvas,ctx,foil);
    if(abort.signal.aborted) { model.dispose(); return; }
    scene=model;
    scene.paint(0);
    canvas.style.visibility='';
    poster.hidden=true;
    dock.hidden=readout.hidden=false;
    if(!motion.matches && matchMedia('(hover:hover)').matches) {
      intro=performance.now();schedule();
    }
    resize.observe(canvas);
    root.addEventListener('pointerdown',grab,options);
    canvas.addEventListener('pointermove',move,options);
    canvas.addEventListener('pointerup',release,options);
    canvas.addEventListener('pointercancel',release,options);
    canvas.addEventListener('lostpointercapture',release,options);
    canvas.addEventListener('keydown',event=>{
      switch(event.key) {
        case 'ArrowLeft': case 'ArrowDown': step(-1); break;
        case 'ArrowRight': case 'ArrowUp': step(1); break;
        case 'Home': case '0': step(0); break;
        case 'End': turn(Math.round((angle-359)/360)*360+359); break;
        default: return;
      }
      event.preventDefault();
    },options);
    dock.querySelectorAll<HTMLButtonElement>('[data-rotate]').forEach(button=>{
      button.addEventListener('click',()=>step(Number(button.dataset.rotate)),options);
      enablePostDragTap(button,abort.signal);
    });
  }

  canvas.addEventListener('webglcontextlost',fallback,options);
  window.addEventListener('pagehide',event=>{if(!event.persisted) fallback();},options);
  document.addEventListener('visibilitychange',sync,options);
  inView.observe(root);
}

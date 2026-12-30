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
  const ruler = dock.querySelector<HTMLElement>('.ruler')!;
  const marks = ruler.querySelector('i')!;
  const presets = dock.querySelectorAll<HTMLButtonElement>('[data-view]');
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
    lastX:number; time:number; speed:number; moved:boolean; rulerOffset?:number;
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
    marks.style.transform='translateX('+(angle%45)+'px)';
    const degrees=wrap(Math.round(angle));
    if(degrees!==displayed) {
      displayed=degrees;
      readout.textContent=String(degrees).padStart(3,'0')+'°';
    }
    if(!intro) for(const button of presets){
      const pressed=String(degrees===Number(button.dataset.view));
      if(button.getAttribute('aria-pressed')!==pressed) button.setAttribute('aria-pressed',pressed);
    }
    // Don't announce every intermediate frame of a keyboard turn.
    if(!intro && !spin){
      canvas.setAttribute('aria-valuenow',String(degrees));
      canvas.setAttribute('aria-valuetext',degrees===0?'正面':degrees+' 度');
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
      // The readout should never show a settled whole degree while a fraction
      // still remains in the easing tail and could offset the next drag.
      if(Math.abs(angle-spin.to)<.5) {
        angle=spin.to;
        spin=undefined;
      }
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
  function step(delta:number){
    // Repeated key presses queue exact steps. Interrupt a free spin at the visible angle.
    const at=intro ? 0 : spin && !spin.flick ? spin.to : angle;
    turn(at+delta);
  }
  function show(view:number){
    // Choose the closest equivalent angle even after several revolutions.
    turn(Math.round((angle-view)/360)*360+view,420);
  }

  function grab(event:PointerEvent){
    if(event.button!==0 || !event.isPrimary || drag) return;
    // Leave native scrolling alone. Touch may start anywhere on the dial.
    const target=event.target as Element;
    const onRuler=ruler.contains(target);
    if(!onRuler && target!==canvas && (event.pointerType!=='touch' || target.closest('figcaption'))) return;
    (onRuler ? ruler : canvas).setPointerCapture(event.pointerId);
    spin=undefined;
    intro=0;
    // The label projects to a radius of 15.7% of the canvas height. One CSS
    // pixel under the finger moves the front of the label by one CSS pixel.
    const degreesPerPixel=onRuler ? 1 : 1/(.157*canvas.clientHeight*radians);
    const track=onRuler ? ruler.getBoundingClientRect() : undefined;
    drag={id:event.pointerId,x:event.clientX,y:event.clientY,angle,degreesPerPixel,
      rulerOffset:track ? event.clientX-track.left-track.width/2 : undefined,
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
    const {speed,time,degreesPerPixel,rulerOffset,moved}=drag;
    drag=undefined;
    // Never coast past the hand-set degree. A tap advances by the nearest 5° mark.
    if(rulerOffset!==undefined){
      if(event.type==='pointerup' && !moved) turn(angle+Math.round(rulerOffset/5)*5,230);
      return;
    }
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
    // The label spans about a third of the bottle height. Allow π texels per
    // projected pixel around the cylinder, using the same DPR cap as the renderer.
    const pixels=poster.clientHeight*Math.min(2.5,Math.max(1.5,devicePixelRatio));
    foil.src=(pixels<=1100 ? root.dataset.smallFoil : root.dataset.foil)!;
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
    root.addEventListener('pointermove',move,options);
    root.addEventListener('pointerup',release,options);
    root.addEventListener('pointercancel',release,options);
    root.addEventListener('lostpointercapture',release,options);
    canvas.addEventListener('keydown',event=>{
      const increment=event.shiftKey?1:45;
      switch(event.key) {
        case 'ArrowLeft': case 'ArrowDown': step(-increment); break;
        case 'ArrowRight': case 'ArrowUp': step(increment); break;
        case 'Home': case '0': show(0); break;
        case 'End': show(359); break;
        default: return;
      }
      event.preventDefault();
    },options);
    dock.querySelectorAll('button').forEach(button=>{
      button.addEventListener('click',()=>{
        if(button.dataset.view===undefined) return step(Number(button.dataset.rotate));
        show(Number(button.dataset.view));
        if(button===document.activeElement) canvas.focus({preventScroll:true});
      },options);
      enablePostDragTap(button,abort.signal);
    });
  }

  canvas.addEventListener('webglcontextlost',fallback,options);
  window.addEventListener('pagehide',event=>{if(!event.persisted) fallback();},options);
  document.addEventListener('visibilitychange',sync,options);
  inView.observe(root);
}

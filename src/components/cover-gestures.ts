import BezierEasing from 'bezier-easing';
import {enablePostDragTap} from './touch-activation';
import {odometer} from './native-counter';
import {allowWarmup} from './network';

interface Pan {
  id:number; x:number; y:number; width:number; lastX:number; time:number;
  velocity:number; delta:number; locked:boolean;
}

const soften=BezierEasing(.17,.7,.32,1);
const settle='cubic-bezier(.17,.82,.23,1)';

export function coverGestures(root:HTMLElement,reduced:MediaQueryList) {
  // Limit this hint to the cover so other routes can inline the small global
  // navigation script. Only the public HTML is eligible, never the inquiry API.
  document.querySelector('.site-header .menu-btn')?.addEventListener('click',()=>{
    if(!allowWarmup())return;
    const link=document.createElement('link');
    if(!link.relList.supports('prefetch'))return;
    link.rel='prefetch';
    link.as='document';
    link.href='/product';
    link.fetchPriority='low';
    document.head.append(link);
  },{once:true});
  const scenes=[...root.querySelectorAll<HTMLElement>('.scene')];
  const text=[...root.querySelectorAll<HTMLElement>('.scene-copy')];
  const labels=[...root.querySelectorAll<HTMLElement>('.caption > span')];
  const stills=[...root.querySelectorAll<HTMLButtonElement>('[data-scene]')];
  const strip=root.querySelector<HTMLElement>('.stills')!;
  const index=odometer(root.querySelector<HTMLElement>('.counter__no')!,1);
  const rail=root.querySelector<HTMLElement>('.counter i')!;
  const glass=root.querySelector<HTMLButtonElement>('[data-magnify]')!;
  enablePostDragTap(glass);
  let lens:ReturnType<typeof import('./cover-lens').coverLens>|undefined;
  let current=0,requested=0,revision=0,paintId=0;
  let pan:Pan|undefined, hold=0;
  const touch=matchMedia('(pointer:coarse)');
  let preview=-1,progress=0;
  let release:Animation|undefined;
  let homeAnimation:Animation|undefined;
  let copyAnimation:Animation|undefined;

  function step(from:number,delta:number){return (from+delta+scenes.length)%scenes.length}
  function prepare(n:number){
    const scene=scenes[n], template=scene.querySelector('template');
    if(template) template.replaceWith(template.content);
    return scene.querySelector('img')!;
  }
  // Only warm one adjacent image after a deliberate touch. Reuse its actual
  // picture element so the browser chooses one resolution and one format.
  function warm(n:number){
    if(!allowWarmup() || !scenes[n].querySelector('template'))return;
    const img=prepare(n);
    void img.decode().catch(()=>{});
  }
  function arc(fraction:number,direction:number){
    return 'ellipse('+fraction*109+'% 136% at '+(direction>0?100:0)+'% 50%)';
  }
  function rest(){
    cancelAnimationFrame(paintId);
    paintId=0;
    release?.cancel();
    homeAnimation?.cancel();
    copyAnimation?.cancel();
    release=homeAnimation=copyAnimation=undefined;
    scenes.forEach((scene,i)=>{
      scene.classList.toggle('front',i===current);
      scene.style.removeProperty('clip-path');
      scene.style.removeProperty('z-index');
      scene.style.removeProperty('translate');
    });
    text.forEach(el=>el.style.removeProperty('translate'));
    rail.style.removeProperty('--pull');
    root.removeAttribute('data-sliding');
    if(!strip.hasAttribute('data-scrub'))strip.style.removeProperty('--cursor');
    root.removeAttribute('aria-busy');
    preview=-1;
    progress=0;
  }

  // Clip in screen coordinates so the centre of the curved edge follows the finger.
  // The foreground lettering moves less than the image and remains readable.
  function paint(){
    paintId=0;
    if(!pan?.locked || reduced.matches) return;
    const direction=pan.delta<0?1:-1;
    const target=step(current,direction);
    if(preview!==target){
      if(preview>=0) scenes[preview].classList.remove('front');
      preview=target;
      const image=prepare(target);
      if(!image.complete) image.decode().then(()=>{if(pan?.locked) schedule()}).catch(()=>{});
    }
    progress=Math.min(1,Math.abs(pan.delta)/pan.width);
    const pull=soften(progress)*direction;
    const scene=scenes[target];
    scenes[current].style.translate=(-pull*3.2)+'% 0';
    text[current].style.translate=(-pull*6)+'% 0';
    rail.style.setProperty('--pull',String(pull*.75));
    strip.style.setProperty('--cursor',String(current+(target-current)*progress));
    const image=scene.querySelector('img')!;
    if(!image.complete || !image.naturalWidth) return;
    scene.style.clipPath=arc(progress/1.09,direction);
    scene.style.zIndex='2';
    scene.classList.add('front');
  }
  function schedule(){ if(!paintId)paintId=requestAnimationFrame(paint) }

  function rewind(){
    requested=current;
    root.removeAttribute('data-sliding');
    rail.style.removeProperty('--pull');
    strip.style.removeProperty('--cursor');
    if(!progress || preview===-1 || reduced.matches) return rest();
    const options={duration:240,easing:settle};
    const previous=scenes[current], copy=text[current], next=scenes[preview];
    homeAnimation=previous.animate({translate:[previous.style.translate,'0% 0']},options);
    copyAnimation=copy.animate({translate:[copy.style.translate,'0% 0']},options);
    if(next.classList.contains('front')){
      release=next.animate({clipPath:[next.style.clipPath,arc(0,preview===step(current,1)?1:-1)]},options);
    }
    const id=revision;
    homeAnimation.onfinish=()=>{if(id===revision)rest()};
  }

  async function show(direction:number,dragged=false){
    const target=step(requested,direction), id=++revision;
    lens?.close();
    if(!dragged) rest();
    requested=target;
    if(target===current)return rest();
    const next=scenes[target], image=prepare(target);
    root.setAttribute('aria-busy','true');
    await image.decode().catch(()=>{});
    if(id!==revision) return;
    if(!image.naturalWidth)return rewind();
    const previous=current;
    const refocus=text[previous].contains(document.activeElement);
    const canContinue=dragged && preview===target && next.classList.contains('front');
    const start=canContinue?next.style.clipPath:arc(0,direction);
    const distance=canContinue?progress:0;
    const from=scenes[previous].style.translate||'0% 0';
    rest();
    current=target;
    root.style.setProperty('--page',String(current));
    root.style.setProperty('--handoff-x',direction>0?'16px':'-16px');
    index.update(current+1,direction);
    scenes.forEach((scene,i)=>{
      scene.style.zIndex=i===current?'2':i===previous?'1':'0';
      scene.classList.toggle('front',i===current||i===previous);
      scene.setAttribute('aria-hidden',String(i!==current));
      stills[i].setAttribute('aria-pressed',String(i===current));
      text[i].hidden=labels[i].hidden=i!==current;
    });
    if(refocus)text[current].querySelector('a')?.focus({preventScroll:true});
    if(reduced.matches)return rest();
    const duration=dragged
      ? (touch.matches ? Math.round(105+190*(1-distance)) : Math.round(160+295*(1-distance)))
      : (touch.matches ? 480 : 720);
    if(dragged){
      // Direct manipulation keeps the finger-pinned arc and its directional release.
      const timing={duration,easing:settle};
      release=next.animate({clipPath:[start,arc(1,direction)]},timing);
      homeAnimation=scenes[previous].animate({translate:[from,(-direction*4.5)+'% 0']},timing);
    }else{
      // Button, thumbnail and keyboard changes hand off in the travel direction.
      // Both pictures move together; the incoming copy follows the same vector.
      const timing={duration,easing:'cubic-bezier(.17,.82,.23,1)'};
      release=next.animate([
        {opacity:.08,transform:`translate3d(${direction*2.4}%,0,0) scale(1.024)`},
        {opacity:1,transform:'translate3d(0,0,0) scale(1)'}
      ],timing);
      homeAnimation=scenes[previous].animate([
        {opacity:1,transform:'translate3d(0,0,0) scale(1)'},
        {opacity:0,transform:`translate3d(${-direction*1.2}%,0,0) scale(1.012)`}
      ],{duration:Math.round(duration*.84),easing:timing.easing});
    }
    release.onfinish=()=>{if(id===revision)rest()};
  }

  function stopPan(cancel:boolean){
    clearTimeout(hold);
    const gesture=pan;
    if(!gesture?.locked){pan=undefined;return}
    // A flick may end before the next animation frame. Continue from the last
    // finger position without starting the wipe again at the screen edge.
    cancelAnimationFrame(paintId);
    if(!cancel && paintId)paint();
    paintId=0;
    pan=undefined;
    if(root.hasPointerCapture(gesture.id))root.releasePointerCapture(gesture.id);
    const {delta,velocity,width}=gesture;
    const fling=Math.abs(delta)>16 && velocity*delta>0 && Math.abs(velocity)>.48;
    const reversal=velocity*delta<0 && Math.abs(velocity)>.36;
    if(!cancel && !reversal && (fling || Math.abs(delta)>Math.min(115,width*.18))){
      void show(delta<0?1:-1,true);
    }else rewind();
  }
  root.addEventListener('pointerdown',event=>{
    if(!event.isPrimary){stopPan(true);return}
    if(event.button!==0 || (event.target as Element).closest('a, button, .controls, [data-loupe]'))return;
    pan={id:event.pointerId,x:event.clientX,y:event.clientY,width:root.clientWidth,
      lastX:event.clientX,time:event.timeStamp,velocity:0,delta:0,locked:false};
    if(event.pointerType==='touch'){
      clearTimeout(hold);
      hold=window.setTimeout(()=>{if(pan && !pan.locked)warm(step(current,1))},145);
    }
  });
  root.addEventListener('pointermove',event=>{
    if(!pan || event.pointerId!==pan.id)return;
    const dx=event.clientX-pan.x, dy=event.clientY-pan.y;
    if(!pan.locked){
      if(Math.max(Math.abs(dx),Math.abs(dy))<7)return;
      clearTimeout(hold);
      if(Math.abs(dy)*1.15>Math.abs(dx)){pan=undefined;return}
      pan.locked=true;
      ++revision;
      requested=current;
      rest();
      lens?.close();
      root.setPointerCapture(event.pointerId);
      root.setAttribute('data-sliding','');
      prepare(step(current,dx<0?1:-1));
      index.enable();
    }
    const elapsed=event.timeStamp-pan.time;
    if(elapsed>0){
      const speed=(event.clientX-pan.lastX)/Math.max(4,elapsed);
      pan.velocity=elapsed>75?speed:pan.velocity*.25+speed*.75;
      pan.lastX=event.clientX;
      pan.time=event.timeStamp;
    }
    pan.delta=dx;
    schedule();
  });
  root.addEventListener('pointerup',event=>{
    if(!pan || event.pointerId!==pan.id)return;
    if(event.timeStamp-pan.time>85)pan.velocity=0;
    stopPan(false);
  });
  function cancel(event:PointerEvent){
    if(event.pointerId===pan?.id)stopPan(true);
  }
  root.addEventListener('pointercancel',cancel);
  root.addEventListener('lostpointercapture',e=>{if(e.target===root)cancel(e)});
  root.addEventListener('pointerleave',()=>{if(!pan?.locked)pan=undefined});
  window.addEventListener('blur',()=>stopPan(true));
  // The ring follows the finger between frames. Only commit a new scene on
  // release, so a quick pass across three stops never queues three downloads.
  let scrub:{id:number;start:number;left:number;size:number}|undefined;
  function seek(i:number){
    stopPan(true);
    if(i!==requested)void show(i===step(requested,1)?1:-1);
  }
  function position(x:number) {
    return Math.max(0,Math.min(stills.length-1,(x-scrub!.left)/scrub!.size-.5));
  }
  function endScrub(){
    if(!scrub)return;
    const id=scrub.id;
    scrub=undefined;
    if(strip.hasPointerCapture(id))strip.releasePointerCapture(id);
    strip.removeAttribute('data-scrub');
    strip.style.removeProperty('--cursor');
  }
  strip.addEventListener('pointerdown',e=>{
    if(!e.isPrimary || e.button!==0)return;
    const box=strip.getBoundingClientRect();
    scrub={id:e.pointerId,start:e.clientX,left:box.left,size:box.width/stills.length};
  });
  strip.addEventListener('pointermove',e=>{
    if(scrub?.id!==e.pointerId)return;
    if(!strip.hasAttribute('data-scrub')){
      if(Math.abs(e.clientX-scrub.start)<6)return;
      strip.setPointerCapture(e.pointerId);
      strip.setAttribute('data-scrub','');
    }
    const value=position(e.clientX);
    strip.style.setProperty('--cursor',String(reduced.matches?Math.round(value):value));
  });
  strip.addEventListener('pointerup',e=>{
    if(scrub?.id!==e.pointerId)return;
    const i=strip.hasAttribute('data-scrub')?Math.round(position(e.clientX)):-1;
    endScrub();
    if(i!==-1)seek(i);
  });
  strip.addEventListener('pointerleave',()=>{if(!strip.hasAttribute('data-scrub'))endScrub()});
  strip.addEventListener('pointercancel',endScrub);
  strip.addEventListener('lostpointercapture',e=>{if(e.target===strip)endScrub()});
  window.addEventListener('blur',endScrub);
  stills.forEach((button,i)=>{
    enablePostDragTap(button);
    let timer=0;
    const hint=()=>{if(allowWarmup()){warm(i);index.enable()}};
    button.addEventListener('pointerenter',e=>{
      if(e.pointerType==='mouse')timer=window.setTimeout(hint,130);
    });
    button.addEventListener('pointerleave',()=>clearTimeout(timer));
    button.addEventListener('click',()=>seek(i));
  });
  root.querySelectorAll<HTMLButtonElement>('[data-direction]').forEach(button=>{
    const delta=Number(button.dataset.direction);
    const hint=()=>{if(allowWarmup()){warm(step(requested,delta));index.enable()}};
    button.addEventListener('click',()=>{stopPan(true);void show(delta)});
    button.addEventListener('pointerenter',hint,{passive:true});
    button.addEventListener('focus',hint);
  });
  root.addEventListener('keydown',e=>{
    if(e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey)return;
    if(e.key==='Escape'){endScrub();stopPan(true);lens?.close();return}
    if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
      e.preventDefault();
      stopPan(true);
      void show(e.key==='ArrowRight'?1:-1);
    }
  });
  reduced.addEventListener('change',()=>{stopPan(true);requested=current;++revision;rest()});
  glass.addEventListener('pointerdown',()=>{
    if(!lens && allowWarmup())void import('./cover-lens').catch(()=>{});
  },{passive:true});
  glass.addEventListener('click',async()=>{
    if(lens)return lens.toggle();
    const id=revision;
    try{
      const {coverLens}=await import('./cover-lens');
      if(id!==revision)return;
      lens??=coverLens(root,glass,reduced);
      lens.toggle();
    }catch{glass.hidden=true}
  });
}

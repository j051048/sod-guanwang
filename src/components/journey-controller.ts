import type { EmblaCarouselType } from 'embla-carousel';
import { initOrigins } from './origins-controller';
import { mountImage, near, scrollZone, smooth, wireKeys } from './journey-viewport';
import { allowWarmup } from './network';
import { rollingIndex } from './rolling-index';

// The fruit plates and the five process stops share a horizontal rail.
// Cache its actual centres on contact, then write at most once per frame.
function scrubRail(
  rail:HTMLElement, buttons:HTMLButtonElement[], selected:()=>number,
  preview:(value:number)=>void, settle:(index:number)=>void, disabled?:MediaQueryList
) {
  const last=buttons.length-1;
  let drag:{id:number;x:number;y:number;start:number;stride:number;initial:number;value:number;locked:boolean}|undefined;
  let frame=0, suppressClick=false;
  function finish(cancelled:boolean) {
    if(!drag)return;
    const {id,initial,locked,value}=drag;
    drag=undefined;
    if(!locked)return;
    cancelAnimationFrame(frame);
    frame=0;
    delete rail.dataset.scrubbing;
    if(rail.hasPointerCapture(id))rail.releasePointerCapture(id);
    const index=cancelled ? initial : Math.round(value);
    settle(index);
    if(rail.contains(document.activeElement))buttons[index].focus({preventScroll:true});
  }
  rail.addEventListener('pointerdown',event=>{
    if(!event.isPrimary || event.button!==0 || drag)return;
    suppressClick=false;
    if(disabled?.matches)return;
    const first=buttons[0].getBoundingClientRect(), end=buttons[last].getBoundingClientRect();
    const start=first.x+first.width/2, stride=(end.x+end.width/2-start)/last;
    if(stride<=0)return;
    drag={id:event.pointerId,x:event.clientX,y:event.clientY,start,stride,initial:selected(),value:0,locked:false};
  });
  rail.addEventListener('pointermove',event=>{
    if(!drag || drag.id!==event.pointerId)return;
    if(!drag.locked){
      const dx=Math.abs(event.clientX-drag.x), dy=Math.abs(event.clientY-drag.y);
      if(Math.max(dx,dy)<6)return;
      if(dy>=dx){drag=undefined;return}
      drag.locked=suppressClick=true;
      rail.setPointerCapture(drag.id);
      rail.dataset.scrubbing='';
    }
    drag.value=Math.max(0,Math.min(last,(event.clientX-drag.start)/drag.stride));
    if(!frame)frame=requestAnimationFrame(()=>{
      frame=0;
      if(drag)preview(drag.value);
    });
  });
  function release(event:PointerEvent){
    if(event.pointerId===drag?.id)finish(event.type!=='pointerup');
  }
  rail.addEventListener('pointerup',release);
  rail.addEventListener('pointercancel',release);
  rail.addEventListener('lostpointercapture',event=>{if(event.target===rail)release(event)});
  rail.addEventListener('pointerleave',()=>{if(!drag?.locked)drag=undefined});
  rail.addEventListener('click',event=>{
    if(suppressClick && event.detail)event.stopImmediatePropagation();
  },true);
  const cancel=()=>finish(true);
  window.addEventListener('blur',cancel);
  window.addEventListener('keydown',event=>{if(event.key==='Escape')cancel()});
  disabled?.addEventListener('change',cancel);
}

function initCellar(cellar:HTMLElement, fruitIndex:()=>number) {
  const tunnel=cellar.querySelector<HTMLElement>('[data-tunnel]')!;
  const steps=cellar.querySelector<HTMLElement>('[data-steps]')!;
  const buttons=[...steps.querySelectorAll('button')];
  const frames=[...cellar.querySelectorAll<HTMLElement>('[data-photo]')];
  const descriptions=cellar.querySelectorAll<HTMLElement>('[data-description]');
  let stage=buttons.findIndex(btn=>btn.getAttribute('aria-pressed')==='true');
  let visible=stage;

  // Only a selected frame enters the DOM. Keep the previous frame while loading.
  near(cellar,()=>mountImage(frames[stage]));
  function selectStage(index:number) {
    if(index===stage) return;
    buttons[stage].setAttribute('aria-pressed','false');
    descriptions[stage].hidden=true;
    stage=index;
    buttons[index].setAttribute('aria-pressed','true');
    descriptions[index].hidden=false;
    buttons.forEach((button,i)=>button.dataset.passed=String(i<=index));
    steps.style.setProperty('--progress',String(index/(buttons.length-1)));
    const image=mountImage(frames[index]);
    const reveal=()=>{
      if(index!==stage || visible===index || !image.naturalWidth) return;
      frames[visible].setAttribute('aria-hidden','true');
      frames[index].setAttribute('aria-hidden','false');
      visible=index;
    };
    void image.decode().then(reveal, reveal);
  }
  wireKeys(buttons,selectStage);
  // Only load the final stage on release. Crossing other stops needs no images.
  const track=(value:number)=>steps.style.setProperty('--progress',String(value/(buttons.length-1)));
  scrubRail(steps,buttons,()=>stage,track,index=>{
    selectStage(index);
    track(index);
  });
  // The whole connecting line is a target, including the gaps between labels.
  steps.addEventListener('click',event=>{
    if(event.target!==steps) return;
    const rail=steps.getBoundingClientRect();
    const inset=buttons[0].getBoundingClientRect().width/2;
    const ratio=(event.clientX-rail.left-inset)/(rail.width-2*inset);
    selectStage(Math.round(Math.max(0,Math.min(1,ratio))*(buttons.length-1)));
  });

  let start=0, distance=1, from=0, last=-1;
  const query=CSS.supports('animation-timeline:view()') ? '(min-width:761px) and ' : '';
  return scrollZone(cellar,matchMedia(query+'(prefers-reduced-motion:no-preference)'),()=>{
    const view=cellar.getBoundingClientRect();
    start=scrollY+view.top-innerHeight;
    distance=Math.min(innerHeight*.79,view.height*.83);
    from=matchMedia('(max-width:760px)').matches ? 50 : 16.5+fruitIndex()*22.3;
    last=-1;
  },()=>{
    const t=smooth((scrollY-start)/distance);
    if(t===last) return;
    last=t;
    tunnel.style.setProperty('--aperture',(8+t*88)+'%');
    tunnel.style.setProperty('--focus',(from+(50-from)*t)+'%');
    tunnel.style.setProperty('--zoom',String(1.115-t*.115));
  },()=>tunnel.removeAttribute('style'));
}

export function initJourney(root: HTMLElement) {
  const deck=root.querySelector<HTMLElement>('[data-deck]')!;
  const buttons=[...deck.querySelectorAll<HTMLButtonElement>('[data-fruit]')];
  const [prev,next]=root.querySelectorAll<HTMLButtonElement>('[data-shift]');
  const count=rollingIndex(root.querySelector<HTMLElement>('[data-count]')!,1);
  const selection=root.querySelector<HTMLElement>('[data-selection]')!;
  const notes=root.querySelectorAll<HTMLElement>('[data-note]');
  const narrow=matchMedia('(max-width:760px)');
  const reduce=matchMedia('(prefers-reduced-motion:reduce)');
  const origins=root.querySelector<HTMLElement>('#origins');
  const updateFruit=origins ? initOrigins(origins) : undefined;
  let current=0;
  let slider: EmblaCarouselType | undefined;
  const reposition=initCellar(root.querySelector<HTMLElement>('#cellar')!,()=>current);

  function showFruit() {
    buttons.forEach((button,i)=>{
      if(!narrow.matches || Math.abs(current-i)<=1) mountImage(button);
    });
  }
  function select(index:number, fromDrag=false) {
    if(index<0 || index>=buttons.length || current===index) return;
    buttons[current].setAttribute('aria-pressed','false');
    notes[current].hidden=true;
    current=index;
    const button=buttons[index];
    button.setAttribute('aria-pressed','true');
    notes[index].hidden=false;
    count.update(index+1);
    selection.style.setProperty('--selected',String(index));
    prev.setAttribute('aria-disabled',String(index===0));
    next.setAttribute('aria-disabled',String(index===buttons.length-1));
    showFruit();
    if(!fromDrag) {
      slider?.scrollTo(index,reduce.matches);
      if(deck.hasAttribute('data-native'))deck.scrollLeft=buttons[0].offsetWidth*index;
    }
    updateFruit?.(button.getAttribute('aria-label')!,button);
    reposition();
  }
  wireKeys(buttons,select);
  const track=(value:number)=>selection.style.setProperty('--selected',String(value));
  scrubRail(deck,buttons,()=>current,value=>{
    select(Math.round(value),true);
    track(value);
  },index=>{
    select(index,true);
    track(index);
  },narrow);
  for(const arrow of [prev,next]){
    arrow.addEventListener('pointerenter',count.enable);
    arrow.addEventListener('focus',count.enable);
  }
  prev.addEventListener('click',()=>select(current-1));
  next.addEventListener('click',()=>select(current+1));

  async function setupDeck() {
    showFruit();
    delete deck.dataset.native;
    deck.onscroll=null;
    if(!narrow.matches) {
      slider?.destroy();
      slider=undefined;
      return;
    }
    const module=await import('embla-carousel').catch(()=>null);
    if(!narrow.matches || slider) return;
    if(!module){
      deck.dataset.native='';
      deck.onscroll=()=>select(Math.round(deck.scrollLeft/buttons[0].offsetWidth),true);
      deck.scrollLeft=buttons[0].offsetWidth*current;
      return;
    }
    slider=module.default(deck,{align:'start',startIndex:current,duration:18,containScroll:'keepSnaps'});
    slider.on('select',api=>select(api.selectedScrollSnap(),true));
    function settle(){
      selection.style.removeProperty('transform');
      selection.style.removeProperty('transition');
    }
    slider.on('scroll',api=>{
      if(reduce.matches)return;
      // The last snap is shorter, especially in landscape. Interpolate between
      // real slide stops so the line never jumps back when the carousel settles.
      const stops=api.scrollSnapList();
      const p=Math.max(0,Math.min(1,api.scrollProgress()));
      let i=0;
      while(i<stops.length-2 && p>stops[i+1])i++;
      const percent=(i+(p-stops[i])/(stops[i+1]-stops[i]||1))*100;
      selection.style.transition='none';
      selection.style.transform='translateX('+percent+'%)';
    });
    slider.on('settle',settle).on('destroy',settle);
  }
  // Start at the first downward scroll or chapter press. Waiting until the
  // image itself is visible can leave a fast-moving thumb ahead of decoding.
  const intent=new AbortController();
  function prime(){
    if(!narrow.matches || !allowWarmup())return;
    intent.abort();
    showFruit();
  }
  if(!location.hash){
    const options={signal:intent.signal,passive:true};
    window.addEventListener('scroll',()=>{
      if(scrollY>24 && scrollY<innerHeight)prime();
    },options);
    document.querySelectorAll('a[href="#orchard"]').forEach(link=>{
      link.addEventListener('pointerdown',prime,options);
      link.addEventListener('focus',prime,options);
    });
  }
  near(deck,()=>{
    intent.abort();
    void setupDeck();
    narrow.addEventListener('change',setupDeck);
  },200);
}

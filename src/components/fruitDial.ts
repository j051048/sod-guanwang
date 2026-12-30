import { enablePostDragTap } from './touch-activation';

type Pull = {
  id:number; lens:HTMLElement; x:number; y:number; width:number; time:number;
  step:number; amount:number; target?:HTMLInputElement;
};

export function connectFruitDial(
  field:HTMLElement,
  radios:HTMLInputElement[],
  prepare:(input:HTMLInputElement)=>HTMLImageElement
) {
  const reduce=matchMedia('(prefers-reduced-motion:reduce)');
  const photos=Array.from(field.querySelectorAll<HTMLElement>('.window'));
  const lenses=Array.from(field.querySelectorAll<HTMLElement>('.lens'));
  const selected=()=>radios.findIndex(item=>item.checked);
  const adjacent=(step:number)=>radios[(selected()+step+radios.length)%radios.length];
  const cut=(step:number,amount:number)=>{
    const edge=(1-amount)*100+'%';
    return step>0 ? 'inset(0 0 0 '+edge+')' : 'inset(0 '+edge+' 0 0)';
  };
  let revision=0,frame=0;
  let pull:Pull|undefined;
  let preview:HTMLElement|undefined;
  let animation:Animation|undefined;
  const ease='cubic-bezier(.2,.78,.3,1)';

  function reset(){
    revision++;
    cancelAnimationFrame(frame);
    frame=0;
    animation?.cancel();
    animation=undefined;
    if(preview){
      preview.removeAttribute('data-peek');
      preview.style.removeProperty('clip-path');
      preview=undefined;
    }
    if(pull){
      pull.lens.removeAttribute('data-pulling');
      if(pull.lens.hasPointerCapture(pull.id))pull.lens.releasePointerCapture(pull.id);
      pull=undefined;
    }
    field.removeAttribute('aria-busy');
  }

  function paint(){
    frame=0;
    if(!pull?.target || reduce.matches)return;
    const plate=photos[radios.indexOf(pull.target)];
    const img=plate.querySelector('img')!;
    if(preview!==plate){
      preview?.removeAttribute('data-peek');
      preview?.style.removeProperty('clip-path');
      preview=undefined;
    }
    if(!img.complete || !img.naturalWidth)return;
    plate.style.clipPath=cut(pull.step,pull.amount);
    plate.setAttribute('data-peek','');
    preview=plate;
  }
  const schedule=()=>{if(!frame)frame=requestAnimationFrame(paint)};

  function rewind(){
    const state=pull, active=preview;
    reset();
    if(!state || !active || reduce.matches)return;
    preview=active;
    active.setAttribute('data-peek','');
    animation=active.animate({clipPath:[cut(state.step,state.amount),cut(state.step,0)]},{duration:160,easing:ease,fill:'both'});
    animation.onfinish=reset;
  }

  async function choose(step:number,focus=false){
    // Only switch the checked radio when its image is available. Another
    // gesture or a native radio selection invalidates this decode immediately.
    const radio=adjacent(step),img=prepare(radio);
    const id=++revision,amount=preview ? pull?.amount ?? 0 : 0;
    const old=photos[selected()];
    if(!img.complete || !img.naturalWidth){
      field.setAttribute('aria-busy','true');
      await img.decode().catch(()=>{});
      if(id!==revision)return;
    }
    if(!img.naturalWidth)return reset();
    radio.click();
    if(focus){
      lenses[selected()].querySelector<HTMLButtonElement>('[data-step="'+step+'"]')?.focus({preventScroll:true});
    }
    if(reduce.matches || amount>=1)return;
    // Continue the same seam from the exact release position. The newly
    // checked image is full-size beneath the retreating old print.
    preview=old;
    old.setAttribute('data-peek','');
    animation=old.animate({clipPath:[cut(-step,1-amount),cut(-step,0)]},{duration:120+(1-amount)*180,easing:ease,fill:'both'});
    animation.onfinish=reset;
  }

  for(const button of field.querySelectorAll<HTMLButtonElement>('[data-step]')){
    enablePostDragTap(button);
    button.addEventListener('click',()=>{
      reset();
      void choose(Number(button.dataset.step),button.matches(':focus-visible'));
    });
  }
  field.addEventListener('change',reset);
  field.addEventListener('pointerdown',event=>{
    reset();
    const node=event.target as HTMLElement;
    const lens=node.closest<HTMLElement>('.lens');
    if(!lens || node.closest('button') || !event.isPrimary || event.button!==0)return;
    pull={id:event.pointerId,lens,x:event.clientX,y:event.clientY,time:event.timeStamp,
      width:photos[selected()].clientWidth,step:0,amount:0};
    lens.setPointerCapture(event.pointerId);
  });
  field.addEventListener('pointermove',event=>{
    if(!pull || event.pointerId!==pull.id)return;
    const dx=event.clientX-pull.x;
    if(!pull.step){
      const dy=event.clientY-pull.y;
      if(Math.max(Math.abs(dx),Math.abs(dy))<7)return;
      if(Math.abs(dy)>=Math.abs(dx))return reset();
      pull.lens.setAttribute('data-pulling','');
    }
    if(Math.abs(dx)>=7 && pull.step!==-Math.sign(dx)){
      pull.step=-Math.sign(dx);
      pull.target=adjacent(pull.step);
      const image=prepare(pull.target);
      if(!image.complete)image.decode().then(()=>{if(pull)schedule()}).catch(()=>{});
    }
    pull.amount=Math.min(1,Math.max(0,-dx*pull.step/pull.width));
    schedule();
  },{passive:true});
  field.addEventListener('pointerup',event=>{
    if(!pull || event.pointerId!==pull.id)return;
    const {x,time,step,lens}=pull;
    const dx=event.clientX-x;
    if(!step || -step*dx < (event.timeStamp-time<190?22:40))return rewind();
    if(frame){cancelAnimationFrame(frame);paint()}
    lens.removeAttribute('data-pulling');
    void choose(step);
  });
  field.addEventListener('pointercancel',e=>{if(pull?.id===e.pointerId)reset()});
  field.addEventListener('lostpointercapture',e=>{if(pull?.id===e.pointerId && e.target===pull.lens && !field.hasAttribute('aria-busy'))reset()});
  window.addEventListener('keydown',e=>{if(e.key==='Escape' && pull)rewind()});
  window.addEventListener('blur',reset);
  reduce.addEventListener('change',reset);
}

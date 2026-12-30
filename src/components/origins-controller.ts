import { near, scrollZone, smooth, wireKeys } from './journey-viewport';

export function initOrigins(panel:HTMLElement) {
  const stage=panel.querySelector<HTMLElement>('[data-panel]')!;
  const disc=panel.querySelector<HTMLElement>('[data-origin-disc]')!;
  const orbit=disc.querySelector('svg')!;
  const reduced=matchMedia('(prefers-reduced-motion:reduce)');
  const media=matchMedia('(min-width:801px) and (min-height:620px) and (prefers-reduced-motion:no-preference)');
  const ring=panel.querySelector<SVGCircleElement>('[data-rim]')!;
  const needle=panel.querySelector<SVGGElement>('[data-needle]')!;
  const lip=panel.querySelector<HTMLElement>('[data-lip]')!;
  const buttons=[...panel.querySelectorAll('button')];
  const legends=panel.querySelectorAll<HTMLElement>('[data-legend]');
  const stories=panel.querySelectorAll<HTMLElement>('[data-story]');
  const names=panel.querySelectorAll<HTMLElement>('[data-name]');
  const layers=[...panel.querySelectorAll<HTMLTemplateElement>('template[data-layer]')];
  const images=layers.map(layer=>layer.content.querySelector('img')!);
  const [crop,jar,bottle]=images;
  const fruitSource=layers[0].content.querySelector<HTMLSourceElement>('[data-fruit-source]')!;
  const load=(i:number)=>{
    const layer=layers[i];
    if(layer.isConnected) layer.replaceWith(layer.content);
  };
  let start=0, distance=1, last=-1, step=0;
  function prepare() {
    if(!panel.hasAttribute('data-near')) panel.dataset.near='';
    load(0);
    if(media.matches) { load(1); load(2); }
  }
  near(panel,prepare);

  function draw(n:number) {
    const p=Math.min(1,Math.max(0,n));
    if(last===p) return;
    const j=smooth((p-.13)/.25), k=smooth((p-.57)/.16), b=smooth((p-.72)/.19);
    if(last<.38 || p<.38) {
      crop.style.transform='scale('+(1+.09*j)+')';
      crop.style.opacity=String(1-smooth((j-.78)*5));
      jar.style.clipPath='circle('+j*51+'% at 50% 50%)';
    }
    if(last<0 || last>.57 || p>.57) {
      jar.style.opacity=String(1-smooth((k-.78)*5));
      lip.style.transform='scale('+(k*(1-.86*b))+')';
      lip.style.opacity=String(1-smooth((b-.32)*2.2));
      bottle.style.opacity=String(smooth((b-.16)*1.65));
      bottle.style.transform='translateY('+((1-b)*6)+'%) scale('+(.38+.62*b)+')';
    }
    last=p;
    ring.style.strokeDashoffset=String(1-p);
    needle.style.transform='rotate('+(p*360)+'deg)';
    const next=p<.275 ? 0 : p<.735 ? 1 : 2;
    if(step===next) return;
    buttons[step].setAttribute('aria-pressed','false');
    stories[step].hidden=legends[step].hidden=true;
    step=next;
    buttons[step].setAttribute('aria-pressed','true');
    stories[step].hidden=legends[step].hidden=false;
  }

  function measure() {
    const header=parseFloat(getComputedStyle(stage).top);
    start=scrollY+panel.getBoundingClientRect().top-header;
    distance=Math.max(1,panel.offsetHeight-stage.offsetHeight);
    prepare();
  }
  scrollZone(panel,media,measure,()=>draw((scrollY-start)/distance),()=>draw(0));
  let request=0;
  function choose(i:number){
    const id=++request;
    if(media.matches) {
      measure();
      window.scrollTo({top:start+distance*i/2,behavior:'smooth'});
      return;
    }
    if(i===step)return;
    load(i);
    // A slow download must never blank the current chapter or win a later tap.
    function reveal(){
      if(request!==id || media.matches || !images[i].naturalWidth)return;
      draw(i/2);
      if(!reduced.matches) images[i].animate({opacity:[.6,1],scale:[.96,1]},
        {duration:280,easing:'cubic-bezier(.2,.74,.25,1)'});
    }
    if(images[i].complete && images[i].naturalWidth)reveal();
    else void images[i].decode().then(reveal,reveal);
  }
  wireKeys(buttons,choose);
  buttons.forEach((button,i)=>{
    button.addEventListener('pointerenter',()=>load(i));
    button.addEventListener('focus',()=>load(i));
  });
  let gesture:{id:number;x:number;y:number;dx:number}|undefined;
  disc.addEventListener('pointerdown',e=>{
    if(!e.isPrimary || e.button!==0 || media.matches)return;
    disc.setPointerCapture(e.pointerId);
    gesture={id:e.pointerId,x:e.clientX,y:e.clientY,dx:0};
  });
  disc.addEventListener('pointermove',e=>{
    if(!gesture || gesture.id!==e.pointerId)return;
    const dx=e.clientX-gesture.x;
    if(!gesture.dx && Math.abs(dx)<8)return;
    if(!gesture.dx && Math.abs(e.clientY-gesture.y)>Math.abs(dx)){gesture=undefined;return}
    const target=step-Math.sign(dx);
    if(Math.abs(dx)>=22 && images[target])load(target);
    gesture.dx=dx;
    if(!reduced.matches){
      disc.dataset.rotating='';
      orbit.style.rotate=Math.max(-36,Math.min(36,dx*(images[target]?.isConnected ? .25 : .07)))+'deg';
    }
  });
  function finish(event:PointerEvent){
    if(!gesture || gesture.id!==event.pointerId)return;
    const {dx}=gesture;
    gesture=undefined;
    delete disc.dataset.rotating;
    orbit.style.removeProperty('rotate');
    const target=step-Math.sign(dx);
    if(event.type==='pointerup' && Math.abs(dx)>36 && images[target])choose(target);
  }
  disc.addEventListener('pointerup',finish);
  disc.addEventListener('pointercancel',finish);
  disc.addEventListener('lostpointercapture',finish);
  return (name:string,fruit:HTMLElement)=>{
    for(const label of names) label.textContent=name;
    // Reuse the exact versioned URLs already fetched by the orchard.
    fruitSource.srcset=fruit.querySelector('source')?.srcset || '/media/'+fruit.dataset.fruit+'.avif';
    crop.src=fruit.querySelector('img')?.getAttribute('src') || '/images/'+fruit.dataset.fruit+'.webp';
    load(0);
  };
}

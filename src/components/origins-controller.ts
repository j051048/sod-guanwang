import { near, scrollZone, smooth } from './journey-viewport';

export function initOrigins(panel:HTMLElement) {
  const stage=panel.querySelector<HTMLElement>('[data-panel]')!;
  const media=matchMedia('(min-width:801px) and (min-height:620px) and (prefers-reduced-motion:no-preference)');
  const ring=panel.querySelector<SVGCircleElement>('[data-rim]')!;
  const lip=panel.querySelector<HTMLElement>('[data-lip]')!;
  const buttons=panel.querySelectorAll('button');
  const legends=panel.querySelectorAll<HTMLElement>('[data-legend]');
  const stories=panel.querySelectorAll<HTMLElement>('[data-story]');
  const names=panel.querySelectorAll<HTMLElement>('[data-name]');
  const layers=[...panel.querySelectorAll<HTMLTemplateElement>('template[data-layer]')];
  const [crop,jar,bottle]=layers.map(layer=>layer.content.querySelector('img')!);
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
  buttons.forEach((button,i)=>{
    button.addEventListener('pointerenter',()=>load(i));
    button.addEventListener('focus',()=>load(i));
    button.addEventListener('click',()=>{
      if(media.matches) {
        measure();
        window.scrollTo({top:start+distance*i/2,behavior:'smooth'});
      } else {
        load(i);
        draw(i/2);
      }
    });
  });
  return (name:string,image:string)=>{
    for(const label of names) label.textContent=name;
    fruitSource.srcset='/media/'+image+'.avif';
    crop.src='/images/'+image+'.webp';
    load(0);
  };
}

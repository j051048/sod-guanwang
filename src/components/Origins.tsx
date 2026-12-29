import { useEffect, useRef, useState } from 'react';
import { scroll } from 'motion';
import s from './Origins.module.css';

const chapters=['山果','陶坛','原液'];
type Props = { fruit:{name:string;image:string} };
const clamp = (x:number) => Math.min(1,Math.max(0,x));
const smooth = (x:number) => { const t=clamp(x); return t*t*(3-2*t); };

export default function Origins({fruit}:Props){
  const root=useRef<HTMLElement>(null);
  const dock=useRef<HTMLDivElement>(null);
  const [step,setStep]=useState(0);
  const manual=useRef((n:number)=>{setStep(n)});

  useEffect(()=>{
    const panel=root.current!, stage=dock.current!;
    const media=matchMedia('(min-width: 801px) and (min-height: 620px) and (prefers-reduced-motion: no-preference)');
    const ring=panel.querySelector<SVGCircleElement>('[data-rim]')!;
    const jar=panel.querySelector<HTMLElement>('[data-vessel]')!;
    const crop=panel.querySelector<HTMLElement>('[data-crop]')!;
    const bottle=panel.querySelector<HTMLElement>('[data-bottle]')!;
    const lip=panel.querySelector<HTMLElement>('[data-lip]')!;
    let last=-1;
    function draw(n:number){
      const p=clamp(n);
      if(last===p) return;
      last=p;
      const j=smooth((p-.13)/.25), k=smooth((p-.57)/.16), b=smooth((p-.72)/.19);
      crop.style.transform='scale('+(1+.09*j)+')';
      crop.style.opacity=String(1-smooth((j-.78)*5));
      jar.style.clipPath='circle('+j*51+'% at 50% 50%)';
      jar.style.opacity=String(1-smooth((k-.78)*5));
      lip.style.transform='scale('+(k*(1-.86*b))+')';
      lip.style.opacity=String(1-smooth((b-.32)*2.2));
      bottle.style.opacity=String(smooth((b-.16)*1.65));
      bottle.style.transform='translateY('+((1-b)*6)+'%) scale('+(.38+.62*b)+')';
      ring.style.strokeDashoffset=String(1-p);
      setStep(p<.275?0:p<.735?1:2);
    }
    let off=()=>{};
    function setup(){
      off();
      if(!media.matches) {
        manual.current=(n)=>draw(n/2);
        draw(0);
        return;
      }
      function bounds(){
        const header=parseFloat(getComputedStyle(stage).top);
        const y=panel.getBoundingClientRect().top;
        return {start:window.scrollY+y-header,distance:Math.max(1,panel.offsetHeight-stage.offsetHeight)};
      }
      manual.current=(n)=>{
        const {start,distance}=bounds();
        window.scrollTo({top:start+distance*n/2,behavior:'smooth'});
      };
      const sync=()=>{
        const {start,distance}=bounds();
        draw((scrollY-start)/distance);
      };
      sync();
      const cancel=scroll(sync);
      window.addEventListener('resize',sync);
      off=()=>{cancel();window.removeEventListener('resize',sync)};
    }
    setup();
    media.addEventListener('change',setup);
    return ()=>{off();media.removeEventListener('change',setup)};
  },[]);

  const lines=[
    ['从'+fruit.name+'开始',fruit.name+'与其他果蔬一起，经过挑选、清洗和预处理，进入初次发酵。'],
    ['陶坛里的时间','果蔬初次发酵后转入陶坛。封坛窖藏，等待风味慢慢形成。'],
    ['圣果酶原液','从坛中到瓶中，原液还要经过过滤、调配与均质，再灌装和检验。']
  ];
  return <section ref={root} className={s.origin} id="origins" aria-label="从山果到原液">
    <div className={s.panel} ref={dock}>
      <div className={'wrap '+s.layout}>
        <div className={s.art}>
          <svg viewBox="0 0 520 520" fill="none" aria-hidden="true" className={s.orbit}>
            <g stroke="currentColor">
              <circle cx="260" cy="260" r="249" strokeOpacity=".42"/>
              <circle cx="260" cy="260" r="249" strokeWidth="2" pathLength="1" strokeDasharray="1" strokeDashoffset="1" transform="rotate(-90 260 260)" data-rim=""/>
              <circle cx="260" cy="260" r="237" pathLength="160" strokeDasharray=".15 .85" strokeWidth="5" opacity=".62"/>
              <circle cx="260" cy="260" r="219" opacity=".6"/>
              {[0,90,180,270].map(n=><path key={n} transform={'rotate('+n+' 260 260)'} fill="currentColor" d="M260 2l5 9-5 9-5-9Z"/>)}
            </g>
          </svg>
          <div className={s.mask} aria-hidden="true">
            <img data-crop="" alt="" src={'/images/'+fruit.image+'.webp'} loading="lazy"/>
            <img data-vessel="" alt="" src="/images/amber-jar.webp" loading="lazy"/>
            <div data-lip="" className={s.lip}><i/></div>
          </div>
          <img data-bottle="" alt="" className={s.bottle} src="/study/bottle.webp?v=sgm" loading="lazy"/>
          <small>{['果实图鉴 · '+fruit.name,'坛口意象 · 创意示意','包装示意，以实物为准'][step]}</small>
        </div>
        <div className={s.text}>
          <div className={s.kicker}>从山果到原液 <span lang="en">FROM FRUIT TO BOTTLE</span></div>
          <div className={s.selectors} role="group" aria-label="选择原液故事章节">
            {chapters.map((name,i)=><button key={name} onClick={()=>manual.current(i)} aria-pressed={step===i}>
              <i>0{i+1}</i>{name}
            </button>)}
          </div>
          <div className={s.copy} key={step}><h2>{lines[step][0]}</h2><p>{lines[step][1]}</p></div>
          <a href="/product" className="text-link">转动瓶身，认识原液</a>
        </div>
      </div>
    </div>
  </section>
}

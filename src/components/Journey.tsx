import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { scroll } from 'motion';
import { motion, useReducedMotion } from 'motion/react';
import useEmblaCarousel from 'embla-carousel-react';
import s from './Journey.module.css';
import Origins from './Origins';

const fruits = [
  { name: '刺梨', image: 'rose', note: '果皮从青绿转为金黄，细刺间透出果香。' },
  { name: '猕猴桃', image: 'vine', note: '宽大的叶片下，猕猴桃沿着藤蔓垂落。' },
  { name: '杨梅', image: 'bayberry', note: '杨梅由红转紫，细密的果肉包裹着一枚果核。' },
  { name: '桑椹', image: 'dew', note: '一粒粒小果聚成一串，成熟时从红色转为紫黑。' }
];
const stages = [
  {
    name:'原料甄选', title:'从果实到鲜蔬', note:'挑选刺梨等果蔬，经过清洗与预处理，为发酵做好准备。',
    photo:'field', alt:'山坡上，人们在枝叶间采摘红色果实'
  },
  {
    name:'初次发酵', title:'果蔬相遇，发酵开始', note:'将处理后的果蔬原料送入发酵环节，开始初次发酵。',
    photo:'storage', alt:'车间里，金黄色封布覆盖着成排的陶坛'
  },
  {
    name:'陶坛窖藏', title:'入坛之后，静待发酵', note:'果蔬经过初次发酵，再转入陶坛，继续发酵与窖藏。',
    photo:'cellar', alt:'两列陶坛之间延伸的窖藏长廊'
  },
  {
    name:'过滤调配', title:'从发酵到调配', note:'发酵完成后，原液依次经过过滤、调配与均质。',
    photo:'workroom', alt:'生产车间里的不锈钢工作台与观察窗'
  },
  {
    name:'灌装质检', title:'走出窖藏，装入瓶中', note:'灌装后的成品接受检验，再按相应要求储存。',
    photo:'workshop', alt:'戴着口罩和工作帽的员工在生产线旁操作'
  }
];
const cellarStage = stages.findIndex(({photo})=>photo==='cellar');

function Arrow({back = false}: {back?:boolean}) {
  return <svg aria-hidden="true" viewBox="0 0 32 20" width="30" height="20" fill="none" stroke="currentColor" strokeWidth="1.4" style={{transform: back ? 'rotate(180deg)' : undefined}}>
    <path d="M1 10H30M22 2l8 8-8 8" /></svg>;
}

function Panorama({file,alt,priority=false}: {file:string;alt:string;priority?:boolean}) {
  return <picture>
    <source media="(max-aspect-ratio: 4/5)" srcSet={'/images/'+file+'-portrait.webp'}/>
    <source media="(max-width: 1400px)" srcSet={'/images/'+file+'-medium.webp'}/>
    <img src={'/images/'+file+'.webp'} alt={alt} loading={priority?'eager':'lazy'} fetchPriority={priority?'high':'auto'}/>
  </picture>
}

function StageBackdrop({stage}:{stage:number}) {
  const [visible,setVisible] = useState(cellarStage);
  const selected = useRef<HTMLDivElement>(null);

  // Keep the last loaded frame on screen while the visitor changes steps.
  useEffect(() => {
    const image = selected.current?.querySelector('img');
    if (!image) return;
    const reveal = () => setVisible(stage);
    if (image.complete && image.naturalWidth) {
      reveal();
      return;
    }
    image.addEventListener('load',reveal);
    return () => image.removeEventListener('load',reveal);
  }, [stage]);

  return <div className={s.tunnel}>
    {stages.map(({photo,alt},i)=><div key={photo} ref={i===stage?selected:null}
      className={s.frame} data-photo={photo} aria-hidden={i!==visible}>
      {i===cellarStage
        ? <Panorama file={photo} alt={alt} />
        : <img src={'/images/'+photo+'.webp'} alt={alt} loading="lazy" fetchPriority="low" />}
    </div>)}
  </div>
}

const clamp = (p:number) => Math.min(1,Math.max(0,p));
const ease = (p:number) => p*p*(3-2*p);

function useJourney(index:number) {
  const root=useRef<HTMLDivElement>(null);
  const reduced=useReducedMotion();
  useEffect(()=>{
    const el=root.current;
    if(!el||reduced) return;
    const cellar=el.querySelector<HTMLElement>('[data-cellar]')!;
    const position=() => {
      const view=cellar.getBoundingClientRect();
      const progress=clamp((innerHeight-view.top)/Math.min(innerHeight*.79,view.height*.83));
      const from=matchMedia('(max-width:760px)').matches ? 50 : (16.5+index*22.3);
      const eased=ease(progress);
      cellar.style.setProperty('--aperture', (8+eased*88)+'%');
      cellar.style.setProperty('--focus', (from+(50-from)*eased)+'%');
      cellar.style.setProperty('--zoom',String(1.115-eased*.115));
    };
    position();
    const cancel=scroll(position);
    window.addEventListener('resize',position);
    return ()=>{cancel(); window.removeEventListener('resize',position);cellar.removeAttribute('style')};
  },[reduced,index]);
  return root;
}
export default function Journey({home=false}:{home?:boolean}) {
  const [index,setIndex] = useState(0);
  const [stage,setStage] = useState(cellarStage);
  const root = useJourney(index);
  const reduced = useReducedMotion();
  const [viewport,carousel] = useEmblaCarousel({
    active:false, align:'start', duration:24, containScroll:'keepSnaps',
    breakpoints:{'(max-width: 760px)':{active:true}}
  });
  useEffect(() => {
    if (!carousel) return;
    function sync() { if (carousel) setIndex(carousel.selectedScrollSnap()); }
    carousel.on('select',sync);
    const query = matchMedia('(max-width: 760px)');
    function change() { if (query.matches) carousel?.scrollTo(index,true); }
    query.addEventListener('change',change);
    return () => {carousel.off('select',sync); query.removeEventListener('change',change)};
  }, [carousel,index]);
  function select(i:number) {
    if (i<0 || i>=fruits.length) return;
    setIndex(i);
    if(matchMedia('(max-width: 760px)').matches) carousel?.scrollTo(i,!!reduced);
  }
  function keys(e:KeyboardEvent<HTMLElement>, isStage=false) {
    const max = (isStage? stages:fruits).length-1;
    const now = isStage?stage:index;
    const next = ({ArrowLeft:now-1,ArrowRight:now+1,Home:0,End:max} as Record<string,number>)[e.key];
    if (next===undefined) return;
    e.preventDefault();
    const i = Math.min(max,Math.max(0,next));
    if (isStage) setStage(i); else select(i);
    e.currentTarget.querySelectorAll('button')[i]?.focus({preventScroll:true});
  }

  return <div className={s.journey} ref={root}>
    <section className={'wrap '+s.orchard} id="orchard" aria-label="果实图鉴">
      <div className={s.atlasHeader} data-atlas="">
        <div>
          <span className={s.label} lang="en">THE ORCHARD</span>
          <h2>{home ? '从一颗刺梨开始':'四种果实，一瓶原液'}</h2>
          <p>刺梨、猕猴桃、杨梅和桑椹，都是圣果酶原液的果实原料。</p>
        </div>
        <div className={s.arrows}>
          <span>{index+1}<b>/</b>{fruits.length}</span>
          <button aria-label="上一种果实" aria-disabled={index===0} onClick={()=>select(index-1)}><Arrow back /></button>
          <button aria-label="下一种果实" aria-disabled={index===fruits.length-1} onClick={()=>select(index+1)}><Arrow /></button>
        </div>
      </div>
      <div ref={viewport} className={s.viewport}>
        <div role="group" aria-label="选择果实" className={s.fruits} onKeyDown={e=>keys(e)}>
          {fruits.map((fruit,i)=><button key={fruit.name} type="button" className={s.fruit} aria-label={fruit.name} onClick={()=>select(i)} aria-pressed={i===index}>
            <span className={s.fruitShot} data-finish={i===0?'':undefined}><img src={'/images/'+(!home && i===0?'orchard':fruit.image)+'.webp'} alt="" loading={i===0?'eager':'lazy'}/></span>
            <span className={s.fruitName}>{fruit.name}<i>0{i+1}</i></span>
          </button>)}
        </div>
      </div>
      <div className={s.orchardBottom}>
        <p aria-live="polite"><span key={index}>{fruits[index].note}</span></p>
        <a href="#cellar" className={s.next}>看看果实如何入坛 <Arrow /></a>
      </div>
    </section>
    <section id="cellar" className={s.cellar} data-cellar="" aria-label="发酵与生产工艺">
      <StageBackdrop stage={stage} />
      <div className={'wrap '+s.cellarBody}>
        <div className={s.caption}>
          <motion.div key={stage} initial={false} animate={reduced?{}:{opacity:[.6,1],y:[8,0]}} transition={{duration:.22}} aria-live="polite">
            <h2>{stages[stage].title}</h2><p>{stages[stage].note}</p>
          </motion.div>
          <a href="/quality" className={s.next}>查看品质档案 <Arrow /></a>
        </div>
        <div role="group" aria-label="选择工艺步骤" className={s.steps} onKeyDown={e=>keys(e,true)} style={{'--progress': (stage*25)+'%'} as CSSProperties}>
          {stages.map(({name},i)=><button key={name} type="button" onClick={()=>setStage(i)} data-passed={i<=stage} aria-pressed={i===stage}><span>{name}</span></button>)}
        </div>
        <noscript><ol>{stages.map(({name,note})=><li key={name}>{name}　{note}</li>)}</ol></noscript>
      </div>
    </section>
    {home && <Origins fruit={fruits[index]}/>}
  </div>
}

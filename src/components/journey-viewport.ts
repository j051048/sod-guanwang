export function wireKeys(buttons: HTMLButtonElement[], choose: (i:number)=>void) {
  buttons.forEach((button,i)=>{
    button.addEventListener('click',()=>choose(i));
    button.addEventListener('keydown',event=>{
      const last=buttons.length-1;
      const next=({ArrowLeft:i-1, ArrowRight:i+1, Home:0, End:last} as Record<string,number>)[event.key];
      if(next===undefined) return;
      event.preventDefault();
      const index=Math.min(last,Math.max(0,next));
      choose(index);
      buttons[index].focus({preventScroll:true});
    });
  });
}

export function smooth(x:number) {
  const t=Math.min(1,Math.max(0,x));
  return t*t*(3-2*t);
}

// Template contents are inert, so the browser's speculative image loader
// cannot compete with the cover even on very tall or fast connections.
export function mountImage(host:HTMLElement) {
  const template=host.querySelector('template');
  if(template) template.replaceWith(template.content);
  return host.querySelector('img')!;
}

export function near(element:HTMLElement, enter:()=>void, margin=360) {
  const observer=new IntersectionObserver(entries=>{
    if(!entries.some(entry=>entry.isIntersecting)) return;
    observer.disconnect();
    enter();
  },{rootMargin:margin+'px 0px'});
  observer.observe(element);
}

// Cache layout on entry or size changes. A scroll frame only reads scrollY
// and writes styles, and neither the listener nor the RAF runs off screen.
export function scrollZone(
  element:HTMLElement, media:MediaQueryList,
  measure:()=>void, draw:()=>void, reset:()=>void,
) {
  let active=false, pending=0;
  function refresh() {
    if(!active) return;
    measure();
    draw();
  }
  function schedule() {
    if(!pending) pending=requestAnimationFrame(()=>{pending=0; draw()});
  }
  const resize=new ResizeObserver(refresh);
  function enable(value:boolean) {
    if(value===active) return;
    active=value;
    if(active) {
      refresh();
      resize.observe(element);
      resize.observe(document.body);
      window.addEventListener('resize',refresh);
      window.addEventListener('scroll',schedule,{passive:true});
    } else {
      resize.disconnect();
      window.removeEventListener('resize',refresh);
      window.removeEventListener('scroll',schedule);
      cancelAnimationFrame(pending);
      pending=0;
    }
  }
  const observer=new IntersectionObserver(entries=>{
    enable(media.matches && entries[entries.length-1].isIntersecting);
  },{rootMargin:'100px 0px'});
  function setup() {
    if(media.matches) observer.observe(element);
    else {
      observer.disconnect();
      enable(false);
      reset();
    }
  }
  media.addEventListener('change',setup);
  setup();
  return refresh;
}

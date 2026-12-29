// Read pixels from the image already decoded in the active scene.
// Cache the cover crop once per layout. Pointer movement never measures layout.
export function coverLens(root:HTMLElement,button:HTMLButtonElement,reduced:MediaQueryList){
  const lens=root.querySelector<HTMLElement>('[data-loupe]')!;
  const canvas=lens.querySelector('canvas')!;
  const ctx=canvas.getContext('2d',{alpha:false});
  if(!ctx)throw new Error('Canvas unavailable');
  let image:HTMLImageElement;
  let magnification=1.85;
  let left=0,top=0,ox=0,oy=0,ratio=1,radius=0;
  let x=0,y=0,frame=0,minX=0,minY=0,maxX=0,maxY=0;
  let pointer:number|undefined;
  let offsetX=0,offsetY=0;
  const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(n,b));
  function draw(){
    frame=0;
    if(lens.hidden)return;
    x=clamp(x,minX,maxX);
    y=clamp(y,minY,maxY);
    // With width descriptors, naturalWidth is density corrected but a source
    // rectangle would use raw bitmap pixels. Scale the destination instead.
    const zoom=magnification*canvas.width/(radius*2);
    ctx!.drawImage(image,canvas.width/2-(x-ox)*zoom,canvas.height/2-(y-oy)*zoom,
      image.naturalWidth*ratio*zoom,image.naturalHeight*ratio*zoom);
    lens.style.transform='translate3d('+(x-radius)+'px,'+(y-radius)+'px,0)';
  }
  function move(nextX:number,nextY:number){
    x=nextX;y=nextY;
    if(!frame)frame=requestAnimationFrame(draw);
  }
  function measure(){
    if(lens.hidden)return;
    const box=root.getBoundingClientRect(), rect=image.getBoundingClientRect();
    left=box.x;top=box.y;
    const px=rect.x-left, py=rect.y-top;
    const [ax,ay]=getComputedStyle(image).objectPosition.split(' ').map(s=>parseFloat(s)/100);
    ratio=Math.max(rect.width/image.naturalWidth,rect.height/image.naturalHeight);
    ox=px+(rect.width-image.naturalWidth*ratio)*ax;
    oy=py+(rect.height-image.naturalHeight*ratio)*ay;
    radius=lens.offsetWidth/2;
    canvas.width=canvas.height=Math.round(2*radius*Math.min(devicePixelRatio,2));
    ctx!.imageSmoothingQuality='high';
    minX=Math.max(radius+5,px+radius);
    minY=Math.max(radius+button.clientHeight+24,py+radius);
    maxX=Math.min(box.width-radius-5,px+rect.width-radius);
    maxY=Math.min(box.height-radius-64,py+rect.height-radius);
    const first=image.closest('picture')===root.querySelector('picture');
    const portrait=image.naturalWidth<image.naturalHeight;
    const width=image.naturalWidth*ratio;
    const height=image.naturalHeight*ratio;
    // Align the initial lens with the printed name in each crop, including
    // narrow screens where the image extends beyond both sides of the hero.
    const labelWidth=width*(portrait ? .213 : .127);
    magnification=first ? clamp(radius*1.75/labelWidth,1.3,1.65) : 1.85;
    if(!x){
      x=first?ox+width*(portrait ? .687 : .726):px+rect.width*.63;
      y=first?oy+height*(portrait ? .703 : .544):py+rect.height*.56;
    }
    draw();
  }
  function close(){
    if(lens.hidden)return;
    lens.hidden=true;
    if(pointer!==undefined && lens.hasPointerCapture(pointer)) lens.releasePointerCapture(pointer);
    pointer=undefined;
    cancelAnimationFrame(frame);
    x=frame=0;
    button.setAttribute('aria-pressed','false');
    button.setAttribute('aria-label','放大画面细节');
    root.removeAttribute('data-magnified');
    window.removeEventListener('scroll',close);
    window.removeEventListener('resize',measure);
  }
  button.addEventListener('keydown',e=>{
    if(lens.hidden)return;
    const delta=e.shiftKey?48:18;
    if(e.key==='ArrowRight')move(x+delta,y);
    else if(e.key==='ArrowLeft')move(x-delta,y);
    else if(e.key==='ArrowDown')move(x,y+delta);
    else if(e.key==='ArrowUp')move(x,y-delta);
    else return;
    e.preventDefault();
  });
  lens.addEventListener('pointerdown',e=>{
    if(e.button!==0 || !e.isPrimary)return;
    lens.setPointerCapture(e.pointerId);
    pointer=e.pointerId;
    offsetX=x-e.clientX;
    offsetY=y-e.clientY;
  });
  lens.addEventListener('lostpointercapture',()=>pointer=undefined);
  root.addEventListener('pointermove',e=>{
    if(lens.hidden)return;
    if(pointer===e.pointerId){
      move(e.clientX+offsetX,e.clientY+offsetY);
    }else if(pointer===undefined && e.pointerType==='mouse' && !e.buttons &&
        !(e.target as Element).closest('.controls,.cover-body')){
      move(e.clientX-left,e.clientY-top);
    }
  },{passive:true});
  function toggle(){
    if(!lens.hidden)return close();
    image=root.querySelector<HTMLImageElement>('.scene[aria-hidden=false] img')!;
    if(!image.naturalWidth)return;
    lens.hidden=false;
    root.setAttribute('data-magnified','');
    button.setAttribute('aria-pressed','true');
    button.setAttribute('aria-label','收起放大镜');
    measure();
    if(!reduced.matches)canvas.animate({scale:[.85,1.01,1],opacity:[0,1,1]},
      {duration:310,easing:'cubic-bezier(.2,.78,.2,1)'});
    window.addEventListener('scroll',close,{passive:true});
    window.addEventListener('resize',measure);
  }
  return {toggle,close};
}

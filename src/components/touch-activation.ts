// Some mobile browsers suppress clicks immediately after a fling. Only
// synthesize an activation for a stationary single touch, never for a drag
// that retreated to the starting point, a long press or a pinch.
export function enablePostDragTap(control:HTMLElement, signal?:AbortSignal){
  let start:Touch|undefined;
  let time=0;
  function still(finger:Touch) {
    return start && finger.identifier===start.identifier &&
      Math.hypot(finger.clientX-start.clientX,finger.clientY-start.clientY)<7;
  }
  control.addEventListener('touchstart',event=>{
    start=event.touches.length===1 ? event.touches[0] : undefined;
    time=event.timeStamp;
  },{signal,passive:true});
  control.addEventListener('touchmove',event=>{
    if(event.touches.length!==1 || !still(event.touches[0]))start=undefined;
  },{signal,passive:true});
  control.addEventListener('touchcancel',()=>start=undefined,{signal,passive:true});
  control.addEventListener('touchend',event=>{
    const tapped=!event.touches.length && event.cancelable && event.timeStamp-time<500 && still(event.changedTouches[0]);
    start=undefined;
    if(!tapped)return;
    event.preventDefault();
    const action=control instanceof HTMLLabelElement ? control.control : control;
    action?.click();
  },{signal,passive:false});
}

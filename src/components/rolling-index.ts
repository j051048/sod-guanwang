// Keep the static digits until the first gesture. A slow module must never delay input.
import type NumberFlow from 'number-flow';
import {dataLimited} from './network';

export function rollingIndex(label: HTMLElement, initial: number, digits=2) {
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let current=initial;
  let flow:NumberFlow|undefined, pending=false;
  function enable(){
    if(flow || pending || reduced.matches || dataLimited() || !label.getClientRects().length) return;
    pending=true;
    import('number-flow').then(({default:Flow,canAnimate})=>{
      if(!canAnimate || !label.isConnected || reduced.matches) return;
      const counter=new Flow();
      counter.format={useGrouping:false,minimumIntegerDigits:digits};
      counter.locales='en';
      counter.transformTiming={duration:430,easing:'cubic-bezier(.18,.8,.2,1)'};
      counter.respectMotionPreference=true;
      counter.update(current);
      label.replaceChildren(counter);
      flow=counter;
    }).catch(()=>{}).finally(()=>pending=false);
  }
  function update(value:number,direction=Math.sign(value-current)) {
    if(value===current)return;
    current=value;
    if(flow){
      flow.trend=direction;
      flow.update(value);
    }else{
      label.textContent=String(value).padStart(digits,'0');
      enable();
    }
  }
  return {enable,update};
}

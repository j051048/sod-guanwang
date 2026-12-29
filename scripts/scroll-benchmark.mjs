// Pre-warm images and scripts first. Sample the same scroll positions on each version.
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';

const ports=process.argv.slice(2).map(Number);
if(!ports.length) ports.push(4321);
const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL || 'chrome'});
const samples=[];
async function measure(port){
  const p=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1});
  const cdp=await p.context().newCDPSession(p);
  await cdp.send('Performance.enable');
  await p.goto('http://127.0.0.1:'+port+'/',{waitUntil:'networkidle'});
  await p.evaluate(async ()=>{
    await document.fonts.ready;
    for(let top=0;top<document.documentElement.scrollHeight;top+=475){
      window.scrollTo({top,behavior:'instant'});
      await new Promise(r=>setTimeout(r,65));
    }
    window.scrollTo({top:0,behavior:'instant'});
  });
  await p.waitForTimeout(1400);
  const metrics=async()=>Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m=>[m.name,m.value]));
  const before=await metrics();
  const frames=await p.evaluate(async()=>{
    const delta=[], max=document.documentElement.scrollHeight-innerHeight;
    let prev;
    for(let i=0;i<=180;i++){
      const now=await new Promise(resolve=>requestAnimationFrame(resolve));
      if(i) delta.push(now-prev);
      prev=now;
      scrollTo({top:max*(1-Math.abs(1-i/90)),behavior:'instant'});
    }
    return delta;
  });
  const after=await metrics();
  await p.close();
  const ms=name=>Math.round((after[name]-before[name])*1000);
  const result={port,scriptMs:ms('ScriptDuration'),layoutMs:ms('LayoutDuration'),mainThreadMs:ms('TaskDuration'),
    framesOver25:frames.filter(v=>v>25).length,
    p95:Math.round(frames.sort((a,b)=>a-b)[170]*10)/10};
  console.log(result);
  samples.push(result);
}
try {
  for(let repeat=0;repeat<3;repeat++){
    for(const port of ports) await measure(port);
    ports.reverse();
  }
  await mkdir('.review',{recursive:true});
  await writeFile('.review/perf-scroll.json',JSON.stringify({version:browser.version(),samples},null,2));
} finally {
  await browser.close();
}

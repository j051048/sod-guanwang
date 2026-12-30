import { chromium } from 'playwright';
import fs from 'node:fs';

const url='http://127.0.0.1:'+Number(process.argv[2] || 4321);
const b=await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL || 'chrome'});
const samples=[];
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
try {
  for(let j=0;j<3;j++) {
    const p=await b.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:2});
    const cd=await p.context().newCDPSession(p);
    await cd.send('Network.enable');
    await cd.send('Network.emulateNetworkConditions',{offline:false,latency:80,downloadThroughput:500000,uploadThroughput:125000,connectionType:'cellular4g'});
    await cd.send('Emulation.setCPUThrottlingRate',{rate:2});
    await p.goto(url,{waitUntil:'networkidle'});
    for(const state of ['first','second']){
      await p.evaluate(()=>{
        performance.clearResourceTimings();
        document.querySelector('[data-guide]').addEventListener('pointerdown',()=>performance.mark('opening'),{once:true});
        window.listReady=new Promise(resolve=>{
          const observer=new MutationObserver(()=>{
            if(!document.querySelector('[role="option"]'))return;
            observer.disconnect();
            requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(Math.round(performance.now()-performance.getEntriesByName('opening').at(-1).startTime))));
          });
          observer.observe(document.body,{childList:true,subtree:true});
        });
        window.queryReady=new Promise(r=>{
          const focus=e=>{if(e.target.hasAttribute('cmdk-input')){
            document.removeEventListener('focusin',focus);
            requestAnimationFrame(()=>requestAnimationFrame(()=>r(Math.round(performance.now()-performance.getEntriesByName('opening').at(-1).startTime))))
          }};
          document.addEventListener('focusin',focus)
        });
      });
      await p.locator('[data-guide]').tap();await p.locator('[cmdk-input]').waitFor({timeout:6000});
      const visual=await p.evaluate(()=>Promise.race([window.queryReady,new Promise((_,reject)=>setTimeout(()=>reject(new Error('Guide input did not receive focus')),6000))]));
      await p.getByRole('option').first().waitFor({timeout:6000});
      const listReady=await p.evaluate(()=>window.listReady);
      await wait(470);
      const res=await p.evaluate(()=>performance.getEntriesByType('resource').filter(e=>e.name.startsWith(location.origin)).map(e=>({path:new URL(e.name).pathname,bytes:e.transferSize})));
      const bytes=res.reduce((t,r)=>t+r.bytes,0);console.log(state,visual,listReady,bytes);
      samples.push({state,visual,listReady,bytes,res});
      await p.getByRole('button',{name:'关闭导览'}).tap();await wait(320);
    }
    await p.close();
  }
} finally {
  fs.mkdirSync('.review',{recursive:true});
  fs.writeFileSync('.review/guide-perf.json',JSON.stringify(samples,null,2));
  await b.close();
}

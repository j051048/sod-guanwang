import {chromium} from 'playwright';
import {writeFile,mkdir} from 'node:fs/promises';

const port=Number(process.argv[2]||4321);
const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL||'chrome'});
const samples=[];
try{
  for(const [path,x,y,dx] of [['/',304,540,-223],['/product',230,520,-123],['/craft',210,498,113]]){
    const p=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true});
    const client=await p.context().newCDPSession(p);
    await client.send('Emulation.setCPUThrottlingRate',{rate:2});
    await p.goto('http://127.0.0.1:'+port+path,{waitUntil:'networkidle'});
    if(path==='/product')await p.locator('[data-angle]').waitFor({state:'visible'});
    const touch=(type,x)=>client.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]});
    for(let i=0;i<4;i++){
      await p.waitForTimeout(440);
      await p.evaluate(()=>{
        const frames=[],tasks=[];
        const po=new PerformanceObserver(list=>{for(const e of list.getEntries())tasks.push(e.duration)});
        po.observe({type:'longtask'});
        let raf;
        function draw(t){frames.push(t);raf=requestAnimationFrame(draw)}
        raf=requestAnimationFrame(draw);
        window.getSample=()=>{
          cancelAnimationFrame(raf);po.disconnect();
          const ms=frames.slice(1).map((t,i)=>t-frames[i]).sort((a,b)=>a-b);
          return {frames:ms.length,p95:+ms[Math.floor(ms.length*.95)].toFixed(1),over25:ms.filter(t=>t>25).length,longTasks:tasks};
        };
      });
      const [from,to]=i%2?[x+dx,x]:[x,x+dx];
      await touch('touchStart',from);
      for(let j=1;j<=26;j++){
        await touch('touchMove',from+(to-from)*j/26);
        await p.waitForTimeout(12);
      }
      await touch('touchEnd',0);
      await p.waitForTimeout(280);
      const sample=await p.evaluate(()=>window.getSample());
      // Discard the first gesture to focus this test on repeated interactions.
      if(i>0)samples.push({path,run:i,...sample});
    }
    await p.close();
  }
  console.table(samples);
}finally{
  await mkdir('.review',{recursive:true});
  await writeFile('.review/mobile-touch.json',JSON.stringify({version:browser.version(),port,samples},null,2));
  await browser.close();
}

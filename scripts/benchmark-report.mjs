import { chromium } from 'playwright';
import { writeFile,mkdir } from 'node:fs/promises';
const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL||'chrome'});
const samples=[];
const ports=process.argv.length>2 ? process.argv.slice(2).map(Number) : [4321];
try{
  for(let run=1;run<=3;run++)for(const port of (run%2?ports:[...ports].reverse())){
    const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true});
    const cdp=await page.context().newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:80,downloadThroughput:500000,uploadThroughput:125000,connectionType:'cellular4g'});
    await cdp.send('Emulation.setCPUThrottlingRate',{rate:2});
    await page.goto('http://127.0.0.1:'+port+'/quality',{waitUntil:'networkidle'});
    const tab=page.getByRole('tab',{name:'检测资料'});
    await page.evaluate(()=>{
      performance.clearResourceTimings();
      document.addEventListener('click',()=>performance.mark('request-report'),{capture:true,once:true});
    });
    await tab.tap();
    const preview=page.locator('main img[alt="检测报告第 1 页"]');
    await preview.waitFor({state:'visible',timeout:30000});
    const readyMs=await preview.evaluate(async image=>{
      await image.decode();
      await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
      return Math.round(performance.now()-performance.getEntriesByName('request-report')[0].startTime);
    });
    await page.waitForTimeout(500);
    const resources=await page.evaluate(()=>performance.getEntriesByType('resource').filter(e=>e.name.startsWith(location.origin)).map(e=>({path:new URL(e.name).pathname,bytes:e.transferSize})));
    const transfer=resources.reduce((sum,r)=>sum+r.bytes,0);
    console.log(port,run,readyMs,transfer);
    samples.push({port,run,readyMs,transfer,resources});
    await page.close();
  }
}finally{
  await mkdir('.review',{recursive:true});
  await writeFile('.review/mobile-report.json',JSON.stringify({browser:browser.version(),samples},null,2));
  await browser.close();
}

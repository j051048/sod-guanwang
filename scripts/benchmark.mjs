// Compare production builds on loopback, with the same Chromium/network settings.
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import { request, Agent } from 'node:http';
import { performance } from 'node:perf_hooks';

const port = Number(process.argv[2] || 4321);
const runs = Number(process.argv[3] || 3);
const origin = 'http://127.0.0.1:' + port;
const label = (process.argv[4] || String(port)).replace(/[^a-z0-9_-]/gi,'');
const only = process.argv.slice(5);
const browser = await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL || 'chrome'});
const visits = [], server = [];
const median = values => [...values].sort((a,b)=>a-b)[Math.floor(values.length/2)];
const kb = n => Math.round(n/1000);

async function visit(context, path, cache, run) {
  const p = await context.newPage();
  const session = await context.newCDPSession(p);
  await session.send('Network.enable');
  await session.send('Network.emulateNetworkConditions', {
    offline:false,latency:80,downloadThroughput:500000,uploadThroughput:125000,connectionType:'cellular4g'
  });
  await session.send('Emulation.setCPUThrottlingRate', {rate:2});
  await p.addInitScript(() => {
    window.vitals = {lcp:0,cls:0,long:0};
    addEventListener('DOMContentLoaded',()=>{
      const hero=document.querySelector('[data-cover] img,[data-bottle-study] img');
      if(hero) hero.decode().then(()=>{
        requestAnimationFrame(()=>requestAnimationFrame(()=>window.vitals.heroReady=Math.round(performance.now())));
      }).catch(()=>{});
      const dock=document.querySelector('[data-bottle-study] .rotation');
      if(!dock)return;
      const observer=new MutationObserver(check);
      function check() {
        if(dock.hidden) return;
        observer.disconnect();
        window.vitals.rotateReady=Math.round(performance.now());
      }
      observer.observe(dock,{attributes:true, attributeFilter:['hidden']});
      check();
    },{once:true});
    for (const type of ['largest-contentful-paint','layout-shift','longtask']) {
      new PerformanceObserver(list => {
        for (const e of list.getEntries()){
          if(type==='largest-contentful-paint') {
            window.vitals.lcp=Math.round(e.startTime);
            window.vitals.lcpElement=e.url || e.element?.tagName;
          }
          if(type==='layout-shift'&&!e.hadRecentInput) window.vitals.cls+=e.value;
          if(type==='longtask') window.vitals.long+=Math.round(e.duration-50);
        }
      }).observe({type, buffered:true});
    }
  });
  const response = await p.goto(origin+path,{waitUntil:'load',timeout:60000});
  if (!response?.ok()) throw new Error('Unexpected HTTP status for '+path);
  await p.waitForLoadState('networkidle');
  await p.waitForTimeout(1250);
  const stats = await p.evaluate(async () => {
    await document.fonts.ready;
    const nav = performance.getEntriesByType('navigation')[0];
    const resources = [nav,...performance.getEntriesByType('resource')].map(e=>({
      path:new URL(e.name).pathname, bytes:e.transferSize, encoded:e.encodedBodySize, end:Math.round(e.responseEnd),
    }));
    const total = re=>resources.reduce((sum,r)=>sum+(re.test(r.path)?r.bytes:0),0);
    return {...window.vitals, fcp:Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime || 0),
      bytes:total(/./),js:total(/\.m?js$/),fonts:total(/\.woff2?$/),images:total(/\.(avif|png|webp|jpg)$/),
      requests:resources.filter(e=>e.bytes>0).length, resources};
  });
  await p.close();
  const sample = {path,cache,run,...stats};
  visits.push(sample);
  console.log(path,cache,run, kb(stats.bytes)+'kB',stats.requests+'req',stats.fcp+' FCP',stats.lcp+' LCP',stats.long+'ms blocking');
}
async function throughput(path){
  const agent=new Agent({keepAlive:true,maxSockets:8});
  const once=()=>new Promise((resolve,reject)=>{
    const req=request(origin+path,{agent,headers:{'Accept-Encoding':'br,gzip'}},res=>{
      if(res.statusCode!==200){reject(new Error('HTTP '+res.statusCode));res.resume();return}
      res.on('end',resolve).on('error',reject).resume();
    });
    req.on('error',reject).end();
  });
  const batch=async count=>{
    const start=performance.now();
    await Promise.all(Array.from({length:8},async()=>{for(let i=0;i<count;i++)await once()}));
    return Math.round(count*8000/(performance.now()-start));
  };
  await batch(8);
  const samples=[];
  for(let i=0;i<3;i++)samples.push(await batch(100));
  agent.destroy();
  server.push({path,reqPerSecond:median(samples),samples});
  console.log('GET',path,median(samples),'req/s at 8 connections');
}
try {
  const routes = only.length ? only : ['/','/product','/craft','/quality','/about','/contact'];
  for(const path of routes) for(let run=1;run<=runs;run++){
    const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true});
    await visit(context,path,'cold',run);
    await visit(context,path,'warm',run);
    await context.close();
  }
  for(const path of ['/','/healthz','/api/inquiries']) await throughput(path);
} finally {
  await mkdir('.review',{recursive:true});
  await writeFile('.review/perf-'+label+'.json',JSON.stringify({version:browser.version(),origin,visits,server},null,2));
  await browser.close();
}

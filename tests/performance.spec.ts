import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test('产品页的小模块并行请求，不提前加载导览、阅读器和第二套贴图',async({page})=>{
  await page.goto('/product',{waitUntil:'networkidle'});
  const {hints,loaded}=await page.evaluate(()=>({
    hints:[...document.querySelectorAll<HTMLLinkElement>('link[rel=modulepreload]')].map(link=>link.href),
    loaded:performance.getEntriesByType('resource').map(entry=>entry.name),
  }));
  expect(hints.length).toBeGreaterThan(0);
  expect(new Set(hints).size).toBe(hints.length);
  for(const href of hints){
    expect(href).not.toMatch(/SiteGuide|pocket-guide|guide-index|bottleScene|readerZoom|\.webp/);
    expect(loaded.filter(name=>name===href)).toHaveLength(1);
  }
  expect(loaded.join(' ')).not.toMatch(/SiteGuide|pocket-guide|guide-index|readerZoom/);
  expect(loaded.filter(name=>name.includes('/foil')).length).toBeLessThanOrEqual(1);
});

test('首页与深层链接按请求协商压缩，内容与构建文件一致，复访返回 304',async({request})=>{
  const expected=await readFile('dist/client/product/index.html');
  for(const [accept,encoding] of [['br, gzip','br'],['br;q=0, gzip','gzip'],['identity',''],['br;q=.1,gzip;q=.9','gzip']]){
    const headers={'accept-encoding':accept};
    const response=await request.get('/product?source=perf',{headers});
    expect(response.status()).toBe(200);
    expect(response.headers()['vary']).toContain('Accept-Encoding');
    expect(response.headers()['cache-control']).toBe('public, max-age=60, must-revalidate');
    expect(response.headers()['content-encoding']||'').toBe(encoding);
    expect((await response.body()).equals(expected)).toBe(true);
    const head=await request.head('/product',{headers});
    expect(head.headers()['content-length']).toBe(response.headers()['content-length']);
    expect((await head.body()).length).toBe(0);
    expect((await request.get('/product',{headers:{...headers,'if-none-match':response.headers().etag}})).status()).toBe(304);
  }
  const redirect=await request.get('/product/?source=perf',{maxRedirects:0});
  expect(redirect.headers().location).toBe('/product?source=perf');
  expect((await request.get('/missing-performance-page')).status()).toBe(404);
});

test('接口禁用缓存，原始报告可分段读取，构建缓存目录不可公开访问',async({request})=>{
  for (const path of ['/healthz','/api/inquiries']){
    const res=await request.get(path);
    expect(res.headers()['cache-control']).toContain('no-store');
  }
  const report=await request.get('/documents/HC20240614396A.pdf',{headers:{range:'bytes=0-15'}});
  expect(report.status()).toBe(206);
  expect((await report.body()).length).toBe(16);
  expect((await request.get('/static-cache/manifest.json')).status()).toBe(404);
});

test.describe('移动端首屏资源预算',()=>{
  test.use({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true});
  test('首页分段排版后仍可直接进入章节，快速往返时保留图片及滚动位置',async({page})=>{
    await page.goto('/#cellar');
    const chapter=page.locator('#cellar');
    await expect(chapter).toBeInViewport({ratio:.86});
    await expect.poll(()=>chapter.locator('[data-photo][aria-hidden=false] img').evaluate(
      (image:HTMLImageElement)=>image.naturalWidth)).toBeGreaterThan(0);
    const start=await page.evaluate(()=>document.documentElement.scrollHeight);
    for(const target of ['.site-foot','#origins','#orchard','[data-cover]']){
      const el=page.locator(target);
      await el.evaluate(node=>node.scrollIntoView({behavior:'instant',block:'start'}));
      await expect(el).toBeInViewport({ratio:.68});
    }
    await expect.poll(()=>page.evaluate(()=>scrollY)).toBe(0);
    const end=await page.evaluate(()=>document.documentElement.scrollHeight);
    expect(Math.abs(end-start)).toBeLessThan(90);
  });
  for (const path of ['/','/product','/craft','/about','/quality','/contact']){
    test(path,async({page})=>{
      await page.goto(path,{waitUntil:'networkidle'});
      await page.evaluate(()=>document.fonts.ready);
      const resources=await page.evaluate(()=>['navigation','resource'].flatMap(type=>
        (performance.getEntriesByType(type) as PerformanceResourceTiming[])
          .map(e=>({path:new URL(e.name).pathname,bytes:e.encodedBodySize}))));
      const paths=resources.map(r=>r.path);
      const images=paths.filter(p=>/\.(avif|webp)$/.test(p));
      const js=resources.filter(r=>r.path.endsWith('.js'));
      // Allow one CJK fallback font on machines without installed Chinese system fonts.
      const bytes=resources.filter(r=>!r.path.endsWith('shengxin-sans.woff2')).reduce((sum,r)=>sum+r.bytes,0);
      expect(bytes).toBeGreaterThan(50000);
      expect(bytes).toBeLessThan(340000);
      expect(paths.join(' ')).not.toMatch(/\.pdf|pdf\.worker|readerZoom|three-webgl|documents\/\w+\.png|\/images\/(conveyor|discussion|workroom|vine|storage|workshop|cellar|golden-rose)/);
      expect(images.filter(path=>path.startsWith('/media/mark.'))).toEqual(['/media/mark.avif']);
      if(path==='/') expect(images).toEqual(expect.arrayContaining(['/media/forest-bottle-portrait.avif']));
      if(path==='/quality') expect(images).toContain('/media/production-sm.avif');
      if(!['/contact','/quality'].includes(path)){
        expect(js.reduce((sum,item)=>sum+item.bytes,0)).toBeLessThan(18000);
      }
      if(js.length){
        const file=await page.request.head(js[0].path);
        expect(file.headers()['cache-control']).toContain('immutable');
      }
    });
  }
});

test.describe('桌面端按显示尺寸选择清晰资源',()=>{
  test('首页预加载与主图匹配 1440 AVIF，品质档案使用 AVIF 预览',async({page})=>{
    await page.goto('/',{waitUntil:'networkidle'});
    const hero=page.locator('[data-cover] img').first();
    await expect.poll(()=>hero.evaluate((image:HTMLImageElement)=>image.currentSrc)).toContain('/media/forest-bottle-1440.avif');
    const preloads=await page.locator('link[rel="preload"][as="image"]').evaluateAll(links=>
      links.map(link=>({srcset:link.getAttribute('imagesrcset')||'',sizes:link.getAttribute('imagesizes')||''})));
    expect(preloads.some(link=>/\/media\/forest-bottle-1440\.avif(?:\?[^ ]+)? 1440w/.test(link.srcset)&&link.sizes==='100vw')).toBe(true);
    const images=await page.evaluate(()=>performance.getEntriesByType('resource')
      .map(entry=>new URL(entry.name).pathname).filter(path=>path.includes('forest-bottle')));
    expect(images).toContain('/media/forest-bottle-1440.avif');
    expect(images).not.toContain('/media/forest-bottle.avif');

    await page.goto('/quality',{waitUntil:'networkidle'});
    await page.locator('astro-island:not([ssr]) [role=tablist]').waitFor();
    const preview=page.locator('[data-certificate="production"] img');
    await expect.poll(()=>preview.evaluate((image:HTMLImageElement)=>image.currentSrc)).toContain('/media/production-sm.avif');
    const previews=await page.evaluate(()=>performance.getEntriesByType('resource').map(entry=>new URL(entry.name).pathname));
    expect(previews).not.toContain('/documents/production.webp');
    expect(previews).not.toContain('/documents/production.png');
  });
});

import { test,expect } from '@playwright/test';

test('只有匹配当前构建指纹的媒体才长期缓存，首屏预加载地址一致',async({request})=>{
  const html=await (await request.get('/')).text();
  for(const file of ['/media/mark.avif','/media/forest-bottle-portrait.avif','/fonts/shengxin-serif.woff2']){
    const urls=html.split(file+'?v=').slice(1).map(s=>file+'?v='+s.slice(0,24));
    expect(urls.length,file).toBeGreaterThan(1);
    expect(new Set(urls).size).toEqual(1);
    const asset=await request.get(urls[0]);
    expect(asset.status()).toBe(200);
    expect(asset.headers()['cache-control']).toContain('max-age=31536000, immutable');
    expect(asset.headers().etag).toBe('W/"'+urls[0].split('?v=')[1]+'"');
    for(const key of [file, file+'?v=stale',urls[0]+'&extra=1']){
      expect((await request.head(key)).headers()['cache-control']).not.toContain('immutable');
    }
  }
});

test('内容页缓存有上限，证件可验证更新，咨询和健康状态不缓存',async({request})=>{
  for (const path of ['/','/craft','/about','/product']){
    const headers=(await request.head(path)).headers();
    expect(headers['cache-control']).toBe('public, max-age=60, must-revalidate');
    expect((await request.get(path,{headers:{'if-none-match':headers.etag}})).status()).toBe(304);
  }
  for(const path of ['/quality?tab=report','/contact','/media/production-sm.avif','/documents/HC20240614396A-sm.webp','/documents/HC20240614396A.webp']){
    const r=await request.get(path);
    expect(r.status(),path).toBe(200);
    expect(r.headers()['cache-control'],path).toBe('no-cache');
    expect((await request.get(path,{headers:{'if-none-match':r.headers().etag}})).status()).toBe(304);
  }
  for (const path of ['/api/inquiries','/healthz']) {
    expect((await request.get(path)).headers()['cache-control']).toContain('no-store');
  }
});

test.describe('触屏首页',()=>{
  test.use({isMobile:true,hasTouch:true,deviceScaleFactor:2,viewport:{width:390,height:844}});
  test('同一手机短时复访首页使用本地缓存，无重复主图',async({page,context})=>{
    await page.goto('/',{waitUntil:'networkidle'});
    const again=await context.newPage();
    await again.goto('/',{waitUntil:'networkidle'});
    const sizes=await again.evaluate(()=>['navigation','resource'].flatMap(type=>
      (performance.getEntriesByType(type) as PerformanceResourceTiming[])
        .filter(e=>type==='navigation'||e.name.includes('forest-bottle-portrait')||e.name.includes('shengxin-serif'))
        .map(e=>e.transferSize)));
    expect(sizes).toEqual([0,0,0]);
  });
  for(const [w,h] of [[320,568],[375,667],[390,844],[430,932],[568,320],[844,390]]){
    test('首页按钮、图注和菜单在可视区内 '+w+' × '+h,async({page})=>{
      await page.setViewportSize({width:w,height:h});
      await page.goto('/');
      await page.evaluate(()=>document.fonts.ready);
      const lines=await page.locator('.description:visible').evaluate(p=>
        Math.round(p.clientHeight/parseFloat(getComputedStyle(p).lineHeight)));
      expect(lines).toBe(2);
      for(const selector of ['.explore:visible','[data-direction="1"]','.down','[data-magnify]','.head-contact']){
        const item=page.locator(selector);
        await expect(item).toBeInViewport({ratio:.98});
        expect((await item.boundingBox())!.height,selector).toBeGreaterThanOrEqual(43.5);
      }
      const positions=await page.evaluate(()=>{
        const rect=(s:string)=>document.querySelector(s)!.getBoundingClientRect();
        return {pager:rect('.pager').right,inspect:rect('[data-magnify]').left,
          cta:rect('.explore').bottom,controls:rect('.controls').top,
          width:document.documentElement.scrollWidth};
      });
      expect(positions.width).toBe(w);
      expect(positions.pager).toBeLessThan(positions.inspect);
      expect(positions.cta).toBeLessThan(positions.controls);
      await page.getByRole('button',{name:'展开导航'}).tap();
      await expect(page.locator('#site-menu nav a').last()).toBeInViewport({ratio:.99});
      await page.getByRole('button',{name:'关闭导航'}).tap();
      await expect(page.locator('#site-menu')).not.toBeVisible();
    });
  }
  test('按住主图按需准备下一幕，快划和反拖不重复请求',async({page})=>{
    const loaded:string[]=[];
    page.on('request',r=>{if(/golden-rose|cellar-portrait/.test(r.url()))loaded.push(new URL(r.url()).pathname)});
    await page.addInitScript(()=>Object.defineProperty(navigator,'connection',{value:{effectiveType:'4g',downlink:8}}));
    await page.goto('/',{waitUntil:'networkidle'});
    expect(loaded).toEqual([]);
    const client=await page.context().newCDPSession(page);
    const move=(type:'touchStart'|'touchMove'|'touchEnd',x=0)=>
      client.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y:512}]});
    await move('touchStart',327);
    await expect.poll(()=>loaded).toEqual(['/media/golden-rose-portrait.avif']);
    await move('touchMove',206);
    await move('touchMove',311);
    await move('touchEnd');
    await expect(page.locator('.explore:visible')).toHaveText('探索圣果酶原液');
    await move('touchStart',327);
    await move('touchMove',130);
    await move('touchEnd');
    await expect(page.locator('.explore:visible')).toHaveText('翻阅四果图鉴');
    expect(loaded).toEqual(['/media/golden-rose-portrait.avif']);
  });
  test('省流量模式下不预取，点击依然正常切换',async({page})=>{
    await page.addInitScript(()=>Object.defineProperty(navigator,'connection',{value:{saveData:true}}));
    await page.goto('/');
    await page.getByRole('button',{name:'展开导航'}).tap();
    await expect(page.locator('link[rel=prefetch]')).toHaveCount(0);
    await page.getByRole('button',{name:'关闭导航'}).tap();
    await page.getByRole('button',{name:'下一个场景'}).tap();
    await expect(page.locator('.explore:visible')).toHaveText('翻阅四果图鉴');
    await expect(page.locator('number-flow')).toHaveCount(0);
  });
});

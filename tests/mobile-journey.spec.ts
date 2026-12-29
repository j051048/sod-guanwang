import { expect, test, type Locator, type Page } from '@playwright/test';

test.use({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});

async function swipe(page:Page,area:Locator,dx:number,dy=0){
  const client=await page.context().newCDPSession(page);
  const rect=(await area.boundingBox())!;
  const x=rect.x+rect.width/2,y=rect.y+rect.height/2;
  const touch=(type:'touchStart'|'touchMove'|'touchEnd',p=0)=>
    client.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:x+dx*p,y:y+dy*p,id:1}]});
  try{
    await touch('touchStart');
    for(let i=1;i<=9;i++)await touch('touchMove',i/9);
    await touch('touchEnd');
  }finally{await client.detach()}
}

test('小屏关于页的三个章节入口同屏可见，时间线按需读取采摘缩图',async({page})=>{
  await page.setViewportSize({width:320,height:568});
  await page.goto('/about');
  const links=page.getByRole('navigation',{name:'关于圣心章节'}).locator('a');
  await expect(links).toHaveCount(3);
  for(const link of await links.all())await expect(link).toBeInViewport({ratio:.99});
  await page.locator('#history').evaluate(el=>el.scrollIntoView({behavior:'instant'}));
  const photo=page.locator('#year-2011 .mobile-archive img');
  await expect.poll(()=>photo.evaluate((img:HTMLImageElement)=>img.currentSrc)).toContain('/media/harvest-sm.avif');
});

test('横屏影集快速划图后，下一次轻触即能翻页或关闭',async({page})=>{
  await page.setViewportSize({width:667,height:375});
  await page.goto('/about#album',{waitUntil:'networkidle'});
  await page.locator('[data-film] button').first().tap();
  const viewer=page.locator('#album-preview');
  await expect(viewer).toBeVisible();
  await viewer.evaluate(el=>el.getAnimations().forEach(a=>a.finish()));
  await swipe(page,viewer.locator('.preview-photo'),-235);
  await expect(viewer.locator('[data-number]')).toHaveText('2 / 5');
  await viewer.locator('[data-forward]').tap();
  await expect(viewer.locator('[data-number]')).toHaveText('3 / 5');
  await viewer.getByRole('button',{name:'关闭大图'}).tap();
  await expect(viewer).toBeHidden();
});

test('手指沿轨道选择最后一道工艺，跨过的步骤不额外取图，竖滑可离开',async({page})=>{
  await page.goto('/#cellar',{waitUntil:'networkidle'});
  const steps=page.locator('[data-steps]');
  await expect(steps).toBeInViewport({ratio:.99});
  await swipe(page,steps,158);
  await expect(steps.locator('button[aria-pressed=true]')).toHaveText('灌装质检');
  await expect(page.locator('[data-photo=workshop]')).toHaveAttribute('aria-hidden','false');
  await expect(page.locator('[data-photo=workroom] img')).toHaveCount(0);
  const y=await page.evaluate(()=>scrollY);
  await swipe(page,steps,0,-105);
  await expect.poll(()=>page.evaluate(()=>scrollY)).toBeGreaterThan(y+30);
});

test('原液圆窗沿用图鉴选中的图片地址，横划切章，竖向浏览不误触',async({page})=>{
  await page.goto('/#orchard',{waitUntil:'networkidle'});
  await page.locator('[data-shift="1"]').tap();
  const src=await page.locator('[data-fruit=vine] source').getAttribute('srcset');
  await expect(page.locator('[data-fruit-source]')).toHaveAttribute('srcset',src!);
  await page.locator('#origins').evaluate(el=>el.scrollIntoView({behavior:'instant'}));
  const disc=page.locator('[data-origin-disc]');
  await swipe(page,disc,-110);
  const stage=page.locator('#origins [aria-pressed=true]');
  await expect(stage).toContainText('陶坛');
  const y=await page.evaluate(()=>scrollY);
  await swipe(page,disc,0,-100);
  await expect.poll(()=>page.evaluate(()=>scrollY)).toBeGreaterThan(y+30);
  await expect(stage).toContainText('陶坛');
});

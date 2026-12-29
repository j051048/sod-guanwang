import { expect,test } from '@playwright/test';

test('横向拖动先露出下一幕，反向回到起点取消，再次拖动完成切换',async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  // NumberFlow is optional on constrained connections. Test the animated path
  // deterministically, independently of Chrome's rolling bandwidth estimate.
  await page.addInitScript(()=>Object.defineProperty(navigator,'connection',{value:{effectiveType:'4g',downlink:8}}));
  await page.goto('/');
  const cover=page.locator('[data-cover]');
  const slides=cover.locator('.scene');
  const active=cover.locator('.scene[aria-hidden=false]');
  const start=()=>page.mouse.move(1110,425);
  await start();
  await page.mouse.down();
  await page.mouse.move(812,448,{steps:5});
  await expect(cover).toHaveAttribute('data-sliding','');
  await expect(slides.nth(1)).toBeVisible();
  await expect(slides.nth(1)).toHaveCSS('clip-path',/^ellipse/);
  await expect(active.locator('img')).toHaveAttribute('src',/forest-bottle/);
  await start();
  await page.mouse.up();
  await expect(slides.nth(1)).toBeHidden();
  await expect(active.locator('img')).toHaveAttribute('src',/forest-bottle/);
  await page.mouse.down();
  await page.mouse.move(700,422,{steps:7});
  await page.mouse.up();
  await expect(active.locator('img')).toHaveAttribute('src',/golden-rose/);
  await expect(cover.locator('.caption')).toHaveText(/刺梨/);
  await expect(cover.locator('number-flow')).toHaveJSProperty('value',2);
  await expect(cover.locator('.scene.front')).toHaveCount(1);
  await expect(cover.locator('.caption > span:visible')).toHaveCount(1);
});

test('网慢时可反向切回，不会在旧图解码后突然换景',async({page})=>{
  let resume!:()=>void;
  const gate=new Promise<void>(resolve=>{resume=resolve});
  await page.route('**/media/golden-rose*.avif*',async route=>{
    await gate;
    await route.continue();
  });
  await page.goto('/');
  const cover=page.locator('[data-cover]');
  try {
    await page.getByRole('button',{name:'下一个场景'}).click();
    await expect(cover).toHaveAttribute('aria-busy','true');
    await page.getByRole('button',{name:'上一个场景'}).click();
    await expect(cover).not.toHaveAttribute('aria-busy','true');
  } finally { resume() }
  await cover.locator('img[src$="golden-rose.webp"]').evaluate(img=>(img as HTMLImageElement).decode());
  await expect(cover.getByRole('link',{name:'探索圣果酶原液'})).toBeVisible();
  await expect(cover.locator('.scene.front')).toHaveCount(1);
});

test('触屏放大镜显示瓶标并可拖动，退出后横滑换景、竖滑滚动互不干扰',async({browser,baseURL})=>{
  const page=await browser.newPage({baseURL,isMobile:true,hasTouch:true,deviceScaleFactor:2,viewport:{width:390,height:844}});
  try {
    await page.goto('/');
    await expect(page.locator('#site-menu nav [aria-current="page"]')).toHaveAttribute('href','/');
    const client=await page.context().newCDPSession(page);
    const move=(type:'touchStart'|'touchMove'|'touchEnd',x=0,y=0)=>
      client.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]});
    const lens=page.locator('[data-loupe]');
    await page.getByRole('button',{name:'放大画面细节'}).tap();
    await expect(lens).toBeVisible();
    // The gold type and purple label must both occupy the crop at 2x density.
    const colors=await lens.locator('canvas').evaluate((canvas:HTMLCanvasElement)=>{
      const pixels=canvas.getContext('2d')!.getImageData(0,0,canvas.width,canvas.height).data;
      let gold=0,plum=0;
      for(let i=0;i<pixels.length;i+=4){
        const [r,g,b]=[pixels[i],pixels[i+1],pixels[i+2]];
        if(r>170 && g>110 && r-b>38)gold++;
        if(b>g+16 && r>g+10)plum++;
      }
      return [gold*4/pixels.length,plum*4/pixels.length];
    });
    expect(colors[0]).toBeGreaterThan(.015);
    expect(colors[1]).toBeGreaterThan(.22);
    const box=(await lens.boundingBox())!;
    const x=box.x+box.width/2,y=box.y+box.height/2;
    await move('touchStart',x,y);
    await move('touchMove',x-77,y-44);
    await move('touchEnd');
    await expect.poll(async()=> (await lens.boundingBox())!.x).toBeLessThan(box.x-50);
    await page.getByRole('button',{name:'收起放大镜'}).tap();
    await expect(lens).toBeHidden();
    await move('touchStart',320,480);
    await move('touchMove',158,487);
    await move('touchEnd');
    await expect(page.getByRole('link',{name:'翻阅四果图鉴'})).toBeVisible();
    await move('touchStart',290,480);
    await move('touchMove',285,445);
    await move('touchMove',284,348);
    await move('touchEnd');
    await expect.poll(()=>page.evaluate(()=>scrollY)).toBeGreaterThan(0);
    await expect(page.locator('.scene[aria-hidden=false] img')).toHaveAttribute('src',/golden-rose/);
  } finally {await page.close()}
});

test('放大镜支持键盘移动和 Esc，动画关闭后可瞬间换景',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/');
  const button=page.locator('[data-magnify]');
  await button.press('Enter');
  const lens=page.locator('[data-loupe]');
  await expect(lens).toBeVisible();
  const x=(await lens.boundingBox())!.x;
  await button.press('ArrowLeft');
  await expect.poll(async()=> (await lens.boundingBox())!.x).toBeLessThan(x);
  await button.press('Escape');
  await expect(lens).toBeHidden();
  await button.press('ArrowLeft');
  await expect(button).toBeFocused();
  await expect(page.getByRole('link',{name:'走进发酵工艺'})).toBeVisible();
  await expect(page.locator('[data-cover] number-flow')).toHaveCount(0);
});

test('企业影集大图可滑动，年份跟随所选档案',async({page})=>{
  await page.goto('/about#album');
  await page.getByRole('button',{name:'放大查看走进台江生产基地'}).click();
  const dialog=page.locator('#album-preview');
  const photo=dialog.locator('img');
  await expect(photo).toBeVisible();
  await dialog.evaluate(el=>Promise.all(el.getAnimations().map(anim=>anim.finished)));
  const box=(await photo.boundingBox())!;
  const x=box.x+box.width*.75,y=box.y+box.height*.46;
  await page.mouse.move(x,y);
  await page.mouse.down();
  await page.mouse.move(x-140,y+7,{steps:5});
  await page.mouse.up();
  await expect(photo).toHaveAttribute('src','/images/discussion.webp');
  await page.keyboard.press('Escape');
  await page.locator('#year-2023 summary').click();
  await expect(page.locator('[data-print-year] number-flow')).toHaveJSProperty('value',2023);
});

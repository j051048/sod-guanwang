import { expect, test } from '@playwright/test';

test('对照窗拖出圆周仍跟手，松开后停止跟随', async ({page})=>{
  await page.goto('/craft');
  const slider=page.getByRole('slider');
  await slider.press('Home');
  const box=(await slider.boundingBox())!;
  const x=(percent:number)=>box.x+box.width*percent/100;
  const y=box.y+box.height/2;
  await page.mouse.move(x(20),y);
  await page.mouse.down();
  await page.mouse.move(x(103),y,{steps:5});
  await expect(slider).toHaveValue('100');
  await page.mouse.move(x(38),y,{steps:4});
  await expect(slider).toHaveValue('38');
  await page.mouse.up();
  await page.mouse.move(x(70),y);
  await expect(slider).toHaveValue('38');
  await expect(slider).toHaveAttribute('aria-valuetext','山地采摘 38%，陶坛窖藏 62%');
});

test('对照窗支持触屏拖动与轻点，纵向滑动只滚动页面', async ({browser,baseURL})=>{
  const page=await browser.newPage({baseURL,isMobile:true,hasTouch:true,reducedMotion:'reduce',viewport:{width:390,height:844}});
  try {
    await page.goto('/craft');
    const slider=page.getByRole('slider');
    const box=(await slider.boundingBox())!;
    const client=await page.context().newCDPSession(page);
    const gesture=(type:'touchStart'|'touchMove'|'touchEnd',percent=0,dy=0)=>
      client.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[
        {x:box.x+box.width*percent/100,y:box.y+box.height/2+dy}
      ]});
    await gesture('touchStart',55);
    await gesture('touchMove',66,2);
    await gesture('touchMove',82,4);
    await gesture('touchEnd');
    await expect(slider).toHaveValue('82');
    await page.touchscreen.tap(box.x+box.width*.27,box.y+box.height/2);
    await expect(slider).toHaveValue('27');
    await gesture('touchStart',64);
    await gesture('touchMove',65,-32);
    await gesture('touchMove',66,-98);
    await gesture('touchEnd');
    await expect.poll(()=>page.evaluate(()=>scrollY)).toBeGreaterThan(0);
    await expect(slider).toHaveValue('27');
  } finally { await page.close(); }
});

test('快速切换后金线对齐果实，点击工艺连线选中最近的步骤',async ({page})=>{
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/craft#orchard');
  const fruits=page.locator('[data-fruit]');
  await fruits.first().press('End');
  await fruits.last().press('ArrowLeft');
  const chosen=(await fruits.nth(2).boundingBox())!;
  const line=page.locator('[data-selection]');
  await expect.poll(async ()=>Math.abs((await line.boundingBox())!.x-chosen.x)).toBeLessThan(1);
  expect(Math.abs((await line.boundingBox())!.width-chosen.width)).toBeLessThan(1);
  const steps=page.locator('[data-steps]');
  await steps.scrollIntoViewIfNeeded();
  const box=(await steps.boundingBox())!;
  await page.mouse.click(box.x+box.width*.33,box.y+18);
  const step=steps.getByRole('button',{name:'初次发酵',pressed:true});
  await expect(step).toBeVisible();
  const target=(await step.boundingBox())!;
  const ring=steps.locator('[data-traveler]');
  await expect.poll(async ()=>Math.abs((await ring.boundingBox())!.x-target.x-target.width/2)).toBeLessThan(1);
});

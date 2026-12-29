import { expect, test, type Page } from '@playwright/test';

test.use({isMobile:true,hasTouch:true,deviceScaleFactor:2,viewport:{width:390,height:844}});

async function touch(page:Page) {
  const session=await page.context().newCDPSession(page);
  return (type:'touchStart'|'touchMove'|'touchEnd',x=0,y=0)=>
    session.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]});
}

test('小屏及横屏可完整看到产品旋转控件和工艺入口',async ({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  for(const [path,target] of [['/product','.rotation'],['/craft','.cover .index']]){
    await page.goto(path);
    await expect(page.locator(target)).toBeVisible({timeout:12000});
    for(const [width,height] of [[320,568],[375,667],[430,932],[568,320],[844,390]]){
      await page.setViewportSize({width,height});
      await expect(page.locator(target)).toBeInViewport({ratio:1});
      expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
    }
  }
});

test('手指可从瓶身外侧刻度起拖，工艺滑块到头后可从外沿拉回',async ({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  const send=await touch(page);
  await page.goto('/product');
  const bottle=page.getByRole('slider');
  await expect(bottle).toBeVisible({timeout:12000});
  const dial=(await page.locator('.dial').boundingBox())!;
  await send('touchStart',dial.x+18,dial.y+dial.height/2);
  await send('touchMove',dial.x+95,dial.y+dial.height/2);
  await send('touchEnd');
  await expect(bottle).not.toHaveAttribute('aria-valuenow','0');
  await page.getByRole('button',{name:'回到瓶身正面'}).tap();
  await expect(bottle).toHaveAttribute('aria-valuenow','0');
  await page.goto('/craft');
  const slider=page.getByRole('slider');
  await slider.press('Home');
  const box=(await slider.boundingBox())!;
  const y=box.y+box.height/2;
  await send('touchStart',box.x-10,y);
  await send('touchMove',box.x+box.width/2-10,y);
  await send('touchEnd');
  await expect(slider).toHaveValue('50');
});

test('果谱横滑按需加载，慢网时保持旧图，后一次点选优先，纵滑不换果',async ({page})=>{
  let resolve!:()=>void;
  const blocked=new Promise<void>(done=>{resolve=done});
  await page.route(/kiwi.*\.avif/,async route=>{await blocked;await route.continue()});
  await page.goto('/product');
  await page.locator('.botanicals').evaluate(el=>el.scrollIntoView({behavior:'instant'}));
  const lens=page.locator('.folio input:checked + label + figure .lens');
  const box=(await lens.boundingBox())!;
  const x=box.x+box.width/2,y=box.y+box.height/2;
  const send=await touch(page);
  try {
    await send('touchStart',x,y);
    await send('touchMove',x-70,y);
    await send('touchEnd');
    await expect(page.locator('.folio fieldset')).toHaveAttribute('aria-busy','true');
    await expect(page.locator('#fruit-rose-branch')).toBeChecked();
    await page.locator('label[for="fruit-bayberry"]').tap();
  } finally {resolve()}
  await page.waitForLoadState('networkidle');
  await expect(page.locator('#fruit-bayberry')).toBeChecked();
  await send('touchStart',x,y);
  await send('touchMove',x+80,y);
  await send('touchEnd');
  await expect(page.locator('#fruit-kiwi')).toBeChecked();
  const top=await page.evaluate(()=>scrollY);
  await send('touchStart',x,y);
  await send('touchMove',x+3,y-55);
  await send('touchMove',x+3,y-100);
  await send('touchEnd');
  await expect.poll(()=>page.evaluate(()=>scrollY)).toBeGreaterThan(top);
  await expect(page.locator('#fruit-kiwi')).toBeChecked();
});

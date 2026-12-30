import { expect, test } from '@playwright/test';

test('正面与山纹直达，角度可逐度微调并跨越零点',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/product');
  const slider=page.getByRole('slider',{name:'旋转圣果酶原液瓶身'});
  const back=page.getByRole('button',{name:'查看瓶身山纹'});
  const front=page.getByRole('button',{name:'回到瓶身正面'});
  const angle=page.locator('[data-bottle-study] [data-angle]');
  await expect(front).toHaveAttribute('aria-pressed','true');
  await back.click();
  await expect(slider).toHaveAttribute('aria-valuenow','180');
  await expect(back).toHaveAttribute('aria-pressed','true');
  await expect(front).toHaveAttribute('aria-pressed','false');
  await expect(angle).toHaveText('180°');
  await slider.press('Shift+ArrowRight');
  await expect(angle).toHaveText('181°');
  await expect(back).toHaveAttribute('aria-pressed','false');
  await front.click();
  await expect(slider).toBeFocused();
  await slider.press('Shift+ArrowLeft');
  await expect(angle).toHaveText('359°');
  await slider.press('Shift+ArrowRight');
  await expect(angle).toHaveText('000°');
  await expect(front).toHaveAttribute('aria-pressed','true');
});

test('手机刻度跟随位移，松手停在指定角度，纵向滑动保留原生滚动',async({browser,baseURL})=>{
  const page=await browser.newPage({baseURL,viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  await page.goto('/product');
  const ruler=page.locator('.rotation .ruler');
  await expect(ruler).toBeVisible({timeout:12000});
  const slider=page.getByRole('slider');
  const client=await page.context().newCDPSession(page);
  const {x,y,width}= (await ruler.boundingBox())!;
  const touch=(type:'touchStart'|'touchMove'|'touchEnd',dx=0,dy=0)=>
    client.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:x+width/2+dx,y:y+22+dy}]});
  await touch('touchStart');
  await touch('touchMove',35);
  await touch('touchMove',83);
  await expect(slider).toHaveAttribute('aria-valuenow','83');
  await touch('touchEnd');
  // Allow the normal bottle inertia window to pass. A precision edit must stay still.
  await page.waitForTimeout(400);
  await expect(slider).toHaveAttribute('aria-valuenow','83');
  await touch('touchStart');
  await touch('touchMove',1,-46);
  await touch('touchMove',1,-95);
  await touch('touchEnd');
  await expect.poll(()=>page.evaluate(()=>scrollY)).toBeGreaterThan(20);
  await expect(slider).toHaveAttribute('aria-valuenow','83');
  await page.close();
});

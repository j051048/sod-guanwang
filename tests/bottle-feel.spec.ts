import { expect, test, type Page } from '@playwright/test';

async function studio(page:Page) {
  await page.goto('/product');
  const slider=page.getByRole('slider',{name:'旋转圣果酶原液瓶身'});
  const dial=page.locator('[data-bottle-study] [data-angle]');
  await expect(dial).toBeVisible({timeout:12000});
  const box=(await slider.boundingBox())!;
  const x=Math.round(box.x+box.width*.45), y=Math.round(box.y+box.height*.6);
  const degrees=Math.round(90/(.157*Math.round(box.height))*180/Math.PI);
  return {slider,dial,x,y,degrees};
}

test('瓶标跟随水平位移，减少动态时释放无惯性，角度与键盘复位一致',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  const {slider,dial,x,y,degrees}=await studio(page);
  await page.mouse.move(x,y);
  await page.mouse.down();
  await page.mouse.move(x+90,y);
  await expect(slider).toHaveAttribute('aria-valuenow',String(degrees));
  await expect(dial).toHaveText(String(degrees).padStart(3,'0')+'°');
  await page.mouse.move(x,y);
  await expect(dial).toHaveText('000°');
  await page.mouse.move(x-90,y);
  await page.mouse.up();
  await expect(slider).toHaveAttribute('aria-valuenow',String(360-degrees));
  await slider.press('End');
  await expect(dial).toHaveText('359°');
  await slider.press('ArrowRight');
  await expect(dial).toHaveText('044°');
  await slider.press('0');
  await expect(dial).toHaveText('000°');
  await expect(slider).toHaveAttribute('aria-valuetext','正面');
});

test('快速甩动延续有限角度，再次按下可中断，停住后释放不漂移',async({page})=>{
  await page.emulateMedia({reducedMotion:'no-preference'});
  const {slider,dial,x,y,degrees}=await studio(page);
  const client=await page.context().newCDPSession(page);
  // Use native events with known sample intervals, independent of the test GPU speed.
  async function flick(hold:number) {
    await slider.press('Home');
    await expect(slider).toHaveAttribute('aria-valuetext','正面');
    await expect(dial).toHaveText('000°');
    const start=Date.now()/1000;
    const send=(type:'mousePressed'|'mouseMoved'|'mouseReleased',dx:number,ms:number)=>
      client.send('Input.dispatchMouseEvent',{type,x:x+dx,y,button:'left',
        buttons:type==='mouseReleased'?0:1,timestamp:start+ms/1000,clickCount:1});
    await send('mousePressed',0,0);
    await send('mouseMoved',30,16);
    await send('mouseMoved',60,32);
    await send('mouseMoved',90,48);
    await expect(slider).toHaveAttribute('aria-valuenow',String(degrees));
    await send('mouseReleased',90,52+hold);
    return send;
  }
  await flick(0);
  const current=async()=>Number(await slider.getAttribute('aria-valuenow'));
  await expect.poll(current).toBeGreaterThan(degrees+15);
  expect(await current()).toBeLessThanOrEqual(degrees+72);
  const interrupt=await flick(0);
  await interrupt('mousePressed',90,65);
  await interrupt('mouseReleased',90,95);
  const stopped=await dial.textContent();
  await page.waitForTimeout(400);
  await expect(dial).toHaveText(stopped!);
  await flick(120);
  await page.waitForTimeout(400);
  expect(await current()).toBe(degrees);
});

test('手机在瓶身上纵向滑动仍能滚动页面，省流模式仅展示静态瓶图',async({browser,baseURL})=>{
  const page=await browser.newPage({baseURL,viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  await page.emulateMedia({reducedMotion:'reduce'});
  const {x,y,dial,slider,degrees}=await studio(page);
  const client=await page.context().newCDPSession(page);
  await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
  for(let i=1;i<=5;i++) await client.send('Input.dispatchTouchEvent',{
    type:'touchMove',touchPoints:[{x:x+i*18,y}],
  });
  await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await expect(slider).toHaveAttribute('aria-valuenow',String(degrees));
  await slider.press('Home');
  await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
  for(let i=1;i<=6;i++) await client.send('Input.dispatchTouchEvent',{
    type:'touchMove',touchPoints:[{x:x+2,y:y-i*18}],
  });
  await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await expect.poll(()=>page.evaluate(()=>scrollY)).toBeGreaterThan(30);
  await expect(dial).toHaveText('000°');
  await page.addInitScript(()=>Object.defineProperty(navigator,'connection',{value:{saveData:true}}));
  await page.goto('/product',{waitUntil:'networkidle'});
  await expect(page.locator('[data-bottle-study] img')).toBeVisible();
  await expect(dial).toBeHidden();
  expect(await page.evaluate(()=>performance.getEntriesByType('resource').some(e=>e.name.includes('/study/foil')))).toBe(false);
  await page.close();
});

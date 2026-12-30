import {expect,test,type Locator} from '@playwright/test';

async function center(item:Locator){
  const box=(await item.boundingBox())!;
  return {x:box.x+box.width/2,y:box.y+box.height/2};
}

test('图鉴金线随拖动连续移动，松开吸附到果实，Esc 可撤回且键盘接续操作',async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/#orchard',{waitUntil:'networkidle'});
  const fruits=page.locator('[data-fruit]');
  const first=await center(fruits.first()), third=await center(fruits.nth(2));
  const x=first.x+(third.x-first.x)*.82;
  const line=page.locator('[data-selection]');
  await page.mouse.move(first.x,first.y);
  await page.mouse.down();
  await page.mouse.move(x,first.y,{steps:6});
  await expect.poll(async()=>Math.abs((await center(line)).x-x)).toBeLessThan(1);
  await expect(fruits.nth(2)).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('[data-note]:visible')).toContainText('杨梅');
  await page.mouse.up();
  await expect.poll(async()=>Math.abs((await center(line)).x-third.x)).toBeLessThan(1);
  await page.mouse.down();
  await page.mouse.move(first.x,first.y,{steps:6});
  await expect(fruits.first()).toHaveAttribute('aria-pressed','true');
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(fruits.nth(2)).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('#origins h2:visible')).toHaveText('从杨梅开始');
  await page.keyboard.press('ArrowRight');
  await expect(fruits.last()).toHaveAttribute('aria-pressed','true');
});

test('桌面工艺滑轨松开才读取选中实景，减少动态时立即定位',async({page})=>{
  await page.setViewportSize({width:1366,height:800});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/craft#cellar',{waitUntil:'networkidle'});
  const steps=page.locator('[data-steps] button');
  const start=await center(steps.nth(2)),end=await center(steps.first());
  await page.mouse.move(start.x,start.y);
  await page.mouse.down();
  await page.mouse.move(end.x,start.y,{steps:8});
  await expect(page.locator('[data-steps]')).toHaveAttribute('data-scrubbing','');
  await expect(page.locator('[data-photo=field] img')).toHaveCount(0);
  await page.mouse.up();
  await expect(steps.first()).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('[data-photo=field]')).toHaveAttribute('aria-hidden','false');
  await expect(page.locator('[data-photo=storage] img')).toHaveCount(0);
});

test('横屏四幅照片不重叠，圆窗可以通过键盘切换及复位',async({page})=>{
  await page.setViewportSize({width:844,height:390});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/#orchard',{waitUntil:'networkidle'});
  const photos=await page.locator('[data-fruit] > span:first-child').evaluateAll(nodes=>
    nodes.map(node=>node.getBoundingClientRect().toJSON()));
  expect(photos).toHaveLength(4);
  for(let i=1;i<photos.length;i++)expect(photos[i].left-photos[i-1].right).toBeGreaterThan(10);
  const chapters=page.getByRole('group',{name:'选择原液故事章节'}).getByRole('button');
  await chapters.first().press('ArrowRight');
  await expect(chapters.nth(1)).toBeFocused();
  await expect(chapters.nth(1)).toHaveAttribute('aria-pressed','true');
  await page.keyboard.press('Home');
  await expect(chapters.first()).toBeFocused();
  await expect(chapters.first()).toHaveAttribute('aria-pressed','true');
});

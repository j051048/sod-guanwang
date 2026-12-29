import { test, expect } from '@playwright/test';

test('宽屏图鉴四幅照片等宽等高，选择果实时不挤压构图', async ({page})=>{
  await page.setViewportSize({width:1972,height:1133});
  await page.goto('/craft');
  const fruit = page.getByRole('group',{name:'选择果实'});
  await fruit.scrollIntoViewIfNeeded();
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  const geometry = () => fruit.locator('button > span:first-child').evaluateAll(els=>els.map(el=>{
    const r=el.getBoundingClientRect();
    return [r.x,r.y+scrollY,r.width,r.height].map(Math.round);
  }));
  const initial = await geometry();
  expect(initial).toHaveLength(4);
  for(const [x,y,w,h] of initial){
    expect(x).toBeGreaterThan(0);
    expect(y).toBe(initial[0][1]);
    expect(w).toBe(initial[0][2]);
    expect(h).toBe(initial[0][3]);
  }
  await fruit.getByRole('button',{name:'桑椹'}).click();
  await expect(fruit.getByRole('button',{name:'桑椹',pressed:true})).toBeVisible();
  expect(await geometry()).toEqual(initial);
});
for(const width of [390,1440]){
  test('企业影集完整显示、翻页、放大和关闭 '+width,async({page})=>{
    await page.setViewportSize({width,height:900});
    await page.goto('/about');
    const film=page.getByRole('group',{name:'企业影集'});
    await film.scrollIntoViewIfNeeded();
    const frames=film.locator('figure');
    const visible=width>760?2:1;
    await expect(frames).toHaveCount(5);
    await expect(frames.first().locator('img')).toHaveAttribute('src','/images/conveyor.webp');
    await frames.first().getByRole('button',{name:'放大查看走进台江生产基地'}).click();
    const dialog=page.getByRole('dialog');
    await expect(dialog.locator('img')).toHaveAttribute('src','/images/conveyor.webp');
    await expect.poll(()=>dialog.locator('img').evaluate(img=>(img as HTMLImageElement).naturalWidth)).toBe(1080);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    for(let i=0;i<visible;i++) await expect(frames.nth(i)).toBeInViewport({ratio:.98});
    await expect(frames.nth(visible)).not.toBeInViewport();
    await page.getByRole('button',{name:'下一张企业照片'}).click();
    await expect(frames.nth(visible)).toBeInViewport({ratio:.98});
    await film.press('End');
    await expect(frames.last()).toBeInViewport({ratio:.98});
    await expect(page.getByRole('button',{name:'下一张企业照片'})).toBeDisabled();
    await frames.last().getByRole('button').click();
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('img')).toHaveAttribute('src','/images/workshop.webp');
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await film.press('Home');
    await expect(frames.first()).toBeInViewport({ratio:.98});
  });
}
test('企业时间线联动档案照片，检测截止和签发日期正确区分',async({page})=>{
  await page.goto('/about');
  const events=page.locator('details[name=company-history]');
  await expect(events).toHaveCount(7);
  await events.filter({hasText:'十佳龙头企业'}).locator('summary').click();
  await expect(page.locator('.archive [data-image=plaque]')).toBeVisible();
  await events.last().locator('summary').click();
  await expect(events.last()).toContainText('7 月 3 日签发');
  await events.last().getByRole('link',{name:'查看样品档案'}).click();
  await expect(page.getByRole('tabpanel',{name:'检测资料'})).toContainText('2024 年 7 月 3 日');
});

import {expect,test} from '@playwright/test';

test('手机仅加载关于封面，选年份后跳转锚点并保留对应档案',async({browser,baseURL})=>{
  const page=await browser.newPage({baseURL,viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});
  try {
    await page.goto('/about',{waitUntil:'networkidle'});
    const assets=await page.evaluate(()=>performance.getEntriesByType('resource').map(r=>new URL(r.name).pathname));
    expect(assets.filter(s=>s.includes('hillside'))).toEqual(['/media/hillside-sm.avif']);
    expect(assets.join(' ')).not.toMatch(/field-sm|inscription|harvest|conveyor/);
    await page.locator('a[href="#story"]').first().tap();
    await expect(page.locator('.field img')).toBeVisible();
    await expect(page.locator('.manuscript img')).toBeVisible();
    const nav=page.getByRole('group',{name:'按年份查阅沿革'});
    const last=nav.getByRole('button',{name:'2024'});
    await last.tap();
    await expect(page).toHaveURL(/#year-2024$/);
    await expect(last).toHaveAttribute('aria-pressed','true');
    await expect(page.locator('#year-2024 summary')).toBeInViewport({ratio:.99});
    await expect(page.locator('#year-2024 a')).toBeVisible();
    await page.reload();
    await expect(page.locator('#year-2024')).toHaveJSProperty('open',true);
    await expect(nav).toBeInViewport({ratio:.97});
    await nav.getByRole('button',{name:'2016'}).tap();
    await expect(page.locator('#year-2016 .event')).toBeVisible();
    await expect(page.locator('#year-2024 .event')).not.toBeVisible();
  } finally { await page.close(); }
});

test('企业影集胶片可拖动选片，拖动大幅照片不误触放大，键盘可快速选年',async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/about#album',{waitUntil:'networkidle'});
  const rail=page.getByRole('slider',{name:'拖动切换企业照片'});
  const frames=page.locator('[data-film] figure');
  const groove=(await rail.boundingBox())!;
  const y=groove.y+groove.height/2;
  await page.mouse.move(groove.x+groove.width*.2,y);
  await page.mouse.down();
  await page.mouse.move(groove.x+groove.width*.8,y,{steps:9});
  await page.mouse.up();
  await expect(frames.last()).toBeInViewport({ratio:.98});
  await expect(rail).toHaveAttribute('aria-valuetext',/04.*05/);
  await rail.press('Home');
  await expect(frames.first()).toBeInViewport({ratio:.98});
  const photo=(await frames.nth(1).locator('button').boundingBox())!;
  await page.mouse.move(photo.x+35,photo.y+40);
  await page.mouse.down();
  await page.mouse.move(photo.x-photo.width*.85,photo.y+40,{steps:8});
  await page.mouse.up();
  await expect(page.locator('#album-preview')).toBeHidden();
  await expect(frames.nth(2)).toBeInViewport({ratio:.98});
  const year=page.getByRole('group',{name:'按年份查阅沿革'}).getByRole('button');
  await year.first().press('End');
  await expect(year.last()).toBeFocused();
  await year.last().press('ArrowLeft');
  await expect(year.nth(5)).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('.archive [data-image=production]')).toBeVisible();
});

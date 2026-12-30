import { expect, test } from '@playwright/test';

test('拖动首页三幕缩略图，释放才加载目标，Escape 可撤销',async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/');
  const rail=page.locator('.stills');
  const {x,y,width,height}=(await rail.boundingBox())!;
  const point=(i:number)=>page.mouse.move(x+width*(i+.5)/3,y+height/2,{steps:6});
  await point(0);
  await page.mouse.down();
  await point(1.6);
  await expect(rail).toHaveAttribute('data-scrub','');
  await expect(page.locator('[data-scene="0"]')).toHaveAttribute('aria-pressed','true');
  await page.mouse.up();
  await expect(page.locator('[data-scene="2"]')).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('.scene:nth-child(2) template')).toHaveCount(1);
  await page.mouse.down();
  await point(0);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(page.locator('[data-scene="2"]')).toHaveAttribute('aria-pressed','true');
});

test('画册和两档瓶标使用构建指纹，手机按投影尺寸只加载一份贴图',async({browser,baseURL})=>{
  const page=await browser.newPage({baseURL,viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true});
  try {
    await page.goto('/');
    const frames=await page.locator('.stills i').first().evaluate(e=>getComputedStyle(e).backgroundImage);
    expect(frames).toMatch(/scenes\.webp\?v=[a-f0-9]{24}/);
    await page.goto('/product');
    await expect(page.locator('[data-angle]')).toBeVisible();
    const res=await page.evaluate(()=>performance.getEntriesByType('resource').map(e=>e.name).filter(s=>s.includes('/foil')));
    expect(res).toHaveLength(1);
    expect(res[0]).toMatch(/foil-sm\.webp\?v=[a-f0-9]{24}/);
    const head=await page.request.head(res[0]);
    expect(head.headers()['cache-control']).toContain('immutable');
  } finally { await page.close(); }
});

test('站内导览按需加载，方向键可选章节，关闭后回到触发按钮',async({page})=>{
  const index:string[]=[];
  page.on('request',request=>{if(/SiteGuide.*\.js/.test(request.url())) index.push(request.url())});
  await page.goto('/',{waitUntil:'networkidle'});
  expect(index).toEqual([]);
  const trigger=page.locator('[data-guide]');
  const panel=page.getByRole('dialog',{name:'站内导览'});
  await page.keyboard.press('/');
  const field=panel.getByRole('combobox');
  await expect(field).toBeFocused();
  await expect(panel).toBeInViewport({ratio:.99});
  await expect(panel).toHaveCSS('position','fixed');
  await field.press('ArrowDown');
  await expect(panel.getByRole('option',{selected:true})).toContainText('四果图鉴');
  await field.press('Escape');
  await expect(trigger).toBeFocused();
  await page.keyboard.press('Control+k');
  await expect(field).toBeFocused();
  await field.fill('不存在的章节');
  await expect(panel).toContainText('没有找到');
  await panel.getByRole('button',{name:'清空'}).click();
  await expect(field).toBeFocused();
  await expect(field).toHaveValue('');
  await expect(panel.getByRole('option')).toHaveCount(21);
  await field.fill('检测 HC20240614396A');
  await expect(panel.getByRole('option')).toHaveCount(1);
  await field.press('Enter');
  await expect(page).toHaveURL(/\/quality\?tab=report$/);
  await expect(page.getByRole('button',{name:'放大查看圣果酶原液检测报告'})).toBeVisible();
  expect(index.length).toBe(1);
});

test('首次加载被阻断时仍可用常规导航，隐私弹窗和表单输入不被抢焦点',async({page})=>{
  await page.route('**/*SiteGuide*.js',route=>route.abort());
  await page.goto('/contact');
  const field=page.locator('textarea');
  await field.fill('2026');
  await field.press('/');
  await expect(field).toHaveValue('2026/');
  await expect(page.locator('#site-menu')).toBeHidden();
  await page.getByRole('button',{name:'隐私说明'}).click();
  await page.keyboard.press('Control+k');
  await expect(page.getByRole('dialog')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await page.locator('[data-guide]').click();
  await expect(page.locator('#site-menu')).toBeVisible();
  await page.locator('#site-menu').getByRole('link',{name:'品质档案'}).click();
  await expect(page).toHaveURL(/\/quality$/);
});

test.describe('手机画册与导览',()=>{
  test.use({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  test('切换夜间阅读，全站沿用，未主动使用导览时不加载其脚本',async({page})=>{
    await page.goto('/');
    const night=page.locator('[data-night]');
    await night.tap();
    for(const path of ['/product','/craft','/about','/quality','/contact','/']){
      await page.goto(path);
      await expect(night).toHaveAttribute('aria-pressed','true');
      await expect(page.locator('html')).toHaveCSS('background-color','rgb(25, 21, 33)');
      const sizes=await page.evaluate(()=>({
        width:document.documentElement.scrollWidth,guide:performance.getEntriesByType('resource').some(r=>r.name.includes('SiteGuide'))
      }));
      expect(sizes).toEqual({width:390,guide:false});
    }
    await night.tap();
    await page.reload();
    await expect(night).toHaveAttribute('aria-pressed','false');
    await expect(page.locator('html')).toHaveCSS('background-color','rgb(248, 245, 239)');
  });
  test('缩略图直达三幕，手机导览不下载左幅插图，点选咨询保留意向',async({page})=>{
    await page.goto('/');
    const thumbs=page.locator('[data-scene]');
    for(const [i,label] of [[2,'走进发酵工艺'],[1,'翻阅四果图鉴'],[0,'探索圣果酶原液']] as const){
      await thumbs.nth(i).tap();
      await expect(thumbs.nth(i)).toHaveAttribute('aria-pressed','true');
      await expect(page.locator('.explore:visible')).toHaveText(label);
    }
    await page.locator('[data-guide]').tap();
    const dialog=page.getByRole('dialog');
    await expect(dialog).toBeInViewport({ratio:.99});
    await expect(dialog.getByRole('option')).toHaveCount(21);
    await expect(dialog.locator('img')).toHaveCount(0);
    await dialog.getByRole('combobox').fill('礼品');
    await dialog.getByRole('option').tap();
    await expect(page).toHaveURL(/\/contact\?intent=gift$/);
    await expect(page.locator('#intent')).toHaveValue('gift');
  });
});

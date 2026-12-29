import { expect, test } from '@playwright/test';

test('首页切景可循环，方向键切换后焦点跟随对应入口', async ({page}) => {
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/');
  const cover = page.locator('[data-cover]');
  await cover.getByRole('button',{name:'下一个场景'}).click();
  const harvest=cover.getByRole('link',{name:'翻阅四果图鉴'});
  await expect(harvest).toHaveAttribute('href','#orchard');
  await harvest.press('ArrowRight');
  const cellar=cover.getByRole('link',{name:'走进发酵工艺'});
  await expect(cellar).toBeFocused();
  await expect(cellar).toHaveAttribute('href','#cellar');
  await cellar.press('ArrowRight');
  const product=cover.getByRole('link',{name:'探索圣果酶原液'});
  await expect(product).toBeFocused();
  await expect(product).toHaveAttribute('href','/product');
  await cover.getByRole('button',{name:'上一个场景'}).click();
  await expect(cellar).toBeVisible();
  await expect(cover.locator('picture[aria-hidden=false]')).toHaveCount(1);
});

test('四果图鉴的选择带入圆窗，滚动可逆，章节按钮可直接定位', async ({page})=>{
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/');
  await page.getByRole('button',{name:'杨梅',exact:true}).click();
  const origin=page.locator('#origins');
  const fruit=origin.getByRole('heading',{name:'从杨梅开始'});
  await expect(fruit).toBeVisible();
  await expect(origin.locator('[data-crop]')).toHaveAttribute('src','/images/bayberry.webp');
  await origin.evaluate(el=>el.scrollIntoView({block:'start',behavior:'instant'}));
  await origin.getByRole('button',{name:/陶坛/}).click();
  await expect(origin.getByRole('heading',{name:'陶坛里的时间'})).toBeInViewport();
  await origin.getByRole('button',{name:/原液/}).click();
  await expect(origin.locator('[data-bottle]')).toHaveCSS('opacity','1');
  await origin.getByRole('button',{name:/山果/}).click();
  await expect(fruit).toBeInViewport();
  await expect(origin.locator('[data-crop]')).toHaveCSS('opacity','1');
});

test('手机减少动态效果时可原地切换原液故事',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/#origins');
  const origin=page.locator('#origins');
  await origin.getByRole('button',{name:/原液/}).click();
  await expect(origin.locator('[data-bottle]')).toHaveCSS('opacity','1');
  await origin.getByRole('button',{name:/陶坛/}).click();
  await expect(origin.locator('[data-bottle]')).toHaveCSS('opacity','0');
  await expect(origin.getByRole('heading',{name:'陶坛里的时间'})).toBeInViewport();
});

test('产品页真实渲染瓶身，可键盘旋转、拖动和复位',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/product');
  const slider=page.getByRole('slider',{name:'旋转圣果酶原液瓶身'});
  await expect(slider).toBeVisible({timeout:12000});
  const forward=page.getByRole('button',{name:'向右旋转瓶身'});
  await expect(forward).toBeVisible({timeout:12000});
  await slider.press('ArrowRight');
  await expect(slider).toHaveAttribute('aria-valuenow','45');
  await forward.click();
  await expect(slider).toHaveAttribute('aria-valuenow','90');
  await page.getByRole('button',{name:'回到瓶身正面'}).click();
  await expect(slider).toHaveAttribute('aria-valuenow','0');
  await expect(slider).toBeFocused();
  const box=(await slider.boundingBox())!;
  await page.mouse.move(box.x+box.width*.5,box.y+box.height*.55);
  await page.mouse.down();
  await page.mouse.move(box.x+box.width*.78,box.y+box.height*.55,{steps:5});
  await page.mouse.up();
  await expect(slider).not.toHaveAttribute('aria-valuenow','0');
  await slider.press('Home');
  await expect(slider).toHaveAttribute('aria-valuenow','0');
});

test('无 WebGL 时直接展示瓶图，果谱仍支持鼠标和键盘',async({page})=>{
  await page.addInitScript(()=>Object.defineProperty(HTMLCanvasElement.prototype,'getContext',{value:()=>null}));
  const loaded:string[]=[];
  page.on('request',r=>loaded.push(r.url()));
  await page.goto('/product');
  const study=page.locator('[data-bottle-study]');
  await expect(study.locator('img')).toBeVisible();
  await expect(study.locator('canvas')).toBeHidden();
  await expect(study.getByRole('button')).toHaveCount(0);
  await page.locator('label[for="fruit-bayberry"]').click();
  await expect(page.locator('#fruit-bayberry + label + figure')).toBeVisible();
  await page.locator('#fruit-bayberry').press('ArrowRight');
  await expect(page.locator('#fruit-mulberry + label + figure')).toBeVisible();
  expect(loaded.filter(url=>/\/(bottleScene|three-core|three-webgl)\./.test(url))).toEqual([]);
});

test('原料与工艺的对照窗能用键盘查看两幅完整实景',async({page})=>{
  await page.goto('/craft');
  const slider=page.getByRole('slider',{name:'拖动对照山地采摘和陶坛窖藏'});
  await slider.press('End');
  await expect(slider).toHaveAttribute('aria-valuetext','山地采摘 100%，陶坛窖藏 0%');
  await slider.press('Home');
  await expect(slider).toHaveAttribute('aria-valuetext','山地采摘 0%，陶坛窖藏 100%');
});

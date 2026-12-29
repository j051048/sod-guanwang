import { test, expect } from '@playwright/test';
import { readFile, unlink } from 'node:fs/promises';
import { join } from 'node:path';

const routes = ['/', '/product', '/craft', '/quality', '/about', '/contact'];

test('独立服务健康检查、站点索引与错误页', async ({ request }) => {
  expect(await (await request.get('/healthz')).text()).toBe('OK');
  const robots = await (await request.get('/robots.txt')).text();
  const map = await (await request.get('/sitemap.xml')).text();
  if (robots.includes('Sitemap:')) {
    const origin = new URL(robots.split('Sitemap:')[1].trim()).origin;
    for (const route of routes) expect(map).toContain('<loc>' + origin + route + '</loc>');
  } else {
    expect(robots).toContain('Disallow: /');
    expect(map).not.toContain('<loc>');
  }
  const missing = await request.get('/page-does-not-exist');
  expect(missing.status()).toBe(404);
  expect(await missing.text()).toContain('首页');
});

for (const width of [360, 820, 1440]) {
  test('六个页面无水平溢出或脚本异常，窗口宽度 ' + width, async ({ page }) => {
    await page.setViewportSize({width, height: 840});
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('response', r => { if (r.status() >= 400) errors.push(String(r.status()) + ' ' + r.url()); });
    for (const route of routes) {
      const response = await page.goto(route);
      expect(response?.status(), route).toBe(200);
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
      await page.evaluate(async () => {
        document.querySelectorAll('img').forEach(img => { img.loading = 'eager'; });
        await Promise.all([document.fonts.ready, ...Array.from(document.images, img => img.decode())]);
      });
      expect(await page.evaluate(() => document.documentElement.scrollWidth), route).toBeLessThanOrEqual(width);
    }
    expect(errors).toEqual([]);
  });
}

test('首页取景窗落位，果实图鉴、键盘和工艺步骤联动', async ({ page }) => {
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/');
  await expect(page.locator('[data-aperture]')).toBeVisible();
  await page.getByRole('link', {name:'从刺梨开始'}).click();
  await expect(page.locator('[data-aperture]')).toBeHidden();
  await expect(page.locator('[data-finish]')).toBeVisible();
  await page.getByRole('button',{name:'下一种果实'}).click();
  await expect(page.getByRole('button',{name:'猕猴桃',pressed:true})).toBeVisible();
  await page.getByRole('button',{name:'猕猴桃'}).press('ArrowRight');
  await expect(page.getByRole('button',{name:'杨梅',pressed:true})).toBeFocused();
  await page.getByRole('link',{name:'看看果实如何入坛'}).click();
  await page.getByRole('button',{name:'灌装质检'}).click();
  await expect(page.getByRole('heading',{name:'走出窖藏，装入瓶中'})).toBeVisible();
});

test('手机导航、减少动态效果和轮播定位', async ({ page }) => {
  await page.setViewportSize({ width:390,height:844 });
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/');
  const menu = page.getByRole('dialog',{name:'网站导航'});
  await page.getByRole('button',{name:'展开导航'}).click();
  await expect(menu).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await page.getByRole('link',{name:'从刺梨开始'}).click();
  await expect(page.locator('[data-finish]')).toBeInViewport();
  for (const name of ['猕猴桃','杨梅','桑椹']) {
    await page.getByRole('button',{name:'下一种果实'}).click();
    await expect(page.getByRole('button',{name,pressed:true})).toBeInViewport({ratio:0.9});
  }
  await expect(page.getByRole('button',{name:'下一种果实'})).toBeDisabled();
  await page.getByRole('button',{name:'展开导航'}).click();
  await menu.locator('a[href="/craft"]').click();
  await expect(page.getByRole('heading',{name:'原料与工艺',exact:true})).toBeVisible();
});

test('窄屏图鉴可以横向拖动，纵向滚动仍由浏览器处理', async ({page}) => {
  await page.setViewportSize({width:390, height:844});
  await page.goto('/#orchard');
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  const deck = page.getByRole('group',{name:'选择果实'});
  await expect(deck).toHaveCSS('touch-action','pan-y pinch-zoom');
  await deck.scrollIntoViewIfNeeded();
  const image = page.locator('[data-finish]');
  const rect = (await image.boundingBox())!;
  await page.mouse.move(rect.x+rect.width*.85,rect.y+100);
  await page.mouse.down();
  await page.mouse.move(rect.x+rect.width*.15,rect.y+100,{steps:18});
  await page.mouse.up();
  await expect(page.getByRole('button',{name:'猕猴桃',pressed:true})).toBeInViewport({ratio:.9});
});

test('关闭 JavaScript 时仍能浏览产品、常见问题和企业时间线',async ({browser, baseURL}) => {
  const page = await browser.newPage({baseURL, javaScriptEnabled:false,viewport:{width:390,height:844}});
  await page.goto('/product');
  await page.locator('label[for=fruit-kiwi]').click();
  await expect(page.locator('#fruit-kiwi')).toBeChecked();
  await page.locator('summary').filter({hasText:'果蔬是怎样酿成原液的'}).click();
  await expect(page.locator('details[open] summary').filter({hasText:'果蔬是怎样酿成原液的'})).toBeVisible();
  await page.locator('.native-nav a[href="/about"]').click();
  await page.locator('summary').filter({hasText:'2024'}).last().click();
  await expect(page.locator('details[open] summary')).toContainText('2024');
  await page.close();
});

test('全站展示指定圣果酶商标，停止提供原有标识和已撤下的合影', async ({page,request})=>{
  for (const route of routes) {
    await page.goto(route);
    const marks=page.locator('.brand img');
    await expect(marks).toHaveCount(3);
    for (const mark of await marks.all()) {
      await expect(mark).toHaveAttribute('src','/images/shengguomei.webp');
      await expect(mark).toHaveAttribute('alt','圣果酶');
    }
    const org=JSON.parse((await page.locator('script[type="application/ld+json"]').first().textContent())!);
    expect(org.brand.name).toBe('圣果酶');
    expect(org.name).toBe('贵州圣心生物技术有限公司');
  }
  for (const file of ['exchange','logo','logo-inverse']) {
    expect((await request.get('/images/'+file+'.webp')).status()).toBe(404);
  }
});

test('页脚、企业信息和商务与售后拨号使用一致的联系电话', async ({page}) => {
  const business = process.env.PUBLIC_BUSINESS_PHONE?.replace(/[\s()-]/g,'') || '15508556731';
  const support = process.env.PUBLIC_SUPPORT_PHONE?.replace(/[\s()-]/g,'') || business;
  await page.setViewportSize({width:360,height:800});
  await page.goto('/contact?intent=support');
  const organization = JSON.parse((await page.locator('script[type="application/ld+json"]').first().textContent())!);
  expect(organization.telephone).toBe(business);
  await expect(page.locator('footer a[href="tel:'+business+'"]')).toHaveText('咨询 '+business);
  await expect(page.locator('address a[href^="tel:"]')).toHaveCount(support === business ? 1 : 2);
  const dial = page.locator('form a[href^="tel:"]');
  await expect(dial).toHaveText('售后服务 '+support);
  await expect(dial).toHaveAttribute('href','tel:'+support);
  await page.locator('#intent').selectOption('channel');
  await expect(dial).toHaveText('商务咨询 '+business);
  await expect(dial).toHaveAttribute('href','tel:'+business);
});

test('从品质档案发起本地咨询，确认隐私说明、回执和重复提交保护', async ({ page,request,baseURL }) => {
  const mode = await (await request.get('/api/inquiries')).json();
  expect(mode).toEqual({enabled:true, mode:'local'});
  await page.goto('/quality');
  await page.getByRole('tab',{name:'检测资料'}).click();
  await page.getByRole('button',{name:'查看详情'}).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await page.getByRole('link',{name:'咨询检测资料'}).click();
  await expect(page.locator('#intent')).toHaveValue('report');
  await expect(page.getByText(/HC20240614396A/)).toBeVisible();
  await page.getByRole('button',{name:'隐私说明'}).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await page.locator('input[name=contact]').fill('demo@example.test');
  await page.locator('#message').fill('自动验收，请勿发送');
  await page.getByRole('checkbox').check();
  await expect(page.locator('input[name=contact]')).toHaveValue('demo@example.test');
  const submitted = page.waitForRequest(r => r.method()==='POST' && r.url().endsWith('/api/inquiries'),{timeout:5000});
  await page.getByRole('button',{name:'提交咨询'}).click();
  const data = (await submitted).postDataJSON();
  expect(data.requestId).toMatch(/^[a-f0-9-]{36}$/);
  const file = join('.data','inquiries',data.requestId + '.json');
  await expect(page.getByRole('heading',{name:'演示咨询已保存在本地'})).toBeVisible();
  const record = JSON.parse(await readFile(file,'utf8'));
  expect(record).toMatchObject({contact:'demo@example.test', requestId:data.requestId, intent:'report'});
  try {
    expect(record.message).toContain('HC20240614396A');
    expect(record.reference).toMatch(/^SX-[A-F0-9]{16}$/);
    await expect(page.getByText(record.reference)).toBeVisible();
    const retry = await request.post('/api/inquiries',{data,headers:{Origin:baseURL!}});
    expect(await retry.json()).toEqual({ok:true,reference:record.reference});
  } finally {
    await unlink(file);
  }
});

test('提交失败后保留用户输入和请求编号，允许重试', async ({page}) => {
  const ids: string[] = [];
  await page.route('**/api/inquiries', async route => {
    if (route.request().method()==='GET') return route.fulfill({json:{enabled:true,mode:'local'}});
    ids.push(route.request().postDataJSON().requestId);
    if (ids.length===1) return route.fulfill({status:503,json:{ok:false,error:'模拟收件故障'}});
    return route.fulfill({json:{ok:true,reference:'SX-0123456789ABCDEF'}});
  });
  await page.goto('/contact?intent=gift');
  await expect(page.locator('#intent')).toHaveValue('gift');
  await page.locator('input[name=contact]').fill('demo@example.test');
  await page.locator('#message').fill('测试礼赠');
  await page.getByRole('checkbox').check();
  await page.getByRole('button',{name:'提交咨询'}).click();
  await expect(page.getByRole('alert')).toHaveText('模拟收件故障');
  await expect(page.locator('#message')).toHaveValue('测试礼赠');
  await page.getByRole('button',{name:'重新提交'}).click();
  await expect(page.getByText('SX-0123456789ABCDEF')).toBeVisible();
  expect(ids).toHaveLength(2);
  expect(ids[0]).toBe(ids[1]);
});

test('未启用收件时不收集联系方式，也不显示提交按钮',async ({page})=>{
  await page.route('**/api/inquiries',route=>route.fulfill({json:{enabled:false,mode:'disabled'}}));
  await page.goto('/contact?intent=support');
  await expect(page.locator('#intent')).toHaveValue('support');
  await expect(page.getByRole('button',{name:'复制咨询内容'})).toBeVisible();
  await expect(page.getByRole('button',{name:'提交咨询'})).toHaveCount(0);
  await expect(page.locator('input[name=contact]')).toHaveCount(0);
});

import { test, expect, type Page } from '@playwright/test';

test.use({ isMobile:true, hasTouch:true, viewport:{ width:390, height:844 }, deviceScaleFactor:2 });

async function gestures(page: Page) {
  const client = await page.context().newCDPSession(page);
  const touch = (type:'touchStart'|'touchMove'|'touchEnd', x:number, y:number) =>
    client.send('Input.dispatchTouchEvent', {type, touchPoints:type==='touchEnd' ? [] : [{x,y}]});
  return async (x:number, y:number, dx:number, dy=0) => {
    await touch('touchStart',x,y);
    for (let i=1;i<=10;i++) await touch('touchMove',x+dx*i/10,y+dy*i/10);
    await touch('touchEnd',0,0);
  };
}

test('横滑切档、报告翻页复用同一整份图片，放大后只平移，竖滑正常滚动', async ({page}) => {
  const drag = await gestures(page);
  const files: string[] = [];
  page.on('request',request=>files.push(new URL(request.url()).pathname));
  await page.goto('/quality?tab=artwork');
  await expect(page.getByRole('tab', {selected:true})).toHaveText('作品登记');
  await drag(285,380,-145);
  await expect(page.getByRole('tab', {selected:true})).toHaveText('检测资料');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const preview = page.getByRole('button',{name:/放大查看圣果酶原液检测报告/});
  await preview.locator('img').evaluate((img:HTMLImageElement)=>img.decode());
  expect(files.filter(file=>file.includes('HC20240614396A'))).toEqual(['/documents/HC20240614396A-sm.webp']);
  await preview.tap();
  const reader = page.getByRole('dialog');
  const report = reader.locator('img');
  await report.evaluate((img:HTMLImageElement)=>img.decode());
  await drag(300,405,-210);
  await expect(report).toHaveAttribute('alt','检测报告第 2 页');
  await reader.getByRole('button',{name:'放大',exact:true}).tap();
  await expect(reader.locator('[data-scale]')).not.toHaveAttribute('data-scale','100');
  await drag(300,405,-210);
  await expect(report).toHaveAttribute('alt','检测报告第 2 页');
  // Finish the post-pan gesture before testing the separate toolbar tap.
  await report.evaluate(el=>el.getAnimations().forEach(animation=>animation.finish()));
  await reader.getByRole('button',{name:'下一页'}).tap();
  await expect(report).toHaveAttribute('alt','检测报告第 3 页');
  await expect(reader.locator('[data-scale]')).toHaveAttribute('data-scale','100');
  expect(files.filter(file=>file.endsWith('/HC20240614396A.webp'))).toHaveLength(1);
  expect(files.join(' ')).not.toMatch(/pdf\.worker|\.pdf( |$)/);
  await reader.getByRole('button',{name:'关闭'}).tap();
  await expect(reader).toHaveCount(0);
  await drag(230,450,5,-180);
  await expect.poll(()=>page.evaluate(()=>scrollY)).toBeGreaterThan(65);
  await expect(page.getByRole('tab', {selected:true})).toHaveText('检测资料');
});

test('慢网放大原件时沿用选中的预览，高清完成后切换原图', async ({page}) => {
  let release!:()=>void;
  const delay = new Promise<void>(resolve=>{release=resolve;});
  await page.route('**/documents/artwork.png*', async route=>{
    await delay;
    await route.continue();
  });
  await page.goto('/quality?tab=artwork');
  const preview = page.getByRole('button',{name:'放大查看作品登记证书'});
  await preview.locator('img').evaluate((img:HTMLImageElement)=>img.decode());
  await preview.tap();
  const dialog = page.getByRole('dialog');
  try {
    await expect(dialog.getByRole('status')).toContainText('正在载入高清');
    await expect(dialog.locator('img')).toHaveCSS('background-image',/artwork/);
  } finally { release(); }
  await expect(dialog.getByRole('status')).toHaveCount(0);
  await expect.poll(()=>dialog.locator('img').evaluate((img:HTMLImageElement)=>img.naturalWidth)).toBe(3507);
});

test('小屏表单电话可直拨，软键盘切换输入项，缩短可视区域仍能看到焦点', async ({page}) => {
  await page.setViewportSize({width:320,height:568});
  await page.route('**/api/inquiries',route=>route.fulfill({json:{enabled:true,mode:'online'}}));
  await page.goto('/contact');
  await expect(page.locator('form a[href^="tel:"]')).toBeInViewport({ratio:1});
  const contact = page.locator('[name=contact]');
  await contact.tap();
  await contact.press('Enter');
  await expect(page.locator('input[name=city]')).toBeFocused();
  await page.keyboard.press('Enter');
  const message = page.locator('#message');
  await expect(message).toBeFocused();
  await page.evaluate(()=>{
    Object.defineProperty(window.visualViewport!, 'height',{value:340,configurable:true});
    window.visualViewport!.dispatchEvent(new Event('resize'));
  });
  await expect.poll(()=>message.evaluate(el=>el.getBoundingClientRect().bottom)).toBeLessThanOrEqual(326);
  await expect.poll(()=>message.evaluate(el=>el.getBoundingClientRect().top)).toBeGreaterThan(62);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(320);
});

test('小屏横向阅读时证件全幅与放大入口始终可见', async ({page}) => {
  await page.setViewportSize({width:568,height:320});
  await page.goto('/quality?tab=artwork');
  const thumb = page.locator('[data-certificate=artwork] [data-paper]');
  await expect(thumb).toBeInViewport({ratio:.99});
  const open = page.getByRole('button',{name:'放大查看作品登记证书'});
  await expect(open).toBeInViewport({ratio:.99});
  await page.evaluate(()=>scrollTo({top:140,behavior:'instant'}));
  await expect(thumb).toBeInViewport({ratio:.99});
  await expect(open).toBeInViewport({ratio:.99});
  await open.tap();
  await expect(page.getByRole('dialog').locator('[data-paper]')).toBeInViewport({ratio:.99});
});

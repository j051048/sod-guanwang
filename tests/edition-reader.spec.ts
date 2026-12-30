import { test, expect } from '@playwright/test';

test('精读原件可用键盘调整倍率和移动视窗，报告不误翻页', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/quality?tab=report');
  await page.getByRole('button', { name: '放大查看圣果酶原液检测报告' }).click();
  const dialog = page.getByRole('dialog');
  const report = dialog.locator('img');
  const ruler = dialog.getByRole('slider', { name: '原件缩放比例' });
  const map = dialog.getByRole('group', { name: /定位缩略图/ });
  await expect(map).toHaveCount(0);
  await ruler.press('End');
  await expect(ruler).toHaveAttribute('aria-valuetext', '600%');
  await ruler.press('ArrowLeft');
  await expect(ruler).toHaveAttribute('aria-valuetext', '595%');
  await ruler.press('ArrowRight');
  const left = () => report.evaluate(img => img.getBoundingClientRect().left);
  const start = await left();
  await map.press('ArrowLeft');
  await expect.poll(left).toBeGreaterThan(start + 75);
  await expect(report).toHaveAttribute('alt', '检测报告第 1 页');
  const toggle = dialog.getByRole('button', { name: '定位缩略图' });
  await toggle.click();
  await expect(map).toHaveCount(0);
  await toggle.click();
  await expect(map).toBeVisible();
  await dialog.getByRole('button', { name: '下一页' }).click();
  await expect(report).toHaveAttribute('alt', '检测报告第 2 页');
  await expect(map).toHaveCount(0);
  await expect(ruler).toHaveAttribute('aria-valuetext', '100%');
  await ruler.press('End');
  await expect(map).toBeVisible();
  await ruler.press('Home');
  await expect(map).toHaveCount(0);
  await expect(report).toBeInViewport({ratio: .99});
});

test('小屏触摸刻度尺与缩略图可精确定位，同一证照只下载一次', async ({ browser, baseURL }) => {
  const page = await browser.newPage({ baseURL, isMobile: true, hasTouch: true,
    viewport: {width: 320, height: 568}, reducedMotion: 'reduce' });
  const files: string[] = [];
  page.on('request', req => {
    if (req.url().includes('/documents/artwork.png')) files.push(req.url());
  });
  await page.goto('/quality?tab=artwork');
  await expect(page.getByRole('tab', { selected: true })).toHaveText('作品登记');
  expect(files).toHaveLength(0);
  await page.getByRole('button', { name: '放大查看作品登记证书' }).tap();
  const dialog = page.getByRole('dialog');
  const ruler = dialog.getByRole('slider');
  const knob = await ruler.boundingBox();
  await page.touchscreen.tap(160, knob!.y + knob!.height / 2);
  await expect(ruler).toHaveAttribute('aria-valuenow', '350');
  const map = dialog.getByRole('group', { name: /定位缩略图/ });
  await expect(map).toBeInViewport({ratio: 1});
  const paper = dialog.locator('[data-paper]');
  const left = () => paper.evaluate(el => el.getBoundingClientRect().left);
  const start = await left();
  await map.tap({position: {x: 10, y: 30}});
  await expect.poll(left).toBeGreaterThan(start + 100);
  const rect = (await map.boundingBox())!;
  const client = await page.context().newCDPSession(page);
  const gesture = (type:'touchStart' | 'touchMove' | 'touchEnd', dx = 0) =>
    client.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] :
      [{x: rect.x + dx, y: rect.y + rect.height / 2}] });
  await gesture('touchStart', 12);
  for (let dx = 16; dx < 82; dx += 4) await gesture('touchMove', dx);
  await gesture('touchEnd');
  await expect.poll(left).toBeLessThan(start - 100);
  await dialog.getByRole('button', { name: '适应窗口' }).tap();
  await expect(paper).toBeInViewport({ratio: .99});
  expect(files).toHaveLength(1);
  await page.close();
});

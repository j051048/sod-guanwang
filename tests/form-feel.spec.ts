import { expect, test } from '@playwright/test';

function gate() {
  let release!: () => void;
  const wait = new Promise<void>((resolve) => { release = resolve; });
  return { wait, release };
}

test('慢图返回时仍只显示最新选中的证照，键盘换档保持焦点', async ({ page }) => {
  const delay = gate();
  const originals: string[] = [];
  page.on('request', request => {
    if (request.url().includes('/documents/') && request.url().endsWith('.png')) originals.push(request.url());
  });
  await page.route('**/documents/business.webp', async route => {
    await delay.wait;
    await route.continue();
  });
  await page.goto('/quality');
  await page.locator('astro-island:not([ssr]) [role=tablist]').waitFor();
  const selected = page.getByRole('tab', { selected: true });
  await selected.focus();
  try {
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('status').filter({ hasText: '正在载入证照' })).toBeVisible();
    await page.keyboard.press('ArrowRight');
    await expect(selected).toHaveText('作品登记');
    await expect(selected).toBeFocused();
    await expect(page.locator('[data-certificate="artwork"] img')).toBeVisible();
  } finally {
    delay.release();
  }
  await expect(page.getByRole('tabpanel')).toHaveAccessibleName('作品登记');
  await expect(page.locator('[data-certificate]')).toHaveAttribute('data-certificate', 'artwork');
  await expect(page.getByRole('button', { name: '放大查看作品登记证书' })).toBeVisible();
  expect(originals).toEqual([]);
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('[data-certificate="business"] img')).toBeVisible();
  await expect(selected).toHaveText('营业执照');
});

test('减少动态效果时移动端可即时换档，预览保留原图入口', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 760 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/quality');
  await page.locator('astro-island:not([ssr]) [role=tablist]').waitFor();
  await page.getByRole('tab', { name: '作品登记' }).click();
  await expect(page.locator('[data-certificate="artwork"] img')).toBeVisible();
  await expect(page.locator('[data-image="ready"]')).toHaveCSS('animation-name', 'none');
  await expect(page.getByRole('tabpanel')).toHaveCSS('animation-name', 'none');
  await page.getByRole('button', { name: '放大查看作品登记证书' }).click();
  await expect(page.getByRole('dialog').locator('[data-certificate="artwork"] img')).toHaveAttribute('src', '/documents/artwork.png');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: '放大查看作品登记证书' })).toBeFocused();
});

test('切换咨询方向保留输入和字数限制，提交后焦点随回执与继续咨询移动', async ({ page }) => {
  const pending = gate();
  await page.route('**/api/inquiries', async route => {
    if (route.request().method() === 'GET') return route.fulfill({ json: { enabled: true, mode: 'online' } });
    await pending.wait;
    return route.fulfill({ json: { ok: true, reference: 'SX-0123456789ABCDEF' } });
  });
  await page.goto('/contact?intent=report&doc=artwork');
  const intent = page.locator('#intent');
  const message = page.locator('#message');
  const contact = page.locator('input[name=contact]');
  await expect(intent).toHaveValue('report');
  const limit = Number(await message.getAttribute('maxlength'));
  expect(limit).toBeLessThan(600);
  await message.fill('测试咨询');
  await expect(page.locator('#message-count')).toHaveText('4 / ' + limit);
  await intent.press('ArrowUp');
  await expect(intent).toHaveValue('product');
  await expect(message).toHaveValue('测试咨询');
  await expect(intent).toBeFocused();
  await intent.selectOption('report');
  await contact.fill('test@example.test');
  await page.getByRole('checkbox').check();
  try {
    await page.getByRole('button', { name: '提交咨询' }).click();
    await expect(page.getByRole('button', { name: '正在提交' })).toBeDisabled();
    await expect(message).toBeDisabled();
  } finally {
    pending.release();
  }
  await expect(page.getByRole('heading', { name: '已收到咨询' })).toBeFocused();
  await page.getByRole('button', { name: '继续咨询' }).click();
  await expect(intent).toBeFocused();
  await expect(intent).toHaveValue('report');
  await expect(message).toHaveValue('');
  await expect(contact).toHaveValue('');
});

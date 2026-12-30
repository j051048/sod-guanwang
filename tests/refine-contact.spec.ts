import { expect, test } from '@playwright/test';

test('咨询快捷问题按方向刷新，保留手写内容、换行和档案限额',async({page})=>{
  await page.route('**/api/inquiries',r=>r.fulfill({json:{enabled:true,mode:'online'}}));
  await page.goto('/contact?intent=report&doc=artwork');
  const select=page.locator('#intent');
  const message=page.locator('#message');
  const question=page.getByRole('button',{name:'资料原件'});
  await expect(select).toHaveValue('report');
  const limit=Number(await message.getAttribute('maxlength'));
  expect(limit).toBeLessThan(600);
  await message.fill('已收到贵司资料。\n');
  await question.click();
  await expect(question).toHaveAttribute('aria-pressed','true');
  await expect(message).toBeFocused();
  await question.click();
  await expect(message).toHaveValue('已收到贵司资料。\n');
  await message.fill('甲'.repeat(limit - 3));
  await expect(question).toBeDisabled();
  await message.fill('请联系我。');
  await question.click();
  await select.selectOption('gift');
  await expect(question).toHaveCount(0);
  const before=await message.inputValue();
  expect(before).toContain('资料原件');
  const gift=page.getByRole('button',{name:'礼盒规格'});
  await gift.press('Enter');
  await expect(message).toHaveValue(before+'\n有哪些礼盒规格可选？');
  await message.fill(before+'\n有哪些礼盒规格可选？我想了解小包装。');
  await expect(gift).toHaveAttribute('aria-pressed','false');
  await gift.click();
  await gift.click();
  await expect(message).toHaveValue(before+'\n有哪些礼盒规格可选？我想了解小包装。');
});

test('手机点选与复制咨询时保持手写内容，复制结果不会覆盖新编辑的状态',async({browser,baseURL})=>{
  const page=await browser.newPage({baseURL,viewport:{width:320,height:568},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  try {
    await page.route('**/api/inquiries',r=>r.fulfill({json:{enabled:false,mode:'disabled'}}));
    await page.addInitScript(()=>{
      Object.defineProperty(navigator,'clipboard',{configurable:true,value:{
        writeText:async(value:string)=>{
          document.body.dataset.copied=value;
          await new Promise<void>(resolve=>window.addEventListener('copied',()=>resolve(),{once:true}));
        }
      }});
    });
    await page.goto('/contact');
    const message=page.locator('#message');
    const add=page.getByRole('button',{name:'经销条件'});
    const copy=page.getByRole('button',{name:'复制咨询内容'});
    await expect(copy).toBeVisible();
    await message.fill('贵州台江');
    await add.tap();
    await expect(message).toBeFocused();
    await expect(message).toHaveValue('贵州台江\n成为经销商需要满足哪些条件？');
    await copy.tap();
    await expect(page.locator('body')).toHaveAttribute('data-copied',/贵州台江\n成为经销商/);
    await message.fill('另一条咨询');
    await page.evaluate(()=>window.dispatchEvent(new Event('copied')));
    await copy.tap();
    await expect(page.locator('body')).toHaveAttribute('data-copied',/另一条咨询/);
    await page.evaluate(()=>window.dispatchEvent(new Event('copied')));
    await expect(page.getByRole('button',{name:'已复制咨询内容'})).toBeVisible();
    await add.tap();
    await expect(copy).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(320);
  } finally { await page.close(); }
});

test('无剪贴板权限时允许手动复制，咨询内容不会自动提交',async({page})=>{
  let posts=0;
  await page.route('**/api/inquiries',r=>{
    if(r.request().method()==='POST') posts++;
    return r.fulfill({json:{enabled:false,mode:'disabled'}});
  });
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:undefined}));
  await page.goto('/contact?intent=product');
  await page.getByRole('button',{name:'原液配料'}).click();
  await page.getByRole('button',{name:'复制咨询内容'}).click();
  await expect(page.locator('textarea[readonly]')).toHaveValue(/原液有哪些配料/);
  await page.locator('[data-copy-address]').click();
  await expect(page.locator('[data-copy-address]')).toHaveText('请手动复制地址');
  expect(await page.evaluate(()=>window.getSelection()?.toString())).toContain('贵州圣心生物技术有限公司');
  expect(posts).toBe(0);
});

import { test, expect } from '@playwright/test';

test('果谱的图片可直接拖动预览，取消、提交与按钮保持同步',async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/product#botanicals');
  const lens=page.locator('input:checked + label + figure .lens');
  const next=page.getByRole('button',{name:'下一种果实'});
  await expect(next).toBeInViewport({ratio:1});
  const {x,y,width,height}=(await lens.boundingBox())!;
  const start=x+width*.72;
  await page.mouse.move(start,y+height/2);
  await page.mouse.down();
  await page.mouse.move(start-185,y+height/2,{steps:5});
  const preview=page.locator('.window[data-peek]');
  await expect(preview).toHaveCSS('clip-path',/^inset/);
  await expect(page.locator('#fruit-rose-branch')).toBeChecked();
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(preview).toHaveCount(0);
  await expect(page.locator('#fruit-rose-branch')).toBeChecked();
  await page.mouse.down();
  await page.mouse.move(start-345,y+height/2,{steps:5});
  await page.mouse.up();
  await expect(page.locator('#fruit-kiwi')).toBeChecked();
  await next.press('Enter');
  await expect(page.locator('#fruit-bayberry')).toBeChecked();
  await expect(next).toBeFocused();
  await next.press('Enter');
  await expect(page.locator('#fruit-mulberry')).toBeChecked();
  await expect(preview).toHaveCount(0);
  await next.press('Enter');
  await expect(page.locator('#fruit-rose-branch')).toBeChecked();
});

test('手机横屏下果谱、翻图与图注均可直接查看',async({browser,baseURL})=>{
  const p=await browser.newPage({baseURL,isMobile:true,hasTouch:true,viewport:{width:568,height:320},reducedMotion:'reduce'});
  try{
    await p.goto('/product#botanicals');
    for(const [width,height] of [[568,320],[844,390]]){
      await p.setViewportSize({width,height});
      await p.locator('.botanicals').evaluate(el=>el.scrollIntoView({behavior:'instant'}));
      await p.getByRole('button',{name:'下一种果实'}).tap();
      const selected=p.locator('input:checked + label + figure');
      await expect(selected.locator('.lens')).toBeInViewport({ratio:1});
      await expect(selected.locator('figcaption')).toBeInViewport({ratio:.99});
      await expect(selected.locator('.window[data-peek]')).toHaveCount(0);
    }
    await expect(p.locator('#fruit-bayberry')).toBeChecked();
  }finally{await p.close()}
});

test('产品问答支持深链接并能在剪贴板不可用时手动复制',async({page})=>{
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:undefined}));
  await page.goto('/product?origin=test#answer-sod');
  const answer=page.locator('#answer-sod');
  await expect(answer).toHaveAttribute('open','');
  await expect(answer.locator('summary')).toBeInViewport();
  await answer.getByRole('button',{name:'复制本题链接'}).click();
  await expect(answer.getByLabel('本题链接，可长按复制')).toHaveValue(new URL('/product#answer-sod',page.url()).href);
  await page.goto('/product?origin=test#answer-storage');
  await expect(page.locator('#answer-storage')).toHaveAttribute('open','');
});

import { test, expect } from '@playwright/test';

test('首页按需预览原件，悬停和方向键选择的证件与详情一致',async({page})=>{
  await page.goto('/');
  const preview=page.locator('[data-archive-index] [data-preview]');
  await expect(preview.locator('img')).toHaveCount(0);
  await preview.evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}));
  await expect(preview.locator('[data-certificate=production] img')).toBeVisible();
  await page.locator('[data-entry]').nth(2).hover();
  const sheet=preview.locator('[data-certificate=artwork]');
  await expect(sheet).toBeVisible();
  await expect.poll(()=>sheet.locator('img').evaluate(img=>(img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await expect(preview).toHaveAttribute('href','/quality?tab=artwork');
  await preview.press('ArrowRight');
  await expect(preview).toHaveAttribute('href','/quality?tab=report');
  await preview.press('ArrowLeft');
  await preview.click();
  await expect(page).toHaveURL(/\/quality\?tab=artwork$/);
  await expect(page.getByRole('button',{name:'复制登记号'})).toBeVisible();
});

test.describe('小屏操作',()=>{
  test.use({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  test('目录脚本尚未到达时即可搜索，保留已提交的关键词，手机不加载桌面弹窗',async({page})=>{
    let resume!:()=>void;
    const gate=new Promise<void>(r=>{resume=r});
    const desktop:string[]=[];
    page.on('request',r=>{if(/SiteGuide.*\.js/.test(r.url()))desktop.push(r.url())});
    await page.route('**/*pocket-guide*.js',async route=>{await gate;await route.continue()});
    await page.goto('/');
    await page.locator('[data-guide]').tap();
    const field=page.getByRole('combobox');
    try {
      await expect(field).toBeFocused();
      await field.fill('HC20240614396A');
      await expect(page.getByRole('listbox')).toHaveAttribute('aria-busy','true');
      await field.press('Enter');
    } finally { resume() }
    await expect(page).toHaveURL(/\/quality\?tab=report$/);
    expect(desktop).toHaveLength(0);
  });

  test('首页横划翻档案不误进详情，再点打开对应证件',async({page})=>{
    await page.goto('/');
    const preview=page.locator('[data-archive-index] [data-preview]');
    await preview.evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}));
    await expect(preview.locator('[data-certificate=production] img')).toBeVisible();
    const {x,y,width,height}=(await preview.boundingBox())!;
    const cdp=await page.context().newCDPSession(page);
    for(let i=0;i<=8;i++)await cdp.send('Input.dispatchTouchEvent',{type:i?'touchMove':'touchStart',touchPoints:[{x:x+width*(.8-i*.065),y:y+height/2}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await expect(preview).toHaveAttribute('href','/quality?tab=business');
    await preview.tap();
    await expect(page).toHaveURL(/\/quality\?tab=business$/);
  });

  test('工艺对照支持单点选片，复原后方向键接续调整',async({page})=>{
    await page.goto('/craft');
    const range=page.locator('[data-dial] input');
    for(const value of ['100','0','55']){
      await page.locator('[data-view="'+value+'"]').tap();
      await expect(range).toHaveValue(value);
    }
    await range.press('ArrowRight');
    await expect(range).toHaveValue('56');
  });

  test('320px 复制长登记号，剪贴板受限时选中完整原值',async({page})=>{
    await page.setViewportSize({width:320,height:630});
    await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async(text:string)=>{
      if(document.body.dataset.copied)throw new Error('denied');
      document.body.dataset.copied=text;
    }}}));
    await page.goto('/quality?tab=artwork');
    const copy=page.getByRole('button',{name:'复制登记号'});
    await expect(copy).toBeVisible();
    const number='国作登字-2022-F-10008583';
    await copy.tap();
    await expect(page.locator('body')).toHaveAttribute('data-copied',number);
    await expect(page.getByText('已复制',{exact:true})).toBeVisible();
    await copy.tap();
    await expect(page.getByText('请手动复制')).toBeVisible();
    expect(await page.evaluate(()=>getSelection()?.toString())).toBe(number);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  });
});

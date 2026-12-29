import { test, expect, type Locator } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';

// Measure the printed gold rules in the rendered page. Centering the scan's
// bounding box alone would miss the uneven scanner margins.
async function expectBalancedFrame(paper: Locator) {
  await expect(paper).toBeVisible();
  await paper.locator('img').evaluate(img => (img as HTMLImageElement).decode());
  const screenshot = await paper.screenshot({animations:'disabled'});
  const {data,info:{width:w,height:h}} = await sharp(screenshot).removeAlpha().raw().toBuffer({resolveWithObject:true});
  const cols = new Int32Array(w), rows = new Int32Array(h);
  for (let i=0; i<w*h; i++) {
    const r=data[i*3], g=data[i*3+1], b=data[i*3+2];
    if (r>120 && g>75 && b<200 && r-b>38) {
      cols[i%w]++;
      rows[Math.floor(i/w)]++;
    }
  }
  const margins = [
    cols.findIndex(n=>n>h*.42), rows.findIndex(n=>n>w*.42),
    cols.reverse().findIndex(n=>n>h*.42), rows.reverse().findIndex(n=>n>w*.42),
  ];
  expect(Math.min(...margins)).toBeGreaterThan(0);
  expect(Math.max(...margins)-Math.min(...margins)).toBeLessThanOrEqual(2);
}

for (const [width,height] of [[2236,1243],[390,844]]) {
  test('作品登记证书在档案、放大窗口和企业沿革中四边均衡 '+width, async ({page})=>{
    await page.setViewportSize({width,height});
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.goto('/quality?tab=artwork');
    const paper=page.locator('[data-certificate=artwork] [data-paper]:visible');
    await expectBalancedFrame(page.locator('main').locator(paper));
    await page.getByRole('button',{name:'放大查看作品登记证书'}).click();
    await expectBalancedFrame(page.getByRole('dialog').locator(paper));
    await page.keyboard.press('Escape');
    await page.goto('/about');
    await page.locator('#year-2022 summary').click();
    await expectBalancedFrame(paper);
  });
}

test('证照详情与公开文件对应，原图可缩放、复位、关闭，并归还焦点', async ({page}) => {
  await page.goto('/quality');
  const dialog = page.getByRole('dialog');
  const button = page.getByRole('button', { name:'查看详情' });
  const tabTop = await page.getByRole('tab').first().evaluate(el => el.getBoundingClientRect().top);
  for (const [label, file, w] of [
    ['生产许可', 'production', 1810], ['营业执照', 'business', 1280], ['作品登记', 'artwork', 3507]
  ] as const) {
    await page.getByRole('tab', {name:label}).click();
    await expect(page.getByRole('tabpanel',{name:label})).toBeVisible();
    await expect(page.locator('main img[src="/documents/' + file + '.webp"]')).toBeVisible();
    expect(await page.getByRole('tab').first().evaluate(el => el.getBoundingClientRect().top)).toBeCloseTo(tabTop,0);
    await button.click();
    const image = dialog.locator('img');
    const src = '/documents/' + file + '.png';
    await expect(image).toHaveAttribute('src',src);
    await expect(dialog.getByRole('link',{name:'打开原图'})).toHaveAttribute('href',src);
    await expect.poll(() => image.evaluate(i=>(i as HTMLImageElement).naturalWidth)).toEqual(w);
    const zoom = dialog.locator('[data-scale]');
    await dialog.getByRole('button',{name:'放大', exact:true}).click();
    await expect(zoom).not.toHaveAttribute('data-scale','100');
    await page.keyboard.press('0');
    await expect(zoom).toHaveAttribute('data-scale','100');
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(button).toBeFocused();
  }
});

test('手机查阅完整报告、前后翻页和跳转原始 PDF', async ({page,request}) => {
  await page.setViewportSize({ width:360, height:800 });
  await page.goto('/quality?tab=report');
  await page.getByRole('button',{name:'放大查看圣果酶原液检测报告'}).click();
  const dialog=page.getByRole('dialog');
  const file='/documents/HC20240614396A.pdf';
  await expect(dialog.getByRole('link',{name:'打开完整 PDF'})).toHaveAttribute('href',file);
  expect((await (await request.get(file)).body()).equals(await readFile('public'+file))).toBe(true);
  const next=dialog.getByRole('button',{name:'下一页'});
  const prev=dialog.getByRole('button',{name:'上一页'});
  await expect(prev).toBeDisabled();
  for (const [step,n] of [1,2,3,2].entries()) {
    const image = dialog.getByRole('img',{name:'检测报告第 '+n+' 页'});
    await expect(image).toBeVisible({timeout:15000});
    await expect.poll(()=>image.evaluate(i=>(i as HTMLImageElement).naturalWidth)).toBeGreaterThan(1200);
    await expect(image).toBeInViewport({ratio:.99});
    if(step===3) break;
    if(n===3) {
      await expect(next).toBeDisabled();
      await prev.click();
    } else if (n===1) await next.click();
    else await page.keyboard.press('ArrowRight');
  }
  await dialog.getByRole('button',{name:'关闭'}).click();
  await expect(dialog).toHaveCount(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toEqual(360);
});

test('执行标准如实标注工艺课件引用和索取方式', async ({page}) => {
  await page.goto('/quality?tab=standard');
  const panel=page.getByRole('tabpanel',{name:'执行标准'});
  await expect(panel).toContainText('《圣果酶原液生产工艺全解析》第 4 页');
  await expect(page.getByRole('button',{name:'查看详情'})).toHaveCount(0);
  await panel.getByRole('link',{name:'咨询执行标准'}).click();
  await expect(page.getByText(/Q\/SX 0002 S-2024/)).toBeVisible();
});

test('禁用脚本时可直达三张原图和完整报告',async({browser,baseURL})=>{
  const page=await browser.newPage({baseURL,javaScriptEnabled:false});
  await page.goto('/quality');
  await expect(page.getByRole('link',{name:'打开原图'})).toHaveCount(3);
  await expect(page.getByRole('link',{name:'打开完整 PDF'})).toBeVisible();
  await page.close();
});

test('历程中的成立和登记节点能打开相应证照', async ({page})=>{
  for(const [year,tab,label] of [['2014','business','营业执照'],['2022','artwork','作品登记']]){
    await page.goto('/about');
    const event=page.locator('details[name=company-history]').filter({hasText:year}).first();
    await event.locator('summary').click();
    await event.locator('a[href="/quality?tab='+tab+'"]').click();
    await expect(page.getByRole('tab',{name:label})).toHaveAttribute('aria-selected','true');
  }
});

test('五段工艺分别调入对应实景', async ({page})=>{
  await page.goto('/craft#cellar');
  const controls=page.getByRole('group',{name:'选择工艺步骤'});
  for (const [index,photo] of ['field','storage','cellar','workroom','workshop'].entries()){
    const step=controls.getByRole('button').nth(index);
    await step.click();
    await expect(step).toHaveAttribute('aria-pressed','true');
    await expect(page.locator('[data-photo][aria-hidden=false]')).toHaveAttribute('data-photo',photo);
  }
});

test('触屏双指放大原图，单指拖动查看细节',async ({browser,baseURL})=>{
  const page=await browser.newPage({baseURL,viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  const client=await page.context().newCDPSession(page);
  const gesture=(type:'touchStart'|'touchMove'|'touchEnd',xy:number[][])=>
    client.send('Input.dispatchTouchEvent',{type,touchPoints:xy.map(([x,y],id)=>({x,y,id}))});
  const fingers=(d:number)=>[[190-d,420],[190+d,420]];
  await page.goto('/quality');
  await page.getByRole('button',{name:'放大查看食品生产许可证'}).tap();
  const image=page.getByRole('dialog').locator('img');
  await expect(image).toBeVisible();
  await image.evaluate(el=>el.getAnimations({subtree:true}).map(anim=>anim.finish()));
  await gesture('touchStart',fingers(36));
  for(let d=38;d<=146;d+=6) await gesture('touchMove',fingers(d));
  await gesture('touchEnd',[]);
  await expect.poll(async()=>Number(await page.locator('[data-scale]').getAttribute('data-scale'))).toBeGreaterThan(170);
  const left=()=>image.evaluate(el=>el.getBoundingClientRect().left);
  const original=await left();
  await gesture('touchStart',[[130,424]]);
  for(let i=0;i<17;i++) await gesture('touchMove',[[130+9*i,424+6*i]]);
  await gesture('touchEnd',[]);
  await expect.poll(left).toBeGreaterThan(original+30);
  await page.close();
});

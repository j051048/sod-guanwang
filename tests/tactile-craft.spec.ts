import { expect,test } from '@playwright/test';

test('主按钮从真实触点起墨，键盘从中心触发，墨晕结束后自行移除',async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/');
  const button=page.locator('[data-cover] .scene-copy:not([hidden]) .explore');
  const box=(await button.boundingBox())!;
  await button.evaluate(el=>el.addEventListener('click',event=>event.preventDefault(),{once:true}));
  await page.mouse.move(box.x+box.width*.28,box.y+box.height*.55);
  await page.mouse.down();
  const ink=button.locator(':scope > .fx-ink');
  await expect(ink).toHaveCount(1);
  const pressed=await ink.evaluate(el=>{
    const style=(el as HTMLElement).style;
    return {left:parseFloat(style.left),top:parseFloat(style.top),width:parseFloat(style.width),
      tone:style.getPropertyValue('--fx-ink-rgb').trim(),animations:el.getAnimations().length};
  });
  expect(pressed.left+pressed.width/2).toBeCloseTo(box.width*.28,0);
  expect(pressed.top+pressed.width/2).toBeCloseTo(box.height*.55,0);
  expect(pressed.width).toBeGreaterThan(Math.max(box.width,box.height)*2);
  expect(pressed.tone).toBe('49 24 63');
  expect(pressed.animations).toBeGreaterThan(0);
  await page.mouse.up();
  await expect(button.locator('.fx-ink')).toHaveCount(0,{timeout:2600});

  await button.evaluate(el=>el.addEventListener('click',event=>event.preventDefault(),{once:true}));
  await button.focus();
  await page.keyboard.press('Enter');
  const keyed=button.locator(':scope > .fx-ink');
  await expect(keyed).toHaveCount(1);
  const centered=await keyed.evaluate(el=>{
    const style=(el as HTMLElement).style;
    return {x:parseFloat(style.left)+parseFloat(style.width)/2,y:parseFloat(style.top)+parseFloat(style.height)/2};
  });
  expect(centered.x).toBeCloseTo(box.width/2,0);
  expect(centered.y).toBeCloseTo(box.height/2,0);
  await expect(button.locator('.fx-ink')).toHaveCount(0,{timeout:2600});
});

test('深色主按钮自动改用暖纸色墨晕，减少动态效果时不生成墨晕',async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/product');
  const cta=page.locator('.actions .cta').first();
  await cta.scrollIntoViewIfNeeded();
  await cta.evaluate(el=>el.addEventListener('click',event=>event.preventDefault(),{once:true}));
  const box=(await cta.boundingBox())!;
  await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
  await page.mouse.down();
  await expect(cta.locator(':scope > .fx-ink')).toHaveCount(1);
  await expect(cta.locator(':scope > .fx-ink')).toHaveCSS('--fx-ink-rgb','248 242 220');
  await page.mouse.up();

  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/product');
  const reducedCta=page.locator('.actions .cta').first();
  await reducedCta.scrollIntoViewIfNeeded();
  await reducedCta.evaluate(el=>el.addEventListener('click',event=>event.preventDefault(),{once:true}));
  const fresh=(await reducedCta.boundingBox())!;
  await page.mouse.move(fresh.x+fresh.width/2,fresh.y+fresh.height/2);
  await page.mouse.down();
  await expect(reducedCta.locator('.fx-ink')).toHaveCount(0);
  await page.mouse.up();
});

test('桌面端按钮与键盘换帧同向交接，双位滚轮保留等宽占位',async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/');
  const cover=page.locator('[data-cover]');
  const counter=cover.locator('.counter__no');
  const rollOffset=(index:number)=>counter.locator('.odo__roll').nth(index).evaluate(el=>{
    const match=el.style.transform.match(/translate3d\(0px,\s*(-?[\d.]+)em,\s*0px\)/);
    return match?Number(match[1]):null;
  });
  const handedOff=(sceneIndex:number,duration:number)=>page.evaluate(({sceneIndex,duration})=>document.getAnimations().some(animation=>{
    const target=(animation.effect as KeyframeEffect & {target:Element|null})?.target;
    return target instanceof HTMLElement && target.matches(`[data-cover] .scene:nth-child(${sceneIndex+1})`)
      && animation.effect?.getComputedTiming().duration===duration;
  }),{sceneIndex,duration});
  await expect(counter).toHaveAttribute('data-value','01');
  await expect(cover.locator('number-flow')).toHaveCount(0);
  await expect(counter.locator('.odo').first()).toHaveCSS('overflow-y','hidden');
  expect(await counter.locator('.odo').first().evaluate(el=>el.getBoundingClientRect().width < parseFloat(getComputedStyle(el).fontSize))).toBe(true);
  await expect.poll(()=>rollOffset(0)).toBe(0);
  await expect.poll(()=>rollOffset(1)).toBe(-1);

  await cover.getByRole('button',{name:'下一个场景'}).click();
  await expect.poll(()=>handedOff(1,720),{timeout:1200}).toBe(true);
  await expect.poll(()=>cover.evaluate(el=>getComputedStyle(el).getPropertyValue('--handoff-x').trim())).toBe('16px');
  await expect(cover.locator('.scene-copy:not([hidden]) .mask span').first()).toHaveCSS('animation-name','handoff-title');
  await expect(counter).toHaveAttribute('data-value','02',{timeout:1600});
  await expect(cover.locator('.scene.front')).toHaveCount(1,{timeout:1600});
  await expect.poll(()=>rollOffset(1)).toBe(-2);

  await page.keyboard.press('ArrowLeft');
  await expect.poll(()=>handedOff(0,720),{timeout:1200}).toBe(true);
  await expect.poll(()=>cover.evaluate(el=>getComputedStyle(el).getPropertyValue('--handoff-x').trim())).toBe('-16px');
  await expect(counter).toHaveAttribute('data-value','01',{timeout:1600});
  await expect(cover.locator('.scene.front')).toHaveCount(1,{timeout:1600});
});

test('触屏轻点换帧保留短程方向感与滚轮更新',async({browser,baseURL})=>{
  const page=await browser.newPage({baseURL,isMobile:true,hasTouch:true,deviceScaleFactor:2,viewport:{width:390,height:844}});
  try{
    await page.goto('/');
    const cover=page.locator('[data-cover]');
    await cover.locator('[data-direction="1"]').tap();
    await expect.poll(()=>page.evaluate(()=>document.getAnimations().some(animation=>{
      const target=(animation.effect as KeyframeEffect & {target:Element|null})?.target;
      return target instanceof HTMLElement && target.matches('[data-cover] .scene:nth-child(2)')
        && animation.effect?.getComputedTiming().duration===480;
    })),{timeout:1600}).toBe(true);
    await expect(cover.locator('.counter__no')).toHaveAttribute('data-value','02',{timeout:1600});
    await expect(cover.locator('.scene.front')).toHaveCount(1,{timeout:1600});
    await expect(cover.locator('.scene-copy:not([hidden]) .mask span').first()).toHaveCSS('animation-name','handoff-title');
  }finally{await page.close()}
});

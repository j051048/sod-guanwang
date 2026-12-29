import {chromium} from 'playwright';
import sharp from 'sharp';
const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL || 'chrome',headless:true});
try {
  const page=await browser.newPage({viewport:{width:1024,height:1080},deviceScaleFactor:1});
  await page.goto('http://127.0.0.1:4321/product');
  const base64=await page.evaluate(async ()=>{
    const source='/src/components/bottleScene.ts';
    const {bottleScene}=await import(source);
    const canvas=document.createElement('canvas');
    canvas.style.cssText='position:fixed;left:0;top:0;width:480px;height:960px;';
    document.body.append(canvas);
    const context=canvas.getContext('webgl2',{alpha:true,antialias:true,preserveDrawingBuffer:true});
    if(!context) throw new Error('WebGL 2 is required to render the poster');
    const model=await bottleScene(canvas,context);
    model.paint(0);
    const png=canvas.toDataURL();
    model.dispose();
    return png.split(',')[1];
  });
  const poster=sharp(Buffer.from(base64,'base64'));
  const {width,height,hasAlpha}=await poster.metadata();
  if(width!==720 || height!==1440 || !hasAlpha) throw new Error('Unexpected canvas size or missing alpha');
  const {channels}=await poster.stats();
  if(channels[3].max!==255 || channels[3].min!==0) throw new Error('Invalid transparent bottle render');
  await poster.webp({quality:94,alphaQuality:100,smartSubsample:true}).toFile('public/study/bottle.webp');
}finally {
  await browser.close();
}

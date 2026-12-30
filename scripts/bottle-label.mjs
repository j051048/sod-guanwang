import {chromium} from 'playwright';
import {readFileSync,mkdirSync} from 'node:fs';
import sharp from 'sharp';
const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL || 'chrome',headless:true});
const page=await browser.newPage();
const data=file=>'data:image/webp;base64,'+readFileSync(file).toString('base64');
const b64=await page.evaluate(async (logo) => {
  const font = async family=>{const face=new FontFace(family,'local("Noto '+family+' SC")'); document.fonts.add(face);await face.load().catch(()=>undefined)};
  await Promise.all([font('Serif'),font('Sans')]);
  const size=3072,H=1728,canvas=document.createElement('canvas');
  canvas.width=size;canvas.height=H;
  const c=canvas.getContext('2d');
  c.translate(size/2,0); c.scale(size/2/Math.PI,size/2/Math.PI);
  const im=new Image();im.src=logo;await im.decode();
  c.fillStyle='#000';c.fillRect(-4,0,8,4);
  const markWidth=1.24;
  c.drawImage(im,-markWidth/2,.145,markWidth,markWidth*im.height/im.width);
  c.strokeStyle=c.fillStyle='white';
  c.textAlign='center';c.textBaseline='middle';
  function title(t,y,w,h,font) {
    c.font=font;
    const measure=c.measureText(t),m=measure.actualBoundingBoxAscent-measure.actualBoundingBoxDescent;
    c.save();c.translate(0,y);c.scale(w / measure.width,h / (measure.actualBoundingBoxAscent+measure.actualBoundingBoxDescent));c.fillText(t,0,m/2);c.restore();
  }
  title('圣果酶原液',1.446,1.96,.372,'610 150px "Noto Serif SC", "SimSun"');
  title('植物 SOD 发酵饮品',1.887,1.438,.154,'550 120px "Noto Serif SC","Microsoft YaHei"');
  function path(d,stroke,w=.007) {
    c.lineWidth=w;c.strokeStyle=stroke;c.stroke(new Path2D(d));
  }
  c.globalAlpha=.9;
  path('M-1.01 1.887H-.77M.77 1.887H1.01','white',.008);
  for(let layer=0;layer<4;layer++) {
    let lines=layer===0?7:6;
    for(let j=0;j<lines;j++){
      const t=j/(lines-1);
      let d='';
      for(let x=-Math.PI;x<=Math.PI+.01;x+=.012) {
        const i=layer, a=x+.82*i+.015*t;
        let y=2.666+i*.22+.27*t +
         (1-t*.25)*(.145*Math.cos(3*a+.01*t)+.051*Math.sin(5*a)+.061*Math.cos(8*a+.12*t)+.035*Math.sin(14*a+.27*t)+.014*Math.cos(23*a)+.008*Math.sin(66*a));
        if(i===0)y+=.045*Math.cos(2*x);
        d+=(d?'L':'M')+x+' '+y;
      }
      if(j===0){
        c.fillStyle='black';c.globalAlpha=1;c.fill(new Path2D(d+'L3.2 3.46H-3.2Z'));c.fillStyle='white';
      }
      c.globalAlpha=j===0?.92:.59;
      path(d,'white',j===0?.010:.006);
    }
  }
  return canvas.toDataURL().split(',')[1];
},data('public/images/shengguomei.webp'));
mkdirSync('public/study',{recursive:true});
await sharp(Buffer.from(b64,'base64')).removeAlpha().resize(1792).webp({quality:80,smartSubsample:true,effort:6}).toFile('public/study/foil.webp');
await sharp(Buffer.from(b64,'base64')).removeAlpha().resize(1152).webp({quality:84,smartSubsample:true,effort:6}).toFile('public/media/foil-sm.webp');

await browser.close();

// Optional. Read selected embedded originals directly from the company PPTX.
// Only the named WebP files in public/images are needed to deploy.
import { execFileSync } from 'node:child_process';
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const source = path.resolve(process.argv[2] ?? '..', '01_原始资料', '01_品牌与公司');
const deck = (await readdir(source)).find(name => name.startsWith('圣果酶SOD') && name.endsWith('.pptx'));
if (!deck) throw Error('未找到品牌主课件');
const readEntry = 'import sys,zipfile;sys.stdout.buffer.write(zipfile.ZipFile(sys.argv[1]).read(sys.argv[2]))';
const archive = [
  ['vine', 'image142.jpeg', 900],
  ['dew', 'image153.jpeg', 1080],
  ['orchard', 'image147.jpeg', 960],
  ['hillside', 'image145.jpeg', 1078],
  ['harvest', 'image144.jpeg', 1040],
  ['field', 'image152.jpeg', 1600],
  ['exhibit', 'image110.jpeg', 1280],
  ['forum', 'image118.jpeg', 1600],
  ['plaque', 'image159.jpeg', 1024],
  ['exchange', 'image115.jpeg', 1560],
  ['discussion', 'image117.jpeg', 1500],
  ['vats', 'image132.png', 1720],
  ['workroom', 'image134.jpeg', 1440],
  ['inscription', 'image79.jpeg', 320],
];
for(const [name, file, width] of archive) {
  const bytes=execFileSync('python',['-X','utf8','-c',readEntry,path.join(source,deck),'ppt/media/'+file],{maxBuffer:32*1024*1024});
  const original=sharp(bytes).rotate();
  // Show only the three handwritten product characters, without the signature.
  if(name==='inscription') original.extract({left:250,top:30,width:320,height:125});
  const image=await original.resize({width,withoutEnlargement:true}).webp({quality:name==='inscription'?96:86,effort:5}).toFile('public/images/'+name+'.webp');
  console.log(name,image.width,image.height,image.size);
}

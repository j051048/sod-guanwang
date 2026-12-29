// Optional asset refresh for the local company archive. Deployment uses the checked-in outputs.
import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
const source = path.resolve(process.argv[2] ?? '..');
const out = 'public/images';
await mkdir(out, { recursive: true });
const images = {
  mountain: ['风景_森林山景.jpg', 2200, 82],
  clouds: ['风景_云海山林.jpg', 1920, 83],
  cellar: ['工艺_陶坛窖藏.jpg', 2048, 85],
  workshop: ['生产_车间工作照.jpg', 1024, 85],
  rose: ['原料_刺梨.jpg', 800, 88],
  kiwi: ['原料_猕猴桃.jpg', 940, 84],
  bayberry: ['原料_杨梅.jpg', 692, 85],
  mulberry: ['原料_桑椹.jpg', 720, 81],
  logo: ['品牌标识_深色.png', 220, 96],
  'logo-inverse': ['品牌标识_反白.png', 220, 96],
  'rose-branch': ['proc_002.jpg', 1080, 83],
  storage: ['proc_010.jpg', 1440, 83],
};
for (const [name, [file, width, quality]] of Object.entries(images)) {
  const directory = file.startsWith('proc_') ? '_work/media' : '交付文件/03_精选素材库';
  const original = sharp(path.join(source, directory, file)).rotate();
  const save = (picture, key, q) => picture.webp({ quality: q, effort: 5 }).toFile(path.join(out, key + '.webp'));
  await save(original.clone().resize({width, withoutEnlargement:true}), name, quality);
  if (['mountain', 'cellar', 'clouds'].includes(name)) {
    await save(original.clone().resize({width: 1440}), name+'-medium', 80);
    await save(original.clone().resize({width: 800, height: 1450, fit:'cover', position:'center'}), name+'-portrait', 81);
  }
  if (name === 'logo') await original.clone().resize(96,96,{fit:'contain',background:'#00000000'}).png().toFile('public/favicon.png');
}

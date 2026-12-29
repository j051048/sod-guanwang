import sharp from 'sharp';
import {mkdir,stat} from 'node:fs/promises';

// Original WebP files stay available to older browsers and the full-size photo viewer.
const images = [
  ['amber-jar', 970, 56], ['rose',800,56], ['vine',805,57], ['orchard',850,56],
  ['bayberry',692,59], ['dew',925,56], ['rose-branch',940,57], ['kiwi',850,56], ['mulberry',720,58],
  ['forest-bottle', 1672, 65], ['forest-bottle-portrait',887,63],
  ['forest-bottle-portrait', 650, 59, '-sm'],
  ['etching', 1430, 45], ['etching',790,43,'-sm'],
  ['bottle',720,66], ['bottle',432,63,'-sm'],
  ['harvest',1040,51],['vats',1350,52],['hillside',980,52],
  ['field',1340,51],['mountain',1640,49],['golden-rose',1550,54],
  ['hillside',620,48,'-sm'],['harvest',675,49,'-sm'],['vats',955,49,'-sm'],
  ['field',800,50,'-sm'],['mountain',820,46,'-sm'],['golden-rose',940,53,'-sm'],
];
await mkdir('public/media',{recursive:true});
for(const [name,width,quality,suffix=''] of images) {
  const input='public/'+(name==='bottle'?'study':'images')+'/'+name+'.webp';
  const target='public/media/'+name+suffix+'.avif';
  const info=await sharp(input).resize({width,withoutEnlargement:true})
    .avif({quality,effort:6,chromaSubsampling:name.includes('bottle')?'4:4:4':'4:2:0'}).toFile(target);
  console.log(target,info.size,'bytes,',Math.round(info.size*100/(await stat(input)).size)+'% of source');
}
// Keep the fruit near the same focal point as the wide crop without sending
// the discarded left half to phones.
const rose=sharp('public/images/golden-rose.webp');
const {width:rw,height:rh}=await rose.metadata();
const cropWidth=Math.min(rw,Math.round(rh*.842));
await rose.extract({left:Math.round((rw-cropWidth)*.79),top:0,width:cropWidth,height:rh})
  .resize({width:792,withoutEnlargement:true})
  .avif({quality:48,effort:6}).toFile('public/media/golden-rose-portrait.avif');
await sharp('public/images/cellar-portrait.webp')
  .avif({quality:54,effort:6}).toFile('public/media/cellar-portrait.avif');
// Keep the verified green mark with full alpha at its largest in-page display resolution.
await sharp('public/images/shengguomei.webp').resize(300).webp({quality:91,alphaQuality:100,effort:6}).toFile('public/media/mark.webp');
await sharp('public/images/shengguomei.webp').resize(240)
  .avif({quality:62,chromaSubsampling:'4:4:4',effort:7}).toFile('public/media/mark.avif');
await sharp('public/images/shengguomei.webp').resize(64,64,{fit:'contain',background:'#00000000'})
  .png({palette:true,colours:128}).toFile('public/media/icon.png');
// Derive mobile previews from the original scans. The reader still uses the original PNG.
for (const name of ['production','business','artwork']) {
  await sharp('public/documents/'+name+'.png').resize({width:name==='business'?720:820})
    .avif({quality:66,effort:6,chromaSubsampling:'4:4:4'}).toFile('public/media/'+name+'-sm.avif');
}

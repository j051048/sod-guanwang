import sharp from 'sharp';
import {mkdir,stat} from 'node:fs/promises';

// Original WebP files stay available to older browsers and the full-size photo viewer.
const images = [
  ['amber-jar', 970, 56], ['rose',800,56], ['vine',805,57], ['orchard',850,56],
  ['bayberry',692,59], ['dew',925,56], ['rose-branch',940,57], ['kiwi',850,56], ['mulberry',720,58],
  ['forest-bottle', 1672, 61], ['forest-bottle-portrait',887,55],
  ['forest-bottle-portrait', 650, 59, '-sm'],
  ['etching', 1430, 45], ['etching',790,43,'-sm'],
  ['bottle',720,66], ['bottle',432,63,'-sm'],
  ['harvest',1040,51],['vats',1350,52],['hillside',980,52],
  ['field',1340,51],['mountain',1640,49],['golden-rose',1550,54],
  ['hillside',620,48,'-sm'],['harvest',630,47,'-sm'],['vats',882,47,'-sm'],
  ['field',800,50,'-sm'],['mountain',820,46,'-sm'],['golden-rose',940,53,'-sm'],
];
await mkdir('public/media',{recursive:true});
for(const [name,width,quality,suffix=''] of images) {
  const input='public/'+(name==='bottle'?'study':'images')+'/'+name+'.webp';
  const target='public/media/'+name+suffix+'.avif';
  const effort=['forest-bottle','forest-bottle-portrait','harvest-sm','vats-sm'].includes(name+suffix)?8:6;
  const info=await sharp(input).resize({width,withoutEnlargement:true})
    .avif({quality,effort,chromaSubsampling:name.includes('bottle')?'4:4:4':'4:2:0'}).toFile(target);
  console.log(target,info.size,'bytes,',Math.round(info.size*100/(await stat(input)).size)+'% of source');
}
// Desktop covers are full-bleed. Offer DPR-1-exact steps so a 1440px screen
// doesn't have to download/scale the 1672px master; the master stays in srcset
// for high-density and wider displays.
for (const [width, quality, suffix] of [[960, 56, '-960'], [1440, 61, '-1440']]) {
  const target = 'public/media/forest-bottle' + suffix + '.avif';
  const info = await sharp('public/images/forest-bottle.webp').resize({width, withoutEnlargement:true})
    .avif({quality, effort:8, chromaSubsampling:'4:2:0'}).toFile(target);
  console.log(target, info.size, 'bytes');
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
// One miniature contact sheet, independent of the deferred full-size scenes.
const frames = [
  ['forest-bottle-portrait', 196, 736, 690, 690],
  ['golden-rose', 745, 47, 850, 850],
  ['cellar-portrait', 0, 233, 800, 800],
];
const tiles = await Promise.all(frames.map(async ([file,left,top,width,height], i) => ({
  input: await sharp('public/images/'+file+'.webp').extract({left,top,width,height})
    .resize(112,112).png().toBuffer(),
  left: i * 112, top: 0,
})));
await sharp({create:{width:336,height:112,channels:3,background:'#132b24'}})
  .composite(tiles).webp({quality:72,effort:6}).toFile('public/media/scenes.webp');
// Keep the verified green mark with full alpha at its largest in-page display resolution.
await sharp('public/images/shengguomei.webp').resize(300).webp({quality:91,alphaQuality:100,effort:6}).toFile('public/media/mark.webp');
await sharp('public/images/shengguomei.webp').resize(204)
  .avif({quality:55,chromaSubsampling:'4:4:4',effort:8}).toFile('public/media/mark.avif');
await sharp('public/images/shengguomei.webp').resize(64,64,{fit:'contain',background:'#00000000'})
  .png({palette:true,colours:128}).toFile('public/media/icon.png');
// Derive mobile previews from the original scans. The reader still uses the original PNG.
for (const name of ['production','business','artwork']) {
  // Full-width AVIFs cover high-density / zoomed reading without falling back
  // to the much heavier WebP. 4:4:4 keeps certificate type and seals crisp.
  await sharp('public/documents/'+name+'.png')
    .resize({width:name==='business'?887:1320,withoutEnlargement:true})
    .avif({quality:64,effort:7,chromaSubsampling:'4:4:4'}).toFile('public/media/'+name+'.avif');
  await sharp('public/documents/'+name+'.png').resize({width:name==='business'?720:820})
    .avif({quality:66,effort:6,chromaSubsampling:'4:4:4'}).toFile('public/media/'+name+'-sm.avif');
}

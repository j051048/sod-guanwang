// Precompress at build time, outside the public directory. The request path
// never controls filesystem reads. Unlisted files go to the Astro adapter.
import { promises as fs } from 'node:fs';
import { createHash } from 'node:crypto';
import { brotliCompress, gzip, constants } from 'node:zlib';
import { promisify } from 'node:util';
import { extname } from 'node:path';

const compress = promisify(brotliCompress), deflate = promisify(gzip);
const textTypes = {
  '.html':'text/html', '.js':'text/javascript', '.mjs':'text/javascript',
  '.css':'text/css', '.json':'application/json', '.txt':'text/plain',
  '.xml':'application/xml', '.svg':'image/svg+xml'
};
const binaryTypes = {
  '.webp':'image/webp', '.avif':'image/avif', '.png':'image/png',
  '.woff':'font/woff', '.woff2':'font/woff2'
};
const directory='dist/static-cache';
await fs.mkdir(directory,{recursive:true});
const entries=[];
let packed=0, raw=0, brBytes=0;
for(const relative of (await fs.readdir('dist/client',{recursive:true})).sort()) {
  const key='/'+relative.replaceAll('\\','/');
  const ext=extname(key);
  if(!(textTypes[ext] || binaryTypes[ext]) || key.includes('/.') || key.startsWith('/documents/') && ext!=='.webp') continue;
  const data=await fs.readFile('dist/client'+key);
  if(data.length>1500000) continue;
  const type=textTypes[ext] ? textTypes[ext]+'; charset=utf-8' : binaryTypes[ext];
  const id=createHash('sha256').update(data).digest('hex').slice(0,24);
  const item={key,type,id};
  if (textTypes[ext] && data.length>512) {
    const [br,gz]=await Promise.all([
      compress(data,{params:{[constants.BROTLI_PARAM_QUALITY]:9,[constants.BROTLI_PARAM_MODE]:constants.BROTLI_MODE_TEXT}}),
      deflate(data,{level:9}),
    ]);
    if(br.length<gz.length && gz.length<data.length){
      await Promise.all([fs.writeFile(directory+'/'+id+'.br',br),fs.writeFile(directory+'/'+id+'.gz',gz)]);
      item.compressed=true;
      packed+=br.length+gz.length;
      raw+=data.length;
      brBytes+=br.length;
    }
  }
  packed+=data.length;
  entries.push(item);
}
await fs.writeFile(directory+'/manifest.json',JSON.stringify(entries));
console.log('Static cache:',entries.length,'files,',Math.round(packed/1024),'KiB in memory. Text:',Math.round(raw/1024),'to',Math.round(brBytes/1024),'KiB with Brotli.');

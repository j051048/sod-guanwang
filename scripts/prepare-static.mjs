// Precompress at build time, outside the public directory. The request path
// never controls filesystem reads. Unlisted files go to the Astro adapter.
import { promises as fs } from 'node:fs';
import { createHash } from 'node:crypto';
import { brotliCompress, gzip, constants } from 'node:zlib';
import { promisify } from 'node:util';
import { extname, posix } from 'node:path';
import { parseSync } from 'vite';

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
// Resolve versions before hashing the HTML. Preloads, picture candidates and
// inline CSS must point at exactly the same URL. Never edit Vite's hashed JS.
const versions=new Map();
// Hint only the small, unavoidable static imports of this page's entry scripts.
// Do not traverse dynamic imports (search, WebGL, photos or document readers).
const scripts=new Map();
function preloadImports(html) {
  const seen=new Set();
  const hints=[];
  function visit(path,entry=false) {
    const source=scripts.get(path);
    if(!source || seen.has(path) || (!entry && source.length>4096))return;
    seen.add(path);
    if(!entry) hints.push('<link rel="modulepreload" fetchpriority="low" href="'+path+'">');
    for(const {moduleRequest} of parseSync(path,source).module.staticImports) {
      if(moduleRequest.value.startsWith('./'))
        visit(posix.join(posix.dirname(path),moduleRequest.value));
    }
  }
  for(const [,path] of html.matchAll(/<script type="module" src="(\/_astro\/[\w.-]+\.js)"/g))visit(path,true);
  return html.replace('</head>',hints.join('')+'</head>');
}
const files=(await fs.readdir('dist/client',{recursive:true})).map(file=>'/'+file.replaceAll('\\','/'));
files.sort((a,b)=>Number(a.endsWith('.html'))-Number(b.endsWith('.html')) || a.localeCompare(b));
let packed=0, raw=0, brBytes=0;
for(const key of files) {
  const ext=extname(key);
  if(!(textTypes[ext] || binaryTypes[ext]) || key.includes('/.') || key.startsWith('/documents/') && ext!=='.webp') continue;
  let data=await fs.readFile('dist/client'+key);
  if(data.length>1500000) continue;
  if(ext==='.js' && key.startsWith('/_astro/')) scripts.set(key,data.toString());
  if(ext==='.html'){
    const html=data.toString().replace(/\/(?:fonts|media|images|study)\/[\w.-]+\.(?:avif|webp|png|woff2)(?=["'\s),])/g,
      path=>versions.get(path) || path);
    data=Buffer.from(preloadImports(html));
    await fs.writeFile('dist/client'+key,data);
  }
  const type=textTypes[ext] ? textTypes[ext]+'; charset=utf-8' : binaryTypes[ext];
  const id=createHash('sha256').update(data).digest('hex').slice(0,24);
  const item={key,type,id};
  // Document scans have their own freshness policy and client-side srcsets.
  if ((key.startsWith('/media/') && !/^\/media\/(production|business|artwork)-sm\.avif$/.test(key)) ||
      key==='/study/foil.webp' || ext==='.woff2' || /^\/images\/(clouds(-medium)?|inscription|cellar(-portrait|-medium)?)\.webp$/.test(key)) {
    item.version='?v='+id;
    versions.set(key,key+item.version);
  }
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

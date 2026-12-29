import http from 'node:http';
import { readFile } from 'node:fs/promises';

// Let Astro keep its API, error handling, redirects and range semantics.
process.env.ASTRO_NODE_AUTOSTART='disabled';
const { handler }=await import('./dist/server/entry.mjs');
const cache=new Map();
const root=new URL('./dist/',import.meta.url);
const manifest=JSON.parse(await readFile(new URL('static-cache/manifest.json',root),'utf8'));
const maxBytes=24*1024*1024;
const immutable='public, max-age=31536000, immutable';
const publicPages=new Set(['/index.html','/product/index.html','/craft/index.html','/about/index.html']);
function cachePolicy(key){
  if(key.startsWith('/_astro/'))return immutable;
  if(publicPages.has(key))return 'public, max-age=60, must-revalidate';
  if(key.startsWith('/documents/') || /^\/media\/(production|business|artwork)-sm\.avif$/.test(key) ||
      /\.(html|txt|xml)$/.test(key))return 'no-cache';
  return 'public, max-age=3600, must-revalidate';
}
let used=0;
for (const {key,type,id,compressed,version} of manifest) {
  const asset={
    type,version,policy:cachePolicy(key),
    etag:'W/"'+id+'"',
    data:await readFile(new URL('client'+key,root)),
  };
  if(compressed) {
    [asset.br,asset.gzip]=await Promise.all(['br','gz'].map(ext=>readFile(new URL('static-cache/'+id+'.'+ext,root))));
  }
  const size=asset.data.length+(asset.br?.length||0)+(asset.gzip?.length||0);
  if(used+size>maxBytes) continue;
  used+=size;
  cache.set(key,asset);
  if(key.endsWith('/index.html')) cache.set(key.slice(0,-11)||'/',asset);
}

// Prefer Brotli on equal weights, respect explicit exclusions and intermediaries.
function encoding(header) {
  if (!header) return 'identity';
  let br, gzip, identity, any;
  for(const part of header.toLowerCase().split(',')){
    const [token,param]=part.trim().split(/\s*;\s*/);
    const q=param?Number(param.replace(/^q\s*=\s*/,'')):1;
    if(!(q>=0 && q<=1)) continue;
    if(token==='br') br=q;
    if(token==='gzip') gzip=q;
    if(token==='identity') identity=q;
    if(token==='*') any=q;
  }
  br??=any??0;
  gzip??=any??0;
  if(br>0 && br>=gzip && br>=(identity??0))return 'br';
  if(gzip>0 && gzip>=(identity??0))return 'gzip';
  return identity===0 || identity===undefined && any===0 ? null : 'identity';
}
const server=http.createServer((req,res)=>{
  const url=req.url || '/';
  const query=url.indexOf('?');
  const asset=cache.get(query<0?url:url.slice(0,query));
  if(!asset || (req.method!=='GET' && req.method!=='HEAD') || req.headers.range){
    if(url.startsWith('/documents/'))res.setHeader('Cache-Control','no-cache');
    return handler(req,res);
  }
  const format=asset.br?encoding(req.headers['accept-encoding']):'identity';
  if(asset.br)res.setHeader('Vary','Accept-Encoding');
  if(!format){res.writeHead(406);return res.end()}
  // Superseded or unrecognised versions must not pin today's bytes under an old ID.
  const policy=asset.version && query>=0
    ? (url.slice(query)===asset.version ? immutable : 'no-cache')
    : asset.policy;
  res.setHeader('Cache-Control',policy);
  res.setHeader('ETag',asset.etag);
  const match=req.headers['if-none-match'];
  if(match && (match==='*'||match.split(',').some(value=>value.trim().replace(/^W\//,'')===asset.etag.slice(2)))){
    res.writeHead(304);
    return res.end();
  }
  const body=format==='identity'?asset.data:asset[format];
  if(format!=='identity')res.setHeader('Content-Encoding',format);
  res.setHeader('Content-Type',asset.type);
  res.setHeader('Content-Length',body.length);
  res.end(req.method==='HEAD'?undefined:body);
});
const port=Number(process.env.PORT||4321), host=process.env.HOST||'127.0.0.1';
server.listen(port,host,()=>console.log('Ready at http://'+host+':'+port+' ('+cache.size+' cached paths)'));
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>server.close(()=>process.exit(0)));

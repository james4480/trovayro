import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {suggestProducts} from './assistant-api.mjs';
import {lookupProduct} from './product-lookup.mjs';
const root=fileURLToPath(new URL('../dist/',import.meta.url)),port=Number(process.env.PORT||4173);
const catalog=JSON.parse(await fs.readFile(new URL('../data/catalog.research.json',import.meta.url),'utf8'));
const key=process.env.OPENAI_API_KEY,model=process.env.OPENAI_MODEL;
const limit=Math.max(0,Math.min(100,Number(process.env.AI_CALL_LIMIT||10)||0));
let calls=0;const json=(res,status,obj)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(obj));};
const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.xml':'application/xml','.txt':'text/plain','.webp':'image/webp'};
http.createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname==='/api/product-lookup'){
   if(req.method==='GET')return json(res,200,{enabled:!!process.env.APPROVED_PRODUCT_LOOKUP_HOSTS});
   if(req.method!=='POST')return json(res,405,{error:'Method unavailable'});
   if(req.headers.origin&&req.headers.origin!=='http://'+req.headers.host||!String(req.headers['content-type']).startsWith('application/json'))return json(res,403,{error:'Same-origin JSON request required'});
   let body='';for await(const chunk of req){body+=chunk;if(body.length>4096)return json(res,413,{error:'Request too large'});}
   try{const {url:productURL}=JSON.parse(body);if(typeof productURL!=='string'||productURL.length>2048)return json(res,400,{error:'Invalid product URL'});const approvedHosts=(process.env.APPROVED_PRODUCT_LOOKUP_HOSTS||'').split(',').map(x=>x.trim()).filter(Boolean);return json(res,200,await lookupProduct(productURL,{approvedHosts}));}catch{return json(res,502,{offer:null,reason:'Retailer lookup unavailable; enter price manually.'});}
  }
  if(url.pathname==='/api/assistant'){
   if(req.method==='GET')return json(res,200,{enabled:!!key&&!!model&&calls<limit});
   if(req.method!=='POST')return json(res,405,{error:'Method unavailable'});
   if(!key||!model||calls>=limit)return json(res,503,{error:'AI is not enabled or session quota reached'});
   // Local development only. Do not expose an unauthenticated paid API.
   if(req.headers.origin&&req.headers.origin!=='http://'+req.headers.host||!String(req.headers['content-type']).startsWith('application/json'))return json(res,403,{error:'Same-origin JSON request required'});
   let body='';for await(const chunk of req){body+=chunk;if(body.length>4096){return json(res,413,{error:'Request too large'});}}
   const {query}=JSON.parse(body);if(typeof query!=='string'||query.length>400||query.trim().length<2)return json(res,400,{error:'Invalid query'});
   ++calls;try{return json(res,200,{ids:await suggestProducts({query,catalog,key,model})});}catch{return json(res,502,{error:'AI unavailable; use catalogue search'});}
  }
  let target=path.resolve(root,'.'+decodeURIComponent(url.pathname));if(target!==path.resolve(root)&&!target.startsWith(path.resolve(root)+path.sep))throw Error('Invalid path');
  if((await fs.stat(target)).isDirectory())target=path.join(target,'index.html');
  const data=await fs.readFile(target);res.writeHead(200,{'Content-Type':types[path.extname(target)]||'application/octet-stream','X-Robots-Tag':'noindex, follow'});res.end(data);
 }catch{res.writeHead(404,{'Content-Type':'text/plain'});res.end('Not found');}
}).listen(port,'127.0.0.1',()=>console.log('Trovayro local preview: http://127.0.0.1:'+port));

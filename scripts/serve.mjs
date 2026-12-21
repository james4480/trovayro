import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {suggestProducts} from './assistant-api.mjs';
import {discoverExactLink} from './discovery.mjs';
import {couponEstimate,aggregateReviews} from '../src/pricing-reviews.mjs';
import {calculateLandedCost} from '../src/landed-cost.mjs';
import {makeSearchService} from './search-service.mjs';
import {lookupProduct} from './product-lookup.mjs';
const root=fileURLToPath(new URL('../dist/',import.meta.url)),port=Number(process.env.PORT||4173);
const catalog=JSON.parse(await fs.readFile(new URL('../data/catalog.research.json',import.meta.url),'utf8'));
const key=process.env.OPENAI_API_KEY,model=process.env.OPENAI_MODEL;
const limit=Math.max(0,Math.min(100,Number(process.env.AI_CALL_LIMIT||10)||0));
const discovery=makeSearchService();
let calls=0;const json=(res,status,obj)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(obj));};
const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.xml':'application/xml','.txt':'text/plain','.webp':'image/webp'};
http.createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://localhost');
  if(['/api/coupon','/api/reviews/aggregate','/api/landed-cost'].includes(url.pathname)){
   if(req.method!=='POST')return json(res,405,{error:'Method unavailable'});
   if((req.headers.origin&&req.headers.origin!=='http://'+req.headers.host)||!String(req.headers['content-type']).startsWith('application/json'))return json(res,403,{error:'Same-origin JSON request required'});
   let body='';for await(const chunk of req){body+=chunk;if(body.length>32768)return json(res,413,{error:'Request too large'});}
   try{const input=JSON.parse(body);
    if(url.pathname==='/api/coupon')return json(res,200,couponEstimate(input.offer,input.coupon));
    if(url.pathname==='/api/reviews/aggregate'){if(!Array.isArray(input.records)||input.records.length>100)throw Error('Provide up to 100 product review records.');return json(res,200,aggregateReviews(input.records));}
    return json(res,200,calculateLandedCost({...input,shippingConfirmed:false,checkoutConfirmed:false,feesConfirmed:false}));
   }catch{return json(res,400,{error:'Invalid calculation input'});}
  }
  if(url.pathname==='/api/search'){
   if(req.method==='GET')return json(res,200,discovery.capabilities());
   if(req.method!=='POST')return json(res,405,{error:'Method unavailable'});
   if((req.headers.origin&&req.headers.origin!=='http://'+req.headers.host)||!String(req.headers['content-type']).startsWith('application/json'))return json(res,403,{error:'Same-origin JSON request required'});
   let body='';for await(const chunk of req){body+=chunk;if(body.length>4096)return json(res,413,{error:'Request too large'});}
   let input;try{input=JSON.parse(body);}catch{return json(res,400,{error:'Invalid request'});}
   try{return json(res,200,await discovery.search(input));}catch(e){return json(res,e.status||400,{error:e.message});}
  }
  if(url.pathname==='/api/product-lookup'){
   if(req.method==='GET')return json(res,200,{enabled:!!process.env.APPROVED_PRODUCT_LOOKUP_HOSTS||discovery.capabilities().providers.includes('ai')});
   if(req.method!=='POST')return json(res,405,{error:'Method unavailable'});
   if(req.headers.origin&&req.headers.origin!=='http://'+req.headers.host||!String(req.headers['content-type']).startsWith('application/json'))return json(res,403,{error:'Same-origin JSON request required'});
   let body='';for await(const chunk of req){body+=chunk;if(body.length>4096)return json(res,413,{error:'Request too large'});}
   try{const {url:productURL}=JSON.parse(body);if(typeof productURL!=='string'||productURL.length>2048)return json(res,400,{error:'Invalid product URL'});const approvedHosts=(process.env.APPROVED_PRODUCT_LOOKUP_HOSTS||'').split(',').map(x=>x.trim()).filter(Boolean);const direct=await lookupProduct(productURL,{approvedHosts});if(direct.offer||!discovery.capabilities().providers.includes('ai'))return json(res,200,direct);return json(res,200,await discoverExactLink(productURL,discovery));}catch{return json(res,502,{offer:null,reason:'Retailer lookup unavailable; enter price manually.'});}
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

import {canonicalProductURL} from '../src/import-core.mjs';
const currencies=new Set(['EUR','CHF','GBP','USD']);
function isProduct(x){return x&&[].concat(x['@type']??[]).some(t=>String(t).split('/').at(-1)==='Product');}
function allProducts(x,found=[]){
 if(!x||typeof x!=='object')return found;
 if(Array.isArray(x)){for(const v of x)allProducts(v,found);return found;}
 if(isProduct(x))found.push(x);
 if(x['@graph'])allProducts(x['@graph'],found);
 return found;
}
export function parseStructuredOffer(html){
 const products=[];
 for(const m of html.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script\s*>/gi)){
  try{allProducts(JSON.parse(m[1]),products);}catch{}
 }
 // Do not select arbitrary variant, AggregateOffer or range.
 if(products.length!==1)return null;
 const p=products[0],offers=[].concat(p.offers??[]);
 if(offers.length!==1)return null;
 const o=offers[0],types=[].concat(o['@type']??[]);
 if(!types.some(t=>String(t).split('/').at(-1)==='Offer'))return null;
 if(o.itemCondition&&String(o.itemCondition).split('/').at(-1)!=='NewCondition')return null;
 if(o.availability&&['OutOfStock','Discontinued','SoldOut','PreOrder','BackOrder'].includes(String(o.availability).split('/').at(-1)))return null;
 const raw=String(o.price??'');
 if(!/^\d+(?:\.\d{1,2})?$/.test(raw)||!currencies.has(o.priceCurrency)||!p.name||Number(raw)<=0||Number(raw)>1e7)return null;
 return {name:String(p.name).slice(0,200),price:Number(raw),currency:o.priceCurrency,shipping:null,source:'merchant Product/Offer structured data; verify checkout'};
}
export async function lookupProduct(raw,{approvedHosts=[],fetcher=fetch}={}){
 const key=canonicalProductURL(raw);const original=new URL(raw);
 const host=new URL(key).hostname;
 if(!approvedHosts.includes(host))return {offer:null,reason:'Merchant is not approved for automated retrieval.'};
 // Never accept credentials, tracking/personal query strings, arbitrary host, or redirects.
 if(original.search||original.port)return {offer:null,reason:'Use a clean approved product URL with no query string.'};
 const response=await fetcher(original.href,{redirect:'error',headers:{Accept:'text/html','User-Agent':'Trovayro-ProductLookup/0.3'},signal:AbortSignal.timeout(7000)});
 if(!response.ok||!response.headers.get('content-type')?.includes('text/html'))return {offer:null,reason:'Merchant response unavailable.'};
 const reader=response.body.getReader(),chunks=[];let bytes=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>1_500_000)return {offer:null,reason:'Merchant page too large.'};chunks.push(value);}}finally{await reader.cancel().catch(()=>{});}
 const offer=parseStructuredOffer(Buffer.concat(chunks).toString('utf8'));
 return {offer,reason:offer?null:'No unique structured new-product offer available.'};
}

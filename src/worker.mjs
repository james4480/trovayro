// Trovayro Cloudflare API. Calculation and catalogue routes are public reads;
// live discovery is a separately authenticated, capped private beta.
import {couponEstimate,aggregateReviews} from './pricing-reviews.mjs';
import {getCatalogue,getProduct,catalogueStatus} from './catalogue-api.mjs';
import {calculateLandedCost} from './landed-cost.mjs';
import {betaCapabilities,betaAccess,betaSearch,betaDiagnostics} from './beta-search.mjs';

export const API_VERSION='0.7.3';
const siteOrigin='https://james4480.github.io';
const allowedOrigins=new Set([siteOrigin]);
const maximumBody=32768;
const paths=['/api/coupon','/api/reviews/aggregate','/api/landed-cost'];


function response(body,status,origin,extra={}){
 const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow','Vary':'Origin',...extra};
 if(allowedOrigins.has(origin))headers['Access-Control-Allow-Origin']=origin;
 return new Response(body===null?null:JSON.stringify(body),{status,headers});
}
function fail(message,status=400){return Object.assign(new Error(message),{status});}
async function readJSON(request){
 if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))throw fail('Use application/json.',415);
 const length=request.headers.get('content-length');
 if(length!==null&&Number(length)>maximumBody)throw fail('Request too large.',413);
 if(!request.body)throw fail('JSON body required.');
 const reader=request.body.getReader();const chunks=[];let bytes=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>maximumBody){await reader.cancel();throw fail('Request too large.',413);}chunks.push(value);}}
 finally{reader.releaseLock();}
 const data=new Uint8Array(bytes);let offset=0;for(const chunk of chunks){data.set(chunk,offset);offset+=chunk.byteLength;}
 let input;try{input=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(data));}catch{throw fail('Invalid JSON.');}
 if(!input||typeof input!=='object'||Array.isArray(input))throw fail('JSON object required.');
 return input;
}
function bounded(value,limit=1e9){if(value!=null&&(typeof value!=='number'||!Number.isFinite(value)||value<0||value>limit))throw fail('Numeric input out of range.');}
function discount(input){
 if(!input.offer||!input.coupon)throw fail('Provide offer and coupon.');
 for(const key of ['price','shipping'])bounded(input.offer[key]);
 for(const key of ['value','minSpend','cap'])bounded(input.coupon[key]);
 return {...couponEstimate(input.offer,input.coupon),evidence:'User-supplied inputs; checkout and eligibility not verified.'};
}
function reviews(input){
 if(!Array.isArray(input.records)||input.records.length>100)throw fail('Provide up to 100 product review records.');
 // Only bounded, validated source fields are returned. This is aggregation,
 // not verification or retailer-review scraping.
 const records=input.records.filter(r=>r&&typeof r.group==='string'&&r.group.length>0&&r.group.length<=200&&Number.isSafeInteger(r.count)&&r.count>0&&r.count<=10000000&&typeof r.observed==='string'&&r.observed.length<=40)
 .map(({group,scope,count,rating,observed,retailer})=>({group,scope,count,rating,observed,retailer:typeof retailer==='string'?retailer.slice(0,200):undefined}));
 return {...aggregateReviews(records),evidence:'User-supplied review data; common review pools are de-duplicated, not independently verified.'};
}
function landed(input){
 for(const key of ['item','foreignVAT','shipping','clearance','duty','domestic','fxFee'])bounded(input[key]);
 for(const key of ['paymentFX','customsFX'])bounded(input[key],10000);
 return {...calculateLandedCost({...input,shippingConfirmed:false,feesConfirmed:false,checkoutConfirmed:false}),evidence:'Estimate from user-supplied assumptions; not a tax ruling or delivered-price quote.'};
}
export async function handleRequest(request,env={}){
 const url=new URL(request.url),origin=request.headers.get('origin');
 // Browser CORS limits site integration to the project's current origin;
 // these deterministic public APIs are still callable by non-browser clients.
 if(origin&&!allowedOrigins.has(origin))return response({error:'Origin not allowed.'},403,origin);
 if(url.search)return response({error:'Use a JSON body, not query-string parameters.'},400,origin);
 if(request.method==='OPTIONS'){
  if(!origin)return response({error:'Origin required.'},400,origin);
  return response(null,204,origin,{'Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type, Authorization','Access-Control-Max-Age':'3600'});
 }
 try{
  const route=url.pathname;
  // Cloudflare sets this header at the edge. Ignore caller-provided X-Forwarded-For.
  const clientId=request.headers.get('CF-Connecting-IP')||'unknown';
  if(request.method==='GET'){
   if(route==='/'||route==='/api/health'){const c=await betaCapabilities(env);return response({status:'ok',service:'Trovayro API',version:API_VERSION,mode:c.mode,liveDiscovery:c.enabled,catalogue:!!env.CATALOGUE,availableCalculations:paths,site:siteOrigin+'/trovayro/'},200,origin);}
   if(route==='/api/search')return response({...await betaCapabilities(env),catalogue:!!env.CATALOGUE},200,origin);
   if(route==='/api/catalog'||route==='/api/catalog/status'||route.startsWith('/api/catalog/products/')){
    if(!env.CATALOGUE)return response({error:'Catalogue unavailable.'},503,origin);
    try{const data=route==='/api/catalog'?await getCatalogue(env.CATALOGUE):route==='/api/catalog/status'?await catalogueStatus(env.CATALOGUE):await getProduct(env.CATALOGUE,route.slice('/api/catalog/products/'.length));return response(data,200,origin);}catch(e){return response({error:e.status?e.message:'Catalogue temporarily unavailable.'},e.status||503,origin);}
   }
   if(route==='/api/product-lookup'||route==='/api/assistant')return response({enabled:false,reason:'Live provider not configured.'},200,origin);
   if(paths.includes(route))return response({error:'Use POST with JSON.'},405,origin,{Allow:'POST, OPTIONS'});
   return response({error:'Route not found.'},404,origin);
  }
  if(request.method!=='POST')return response({error:'Method not allowed.'},405,origin,{Allow:'GET, POST, OPTIONS'});
  if(route==='/api/search/diagnostics')return response(await betaDiagnostics(env,request.headers.get('authorization'),{clientId}),200,origin);
  if(route==='/api/search/access')return response(await betaAccess(env,request.headers.get('authorization'),Date.now,clientId),200,origin);
  if(route==='/api/search'){
   const input=await readJSON(request);
   return response(await betaSearch(env,request.headers.get('authorization'),input,{clientId}),200,origin);
  }
  if(['/api/product-lookup','/api/assistant'].includes(route))return response({error:'Live product URL lookup is disabled. No external provider was called.',mode:'credential-free'},503,origin);
  if(route==='/api/catalog/search'){
   if(!env.CATALOGUE)return response({error:'Catalogue unavailable.'},503,origin);
   const input=await readJSON(request);try{return response(await getCatalogue(env.CATALOGUE,input),200,origin);}catch(e){return response({error:e.status?e.message:'Catalogue temporarily unavailable.'},e.status||503,origin);}
  }
  if(!paths.includes(route))return response({error:'Route not found.'},404,origin);
  const input=await readJSON(request);
  const result=route==='/api/coupon'?discount(input):route==='/api/reviews/aggregate'?reviews(input):landed(input);
  return response(result,200,origin);
 }catch(error){
  return response({error:error.status?error.message:'Invalid calculation input.',...(error.status===502&&error.reason?{reason:error.reason}:{})},error.status||400,origin);
 }
}
export default {fetch:handleRequest};

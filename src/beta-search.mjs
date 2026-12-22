// Private search pilot. No API key in the browser. One atomic global lease,
// hard non-renewing request quota, and short-lived hashed-query cache.
import {timingSafeEqual} from 'node:crypto';
import {parseSearch,searchAI,rankDiscovery} from './discovery.mjs';
export const BETA_MODEL='gpt-6-luna';
export const BETA_TOOLS=4;
export const BETA_OUTPUT=7000;
const CACHE_TTL=15*60*1000,LEASE_TTL=120*1000,ESTIMATE_CAP_MICROS=20_000_000;
const err=(message,status)=>Object.assign(Error(message),{status});
const first=async(db,sql,args=[])=>{const stmt=db.prepare(sql);const r=await(args.length?stmt.bind(...args):stmt).all();return r.results[0]||null;};
const run=async(db,sql,args=[])=>{const st=db.prepare(sql);return (args.length?st.bind(...args):st).run();};
const digest=async value=>new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)));
const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
const dayOf=t=>new Date(t).toISOString().slice(0,10);
const tokenConfigured=env=>typeof env.TROVAYRO_BETA_TOKEN==='string'&&/^tvb_[A-Za-z0-9_-]{24,128}$/.test(env.TROVAYRO_BETA_TOKEN);
const providerConfigured=env=>typeof env.OPENAI_API_KEY==='string'&&env.OPENAI_API_KEY.trim().length>=20;
const configuration=env=>!!env.CATALOGUE&&providerConfigured(env)&&tokenConfigured(env);
async function budget(db){return first(db,"SELECT * FROM search_beta_budget WHERE id='pilot'");}
function status(b,now){return {remaining:Math.max(0,b.max_calls-b.used),dailyRemaining:Math.max(0,b.max_daily-(b.day_key===dayOf(now)?b.day_used:0)),maxCalls:b.max_calls,maxDaily:b.max_daily,estimatedUSD:Math.round(b.est_usd_micros/10000)/100,model:BETA_MODEL,estimatedLimitUSD:ESTIMATE_CAP_MICROS/1e6,busy:b.active_until>now,estimatedLimitReached:b.est_usd_micros>=ESTIMATE_CAP_MICROS};}
export async function betaCapabilities(env){
 const disabled={hosted:true,enabled:false,requiresBetaToken:true,accessAvailable:tokenConfigured(env),providers:[],remaining:0,mode:'credential-free',reason:'Private live search is unavailable.'};
 if(!configuration(env))return disabled;
 try{const b=await budget(env.CATALOGUE);if(!b||b.enabled!==1)return disabled;return {hosted:true,enabled:true,requiresBetaToken:true,accessAvailable:true,providers:['OpenAI web search'],mode:'private-beta',model:BETA_MODEL};}catch{return disabled;}
}
async function authenticateToken(env,header){
 if(!tokenConfigured(env))throw err('Private beta access is unavailable.',503);
 const token=typeof header==='string'&&header.startsWith('Bearer ')?header.slice(7):'';
 if(!/^tvb_[A-Za-z0-9_-]{24,128}$/.test(token))throw err('Private beta access code required.',401);
 const [a,b]=await Promise.all([digest(token),digest(env.TROVAYRO_BETA_TOKEN)]);
 if(!timingSafeEqual(a,b))throw err('Invalid private beta access code.',401);
}
async function authenticate(env,header){
 if(!configuration(env))throw err('Live discovery is not configured. No provider was called.',503);
 await authenticateToken(env,header);
 const control=await budget(env.CATALOGUE);
 if(!control||control.enabled!==1)throw err('Private beta is paused.',503);
 return control;
}
export async function betaAccess(env,header,clock=Date.now){
 // Readiness check authenticates first and never calls the provider.
 // The operator can unlock diagnostics even if the API key is missing.
 await authenticateToken(env,header);
 const base={ok:true,ready:false,model:BETA_MODEL};
 if(!env.CATALOGUE)return {...base,reason:'catalogue-unavailable'};
 let b;try{b=await budget(env.CATALOGUE);}catch{return {...base,reason:'catalogue-unavailable'};}
 if(!b)return {...base,reason:'pilot-not-initialized'};
 const quota=status(b,clock());
 if(b.enabled!==1)return {...base,...quota,reason:'pilot-paused'};
 if(!providerConfigured(env))return {...base,...quota,reason:'provider-not-configured'};
 return {...base,...quota,ready:true,reason:null};
}
async function getCache(db,key,now){
 const row=await first(db,'SELECT payload FROM search_beta_cache WHERE cache_key=? AND expires_at>?',[key,now]);
 if(!row)return null;
 try{const p=JSON.parse(row.payload);return p.mode==='dynamic-discovery'&&Array.isArray(p.products)?{...p,cached:true}:null;}catch{return null;}
}
// Prices: standard Luna, December 2026. Estimate from observed API token/tool
// counts; not an invoice or a guaranteed currency cap. Missing telemetry
// reserves USD 0.20 rather than undercounting. If price changes, pause pilot.
export function estimatedMicros(usage){
 if(!usage||!Number.isSafeInteger(usage.inputTokens)||usage.inputTokens<0||!Number.isSafeInteger(usage.outputTokens)||usage.outputTokens<0||!Number.isInteger(usage.webCalls)||usage.webCalls<0)return 200_000;
 return Math.ceil(usage.inputTokens*0.1+usage.outputTokens*0.5+usage.webCalls*10_000);
}
export async function betaSearch(env,header,input,{clock=Date.now,fetcher=fetch}={}){
 await authenticate(env,header);
 let parsed;try{parsed=parseSearch(input);}catch{throw err('Enter a product query between 2 and 400 characters.',400);}
 // No raw query, token or API key is written to storage/logging. The cache
 // stores sourced product results, not query text, and is private to beta.
 const key=hex(await digest(JSON.stringify([BETA_MODEL,parsed.query.toLowerCase().replace(/\s+/g,' ').trim(),parsed.locale])));
 const db=env.CATALOGUE,now=clock();
 const cached=await getCache(db,key,now);if(cached)return cached;
 const id=crypto.randomUUID(),day=dayOf(now);
 // The write condition is evaluated atomically on D1. Separate execution
 // across isolates cannot overspend the request cap or start parallel calls.
 const reserve=await first(db,`UPDATE search_beta_budget SET used=used+1,
  day_used=CASE WHEN day_key=? THEN day_used+1 ELSE 1 END,day_key=?,
  active_id=?,active_until=?
  WHERE id='pilot' AND enabled=1 AND used<max_calls
  AND (day_key<>? OR day_used<max_daily)
  AND est_usd_micros<? AND active_until<=?
  AND NOT EXISTS(SELECT 1 FROM search_beta_cache WHERE cache_key=? AND expires_at>?)
  RETURNING used`,[day,day,id,now+LEASE_TTL,day,ESTIMATE_CAP_MICROS,now,key,now]);
 if(!reserve){const hit=await getCache(db,key,clock());if(hit)return hit;throw err('Private beta is busy or its search limit has been reached. Try later or use saved results.',429);}
 // Reserve before provider call. Failures also consume a unit, no retry/refund.
 let usage=null, outcome='failed',called=false;
 try{
  await run(db,"INSERT INTO search_beta_usage(request_id,created_at,status) VALUES(?,?,'reserved')",[id,new Date(now).toISOString()]);
  // Remove expired payloads, not quota or usage records. No steady growth:
  // at most 100 fresh attempts in this non-renewing trial.
  await run(db,'DELETE FROM search_beta_cache WHERE expires_at<=?',[now]);
  called=true;
  const result=await searchAI(parsed,{key:env.OPENAI_API_KEY,model:BETA_MODEL,fetcher,now:new Date(now).toISOString(),withUsage:true,maxToolCalls:BETA_TOOLS,maxOutputTokens:BETA_OUTPUT});
  usage=result.usage;
  const products=rankDiscovery(result.products,parsed);
  const response={mode:'dynamic-discovery',locale:parsed.locale,budget:parsed.budget,asOf:new Date(now).toISOString(),providers:['OpenAI web search'],unavailable:[],products,cached:false};
  await run(db,'INSERT INTO search_beta_cache(cache_key,expires_at,payload) VALUES(?,?,?) ON CONFLICT(cache_key) DO UPDATE SET expires_at=excluded.expires_at,payload=excluded.payload',[key,clock()+CACHE_TTL,JSON.stringify(response)]);
  outcome='success';return response;
 }catch{throw err('Live discovery failed or returned unusable evidence. No new prices were invented.',502);}
 finally{
  const cost=called?estimatedMicros(usage):0;
  // Persist usage before releasing the lease; if storage fails, leave the
  // reservation consumed. Never retry provider calls or magically refund.
  try{await run(db,'UPDATE search_beta_usage SET status=?,input_tokens=?,output_tokens=?,search_calls=?,est_usd_micros=? WHERE request_id=?',[outcome,usage?.inputTokens??null,usage?.outputTokens??null,usage?.webCalls??null,cost,id]);
   await run(db,"UPDATE search_beta_budget SET est_usd_micros=est_usd_micros+?,active_until=CASE WHEN active_id=? THEN 0 ELSE active_until END,active_id=CASE WHEN active_id=? THEN NULL ELSE active_id END WHERE id='pilot'",[cost,id,id]);
  }catch{/* Lease expires; reservation remains consumed. */}
 }
}

// Private search pilot. No API key in the browser. One atomic global lease,
// hard non-renewing request quota, and short-lived hashed-query cache.
import {timingSafeEqual} from 'node:crypto';
import {parseSearch,searchAI,rankDiscovery,checkAIConnection} from './discovery.mjs';
export const BETA_MODEL='gpt-6-luna';
export const BETA_TOOLS=4;
export const BETA_OUTPUT=7000;
const CACHE_TTL=15*60*1000,LEASE_TTL=120*1000,ESTIMATE_CAP_MICROS=20_000_000;
export const AUTH_WINDOW=15*60*1000,AUTH_CLIENT_MAX=5,AUTH_GLOBAL_MAX=100;
const err=(message,status)=>Object.assign(Error(message),{status});
const first=async(db,sql,args=[])=>{const stmt=db.prepare(sql);const r=await(args.length?stmt.bind(...args):stmt).all();return r.results[0]||null;};
const run=async(db,sql,args=[])=>{const st=db.prepare(sql);return (args.length?st.bind(...args):st).run();};
const digest=async value=>new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)));
const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
const dayOf=t=>new Date(t).toISOString().slice(0,10);
// Printable ASCII, without whitespace; accepts the previous 132-char
// prefixed credentials as well as shorter passwords and punctuation.
export const validBetaPassword=value=>typeof value==='string'&&/^[!-~]{12,132}$/.test(value);
const tokenConfigured=env=>validBetaPassword(env.TROVAYRO_BETA_TOKEN);
const providerConfigured=env=>typeof env.OPENAI_API_KEY==='string'&&env.OPENAI_API_KEY.trim().length>=20;
const configuration=env=>!!env.CATALOGUE&&providerConfigured(env)&&tokenConfigured(env);
async function budget(db){return first(db,"SELECT * FROM search_beta_budget WHERE id='pilot'");}
function status(b,now){return {remaining:Math.max(0,b.max_calls-b.used),dailyRemaining:Math.max(0,b.max_daily-(b.day_key===dayOf(now)?b.day_used:0)),maxCalls:b.max_calls,maxDaily:b.max_daily,estimatedUSD:Math.round(b.est_usd_micros/10000)/100,model:BETA_MODEL,estimatedLimitUSD:ESTIMATE_CAP_MICROS/1e6,busy:b.active_until>now,estimatedLimitReached:b.est_usd_micros>=ESTIMATE_CAP_MICROS};}
export async function betaCapabilities(env){
 const disabled={hosted:true,enabled:false,requiresBetaToken:true,accessAvailable:tokenConfigured(env),providers:[],remaining:0,mode:'credential-free',reason:'Private live search is unavailable.'};
 if(!configuration(env))return disabled;
 try{await first(env.CATALOGUE,'SELECT bucket FROM search_beta_auth_limits LIMIT 1');if(!await first(env.CATALOGUE,"SELECT id FROM search_beta_auth_config WHERE id='pilot'"))return disabled;const b=await budget(env.CATALOGUE);if(!b||b.enabled!==1)return disabled;return {hosted:true,enabled:true,requiresBetaToken:true,accessAvailable:true,providers:['OpenAI web search'],mode:'private-beta',model:BETA_MODEL};}catch{return disabled;}
}
function readPassword(header){
 if(typeof header!=='string')return '';
 // New clients encode passwords to keep arbitrary ASCII punctuation out of
 // the Authorization token grammar. Legacy prefixed Bearer clients work.
 if(header.startsWith('Trovayro ')){
  const payload=header.slice(9);
  if(!/^[A-Za-z0-9_-]{16,176}$/.test(payload))return '';
  try{return atob(payload.replace(/-/g,'+').replace(/_/g,'/'));}catch{return '';}
 }
 if(header.startsWith('Bearer '))return header.slice(7);
 return '';
}
async function clientBucket(secret,clientId){
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const message='trovayro-auth-ip:'+String(clientId||'unknown').slice(0,128);
 return 'ip:'+hex(new Uint8Array(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(message))));
}
async function reserveCheck(db,bucket,limit,now){
 return first(db,`INSERT INTO search_beta_auth_limits(bucket,attempts,expires_at) VALUES(?,1,?)
 ON CONFLICT(bucket) DO UPDATE SET attempts=CASE WHEN expires_at<=? THEN 1 ELSE attempts+1 END,
 expires_at=CASE WHEN expires_at<=? THEN excluded.expires_at ELSE expires_at END
 WHERE expires_at<=? OR attempts<? RETURNING expires_at`,[bucket,now+AUTH_WINDOW,now,now,now,limit]);
}
async function releaseCheck(db,bucket,expiry){
 // Release only THIS successful check, never erase concurrent failures.
 await run(db,'UPDATE search_beta_auth_limits SET attempts=attempts-1 WHERE bucket=? AND expires_at=? AND attempts>0',[bucket,expiry]);
}
async function authenticateToken(env,header,clock=Date.now,clientId='unknown'){
 if(!tokenConfigured(env)||!env.CATALOGUE)throw err('Private beta access is unavailable.',503);
 const db=env.CATALOGUE,now=clock();
 let local,global,bucket;
 try{
  const config=await first(db,"SELECT ip_key FROM search_beta_auth_config WHERE id='pilot'");
  if(!config||!/^[0-9a-f]{64}$/.test(config.ip_key))throw Error('Missing limiter configuration');
  bucket=await clientBucket(config.ip_key,clientId);
  await run(db,'DELETE FROM search_beta_auth_limits WHERE expires_at<=?',[now]);
  // Reserve atomically before checking a guess. Invalid and malformed
  // Authorization headers consume an attempt too; valid checks release theirs.
  local=await reserveCheck(db,bucket,AUTH_CLIENT_MAX,now);
  if(local)global=await reserveCheck(db,'global',AUTH_GLOBAL_MAX,now);
 }catch{throw err('Private beta access is unavailable.',503);}
 if(!local||!global)throw err('Too many beta access attempts. Wait 15 minutes before trying again.',429);
 const token=readPassword(header);
 if(!validBetaPassword(token))throw err('Invalid beta access code.',401);
 const [a,b]=await Promise.all([digest(token),digest(env.TROVAYRO_BETA_TOKEN)]);
 if(!timingSafeEqual(a,b))throw err('Invalid beta access code.',401);
 // Do not accept credentials if protection storage has failed.
 try{await releaseCheck(db,bucket,local.expires_at);await releaseCheck(db,'global',global.expires_at);}
 catch{throw err('Private beta access is unavailable.',503);}
}
async function authenticate(env,header,clock,clientId){
 if(!configuration(env))throw err('Live discovery is not configured. No provider was called.',503);
 await authenticateToken(env,header,clock,clientId);
 const control=await budget(env.CATALOGUE);
 if(!control||control.enabled!==1)throw err('Private beta is paused.',503);
 return control;
}
export async function betaAccess(env,header,clock=Date.now,clientId){
 // Readiness check authenticates first and never calls the provider.
 // The operator can unlock diagnostics even if the API key is missing.
 await authenticateToken(env,header,clock,clientId);
 const base={ok:true,ready:false,model:BETA_MODEL};
 let b;try{b=await budget(env.CATALOGUE);}catch{return {...base,reason:'catalogue-unavailable'};}
 if(!b)return {...base,reason:'pilot-not-initialized'};
 const quota=status(b,clock());
 if(b.enabled!==1)return {...base,...quota,reason:'pilot-paused'};
 if(!providerConfigured(env))return {...base,...quota,reason:'provider-not-configured'};
 return {...base,...quota,ready:true,reason:null};
}
export async function betaDiagnostics(env,header,{clock=Date.now,clientId,fetcher=fetch}={}){
 await authenticateToken(env,header,clock,clientId);
 if(!providerConfigured(env))return {ok:false,reason:'provider-not-configured'};
 return checkAIConnection({key:env.OPENAI_API_KEY,model:BETA_MODEL,fetcher});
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
export async function betaSearch(env,header,input,{clock=Date.now,fetcher=fetch,clientId}={}){
 await authenticate(env,header,clock,clientId);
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
 }catch(e){
  if(e.usage)usage=e.usage;
  const reason=['provider-billing','provider-credential','provider-model','provider-permission','provider-rate-limit','provider-request','provider-unavailable','provider-evidence','provider-incomplete'].includes(e.reason)?e.reason:'provider-unavailable';
  throw Object.assign(err('Live discovery failed or returned unusable evidence. No new prices were invented.',502),{reason});
 }
 finally{
  const cost=called?estimatedMicros(usage):0;
  // Persist usage before releasing the lease; if storage fails, leave the
  // reservation consumed. Never retry provider calls or magically refund.
  try{await run(db,'UPDATE search_beta_usage SET status=?,input_tokens=?,output_tokens=?,search_calls=?,est_usd_micros=? WHERE request_id=?',[outcome,usage?.inputTokens??null,usage?.outputTokens??null,usage?.webCalls??null,cost,id]);
   await run(db,"UPDATE search_beta_budget SET est_usd_micros=est_usd_micros+?,active_until=CASE WHEN active_id=? THEN 0 ELSE active_until END,active_id=CASE WHEN active_id=? THEN NULL ELSE active_id END WHERE id='pilot'",[cost,id,id]);
  }catch{/* Lease expires; reservation remains consumed. */}
 }
}

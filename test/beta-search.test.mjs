import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {betaAccess,betaCapabilities,betaSearch,betaDiagnostics,estimatedMicros,BETA_MODEL,validBetaPassword,AUTH_WINDOW,AUTH_CLIENT_MAX,AUTH_GLOBAL_MAX} from '../src/beta-search.mjs';
import {handleRequest} from '../src/worker.mjs';
import {unlockBeta,liveDiscovery,betaAuthorization,diagnoseBeta} from '../src/discovery-client.mjs';
const sqlite=await import('node:sqlite').catch(()=>null);
const token='tvb_test_only_abcdefghijklmnopqrstuvwxyz',header='Bearer '+token,fakeKey='fixture-only-not-a-real-openai-key';
const fixed=Date.parse('2026-12-21T10:00:00Z');
async function fixture(){
 const db=new sqlite.DatabaseSync(':memory:');
 db.exec(await fs.readFile(new URL('../db/002-search-beta.sql',import.meta.url),'utf8'));
 db.exec(await fs.readFile(new URL('../db/003-beta-auth-limits.sql',import.meta.url),'utf8'));
 const adapter={prepare(sql){const s=db.prepare(sql);const wrap=(params=[])=>({async all(){return {results:s.all(...params)}},async run(){return s.run(...params)}});return {...wrap(),bind(...params){return wrap(params)}}}};
 return {db,env:{CATALOGUE:adapter,OPENAI_API_KEY:fakeKey,TROVAYRO_BETA_TOKEN:token}};
}
const fixtureURL='https://fixture-retailer.example.org/pixel';
const reply={status:'completed',usage:{input_tokens:10000,output_tokens:2000},output:[{type:'web_search_call',status:'completed'},{type:'message',content:[{type:'output_text',text:JSON.stringify({products:[{name:'Fixture Pixel',variant:'Black 128 GB',offers:[{merchant:'Fixture',title:'Fixture Pixel',url:fixtureURL,price:500,currency:'CHF',condition:'new',shipping:null}]}]}),annotations:[{type:'url_citation',url:fixtureURL}]}]}]};
function mock(){let calls=0;return {get calls(){return calls},fetcher:async(url,opts)=>{calls++;assert.equal(url,'https://api.openai.com/v1/responses');assert.equal(opts.headers.Authorization,'Bearer '+fakeKey);const body=JSON.parse(opts.body);assert.equal(body.model,BETA_MODEL);assert.equal(body.store,false);assert.equal(body.max_tool_calls,4);assert.equal(body.max_output_tokens,7000);return new Response(JSON.stringify(reply),{headers:{'Content-Type':'application/json'}})}};}
test('fail closed with missing credentials, missing database, invalid beta token or paused control',{skip:!sqlite},async()=>{
 const {db,env}=await fixture(),m=mock();
 assert.equal((await betaCapabilities({})).enabled,false);
 assert.equal((await betaCapabilities({...env,OPENAI_API_KEY:undefined})).enabled,false);
 assert.equal((await betaCapabilities(env)).enabled,true);
 await assert.rejects(betaSearch(env,null,{query:'Pixel'},{fetcher:m.fetcher}),{status:401});
 await assert.rejects(betaSearch(env,'Bearer tvb_wrong_wrong_wrong_wrong_wrong',{query:'Pixel'},{fetcher:m.fetcher}),{status:401});
 assert.equal((await betaAccess(env,header,()=>fixed)).remaining,100);
 db.prepare("UPDATE search_beta_budget SET enabled=0 WHERE id='pilot'").run();
 await assert.rejects(betaSearch(env,header,{query:'Pixel'},{fetcher:m.fetcher}),{status:503});
 assert.equal(m.calls,0);db.close();
});
test('authenticated live search reserves one call, caches without raw query, records usage, never exposes keys',{skip:!sqlite},async()=>{
 const {db,env}=await fixture(),m=mock(),opts={fetcher:m.fetcher,clock:()=>fixed};
 const r=await betaSearch(env,header,{query:'Google Pixel 10 Black',locale:'en'},opts);
 assert.equal(r.products.length,1);assert.equal(r.cached,false);assert.equal(m.calls,1);
 const h=await betaSearch(env,header,{query:'GOOGLE  PIXEL 10 BLACK',locale:'en'},opts);
 assert.equal(h.cached,true);assert.equal(m.calls,1);
 const cache=db.prepare('SELECT * FROM search_beta_cache').get();assert.equal(cache.cache_key.length,64);assert.ok(!cache.payload.includes('Google Pixel 10 Black'));assert.ok(!cache.payload.includes(fakeKey));assert.ok(!cache.payload.includes(token));
 assert.equal((await betaAccess(env,header,()=>fixed)).remaining,99);
 const usage=db.prepare('SELECT * FROM search_beta_usage').get();assert.equal(usage.status,'success');assert.equal(usage.est_usd_micros,12000);
 assert.equal((await betaAccess(env,header,()=>fixed)).dailyRemaining,9);
 await assert.rejects(betaSearch(env,'Bearer wrong',{query:'Google Pixel 10 Black'},opts),{status:401});
 db.close();
});
test('atomic lease rejects concurrent uncached calls and provider failures consume quota',{skip:!sqlite},async()=>{
 const {db,env}=await fixture();let release,started;const entered=new Promise(r=>started=r),hold=new Promise(r=>release=r);let calls=0;
 const fetcher=async()=>{calls++;started();await hold;return new Response(JSON.stringify(reply));};
 const pending=betaSearch(env,header,{query:'Pixel one'},{clock:()=>fixed,fetcher});await entered;
 await assert.rejects(betaSearch(env,header,{query:'Pixel two'},{clock:()=>fixed,fetcher}),{status:429});
 release();await pending;assert.equal(calls,1);
 await assert.rejects(betaSearch(env,header,{query:'new query'},{clock:()=>fixed,fetcher:async()=>new Response('failure',{status:500})}),{status:502});
 assert.equal((await betaAccess(env,header,()=>fixed)).remaining,98);
 assert.equal(db.prepare("SELECT count(*) AS n FROM search_beta_usage WHERE status='failed'").get().n,1);db.close();
});
test('daily and non-renewing hard request caps cannot be bypassed by clock changes',{skip:!sqlite},async()=>{
 const {db,env}=await fixture(),m=mock();
 db.prepare("UPDATE search_beta_budget SET max_calls=2,max_daily=1 WHERE id='pilot'").run();
 await betaSearch(env,header,{query:'Pixel A'},{clock:()=>fixed,fetcher:m.fetcher});
 await assert.rejects(betaSearch(env,header,{query:'Pixel B'},{clock:()=>fixed,fetcher:m.fetcher}),{status:429});
 await betaSearch(env,header,{query:'Pixel B'},{clock:()=>fixed+86400000,fetcher:m.fetcher});
 await assert.rejects(betaSearch(env,header,{query:'Pixel C'},{clock:()=>fixed+40*86400000,fetcher:m.fetcher}),{status:429});
 assert.equal(m.calls,2);db.close();
});
test('cache expiry triggers provider reservation; missing usage has conservative estimate',{skip:!sqlite},async()=>{
 const {db,env}=await fixture(),m=mock();
 await betaSearch(env,header,{query:'Pixel A'},{clock:()=>fixed,fetcher:m.fetcher});
 await betaSearch(env,header,{query:'Pixel A'},{clock:()=>fixed+16*60000,fetcher:m.fetcher});
 assert.equal(m.calls,2);assert.equal(estimatedMicros(null),200000);assert.equal(estimatedMicros({inputTokens:10000,outputTokens:2000,webCalls:1}),12000);db.close();
});
test('browser beta client uses authorization header only, never URL or JSON body',async()=>{
 const endpoint=new URL('https://api.example.org/api/search');
 await unlockBeta(endpoint,token,async(u,opt)=>{assert.equal(u.href,'https://api.example.org/api/search/access');assert.equal(opt.headers.Authorization,betaAuthorization(token));assert.equal(opt.body,'{}');return new Response('{"ok":true}');});
 await liveDiscovery(endpoint,'Pixel','en',async(u,opt)=>{assert.equal(u.href,endpoint.href);assert.equal(opt.headers.Authorization,betaAuthorization(token));assert.deepEqual(JSON.parse(opt.body),{query:'Pixel',locale:'en'});return new Response('{"mode":"dynamic-discovery","products":[]}');},token);
});


test('authenticated readiness exposes missing provider, absent DB and pause without consuming budget or revealing secrets',{skip:!sqlite},async()=>{
 const {db,env}=await fixture(),missing={...env,OPENAI_API_KEY:undefined};
 const cap=await betaCapabilities(missing);
 assert.equal(cap.enabled,false);assert.equal(cap.accessAvailable,true);
 assert.ok(!JSON.stringify(cap).includes('provider-not-configured'));
 await assert.rejects(betaAccess(missing,'Bearer wrong'),{status:401});
 const r=await betaAccess(missing,header,()=>fixed);
 assert.equal(r.ok,true);assert.equal(r.ready,false);assert.equal(r.reason,'provider-not-configured');
 assert.equal(r.remaining,100);assert.equal(r.estimatedLimitUSD,20);
 assert.ok(!JSON.stringify(r).includes(token));assert.ok(!JSON.stringify(r).includes(fakeKey));
 await assert.rejects(betaAccess({...env,CATALOGUE:null},header),{status:503});
 assert.equal((await betaAccess(env,header)).ready,true);
 db.prepare("UPDATE search_beta_budget SET enabled=0 WHERE id='pilot'").run();
 assert.equal((await betaAccess(env,header)).reason,'pilot-paused');
 assert.equal(db.prepare("SELECT used FROM search_beta_budget WHERE id='pilot'").get().used,0);
 assert.equal(db.prepare("SELECT count(*) AS n FROM search_beta_usage").get().n,0);
 db.close();
});
test('hosted readiness route authenticates when provider is absent, marks response no-store and never enables search',{skip:!sqlite},async()=>{
 const {db,env}=await fixture(),missing={...env,OPENAI_API_KEY:undefined};
 const request=(path,authorization)=>new Request('https://worker.example'+path,{method:'POST',headers:{'Content-Type':'application/json',Authorization:authorization},body:JSON.stringify({query:'fixture'})});
 const denied=await handleRequest(request('/api/search/access','Bearer wrong'),missing);assert.equal(denied.status,401);
 const accepted=await handleRequest(request('/api/search/access',header),missing);assert.equal(accepted.status,200);
 assert.equal(accepted.headers.get('Cache-Control'),'no-store');const data=await accepted.json();
 assert.equal(data.ready,false);assert.equal(data.reason,'provider-not-configured');
 assert.equal((await handleRequest(request('/api/search',header),missing)).status,503);
 assert.equal(db.prepare("SELECT used FROM search_beta_budget WHERE id='pilot'").get().used,0);db.close();
});
test('readiness accurately displays exhausted spending and search quota without blocking access to status',{skip:!sqlite},async()=>{
 const {db,env}=await fixture();
 db.prepare("UPDATE search_beta_budget SET used=100,day_key='2026-12-21',day_used=10,est_usd_micros=20000000 WHERE id='pilot'").run();
 const r=await betaAccess(env,header,()=>fixed);
 assert.equal(r.ready,true);assert.equal(r.remaining,0);assert.equal(r.dailyRemaining,0);assert.equal(r.estimatedLimitReached,true);
 assert.equal(r.estimatedUSD,20);db.close();
});

test('new password accepts 12 printable characters, punctuation and legacy tokens; rejects short or whitespace credentials',{skip:!sqlite},async()=>{
 const {db,env}=await fixture();
 // Synthetic fixture, not a real credential.
 const simple='FixtureA?&12';
 assert.equal(simple.length,12);
 assert.equal(validBetaPassword(simple),true);
 assert.equal(validBetaPassword(token),true);
 for(const p of ['short','    password','password 1234','12345678901','password\r\n12345'])assert.equal(validBetaPassword(p),false);
 const changed={...env,TROVAYRO_BETA_TOKEN:simple};
 assert.equal((await betaCapabilities(changed)).enabled,true);
 const auth=betaAuthorization(simple);
 assert.ok(!auth.includes(simple));
 assert.equal((await betaAccess(changed,auth,()=>fixed,'192.0.2.1')).ready,true);
 await assert.rejects(betaAccess(changed,header,()=>fixed,'192.0.2.1'),{status:401});
 const m=mock();
 assert.equal((await betaSearch(changed,auth,{query:'Fixture Pixel'},{clock:()=>fixed,clientId:'192.0.2.1',fetcher:m.fetcher})).products.length,1);
 assert.equal(m.calls,1);db.close();
});
test('five concurrent failed attempts lock the client across access and search, even for a correct password, then expire',{skip:!sqlite},async()=>{
 const {db,env}=await fixture(),m=mock(),clientId='192.0.2.2';
 const checks=await Promise.allSettled(Array.from({length:AUTH_CLIENT_MAX+1},()=>betaAccess(env,'Bearer incorrect1234',()=>fixed,clientId)));
 assert.equal(checks.filter(x=>x.reason?.status===401).length,AUTH_CLIENT_MAX);
 assert.equal(checks.filter(x=>x.reason?.status===429).length,1);
 await assert.rejects(betaSearch(env,header,{query:'fixture'},{clock:()=>fixed,clientId,fetcher:m.fetcher}),{status:429});
 assert.equal(m.calls,0);
 assert.equal((await betaAccess(env,header,()=>fixed,'192.0.2.3')).ready,true);
 assert.equal((await betaAccess(env,header,()=>fixed+AUTH_WINDOW,clientId)).ready,true);
 assert.equal(db.prepare("SELECT used FROM search_beta_budget WHERE id='pilot'").get().used,0);
 assert.ok(!JSON.stringify(db.prepare('SELECT * FROM search_beta_auth_limits').all()).includes(clientId));
 db.close();
});
test('successful checks do not clear failures or consume attempt allowance; distributed guesses hit global limit',{skip:!sqlite},async()=>{
 const {db,env}=await fixture(),ip='192.0.2.4';
 await assert.rejects(betaAccess(env,'Bearer wrong',()=>fixed,ip),{status:401});
 for(let i=0;i<20;i++)assert.equal((await betaAccess(env,header,()=>fixed,ip)).ready,true);
 assert.equal(db.prepare("SELECT attempts FROM search_beta_auth_limits WHERE bucket='global'").get().attempts,1);
 for(let i=1;i<AUTH_GLOBAL_MAX;i++)await assert.rejects(betaAccess(env,'Bearer wrong',()=>fixed,'fixture-client-'+i),{status:401});
 await assert.rejects(betaAccess(env,header,()=>fixed,'another-client'),{status:429});
 assert.equal((await betaAccess(env,header,()=>fixed+AUTH_WINDOW,'another-client')).ready,true);
 assert.equal(db.prepare("SELECT used FROM search_beta_budget WHERE id='pilot'").get().used,0);db.close();
});
test('missing rate-limit migration fails closed for both access and search',{skip:!sqlite},async()=>{
 const {db,env}=await fixture(),m=mock();db.exec('DROP TABLE search_beta_auth_limits');
 assert.equal((await betaCapabilities(env)).enabled,false);
 await assert.rejects(betaAccess(env,header,()=>fixed),{status:503});
 await assert.rejects(betaSearch(env,header,{query:'fixture'},{clock:()=>fixed,fetcher:m.fetcher}),{status:503});
 assert.equal(m.calls,0);db.close();
});
test('worker shares the same client lockout across routes and ignores forwarded-for changes',{skip:!sqlite},async()=>{
 const {db,env}=await fixture();
 const send=(path,authorization,forwarded='203.0.113.1')=>handleRequest(new Request('https://worker.example'+path,{method:'POST',headers:{'Content-Type':'application/json',Authorization:authorization,'CF-Connecting-IP':'192.0.2.9','X-Forwarded-For':forwarded},body:JSON.stringify({query:'fixture'})}),env);
 for(let i=0;i<AUTH_CLIENT_MAX;i++) assert.equal((await send('/api/search/access','Bearer wrong','203.0.113.'+i)).status,401);
 assert.equal((await send('/api/search',header)).status,429);
 assert.equal((await send('/api/search/access',header)).status,429);
 assert.equal(db.prepare("SELECT used FROM search_beta_budget WHERE id='pilot'").get().used,0);
 db.close();
});

test('private model-access diagnostic authenticates, uses GET only, and consumes no search quota',{skip:!sqlite},async()=>{
 const {db,env}=await fixture();let calls=0;
 const fetcher=async(url,opts)=>{calls++;assert.equal(url,'https://api.openai.com/v1/models/'+BETA_MODEL);assert.equal(opts.method,'GET');assert.equal(opts.headers.Authorization,'Bearer '+fakeKey);assert.equal(opts.body,undefined);return new Response(JSON.stringify({id:BETA_MODEL}));};
 await assert.rejects(betaDiagnostics(env,'Bearer wrong',{clock:()=>fixed,fetcher}),{status:401});
 assert.equal(calls,0);
 assert.deepEqual(await betaDiagnostics(env,header,{clock:()=>fixed,fetcher}),{ok:true,reason:'model-access-ok'});
 assert.equal(calls,1);assert.equal(db.prepare('SELECT used FROM search_beta_budget').get().used,0);
 assert.equal(db.prepare('SELECT count(*) AS n FROM search_beta_usage').get().n,0);
 for(const [status,code,reason] of [[401,'invalid_api_key','provider-credential'],[403,'denied','provider-permission'],[404,'model_not_found','provider-model'],[429,'insufficient_quota','provider-billing'],[429,'rate_limit_exceeded','provider-rate-limit'],[400,'invalid_request_error','provider-request']]){
  const result=await betaDiagnostics(env,header,{clock:()=>fixed,fetcher:async()=>new Response(JSON.stringify({error:{code,message:'Sensitive fixture '+fakeKey}}),{status})});
  assert.deepEqual(result,{ok:false,reason});
 }
 db.close();
});
test('provider failures expose only bounded diagnostic codes and preserve reported usage on invalid evidence',{skip:!sqlite},async()=>{
 const {db,env}=await fixture();
 await assert.rejects(betaSearch(env,header,{query:'first fixture'},{clock:()=>fixed,fetcher:async()=>new Response(JSON.stringify({error:{code:'invalid_api_key',message:'Secret '+fakeKey}}),{status:401})}),e=>e.status===502&&e.reason==='provider-credential'&&!e.message.includes(fakeKey));
 const malformed={...reply,output:[{type:'web_search_call',status:'completed'},{type:'message',content:[{type:'output_text',text:'invalid JSON',annotations:[{type:'url_citation',url:fixtureURL}]}]}]};
 await assert.rejects(betaSearch(env,header,{query:'second fixture'},{clock:()=>fixed,fetcher:async()=>new Response(JSON.stringify(malformed))}),{status:502,reason:'provider-evidence'});
 const rows=db.prepare('SELECT status,est_usd_micros FROM search_beta_usage').all();
 assert.deepEqual(rows.map(r=>r.est_usd_micros).sort((a,b)=>a-b),[12000,200000]);
 assert.equal(db.prepare('SELECT used FROM search_beta_budget').get().used,2);db.close();
});
test('diagnostic UI sends token only in authorization and propagates provider reason',async()=>{
 const endpoint=new URL('https://api.example.org/api/search');
 assert.deepEqual(await diagnoseBeta(endpoint,token,async(u,opt)=>{assert.equal(u.href,'https://api.example.org/api/search/diagnostics');assert.equal(opt.headers.Authorization,betaAuthorization(token));assert.equal(opt.body,'{}');return new Response('{"ok":true,"reason":"model-access-ok"}');}),{ok:true,reason:'model-access-ok'});
 await assert.rejects(liveDiscovery(endpoint,'Pixel','en',async()=>new Response('{"reason":"provider-credential"}',{status:502}),token),{status:502,reason:'provider-credential'});
});

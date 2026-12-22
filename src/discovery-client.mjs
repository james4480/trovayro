import {comparisonModel,comparisonCard} from './comparison-card.mjs';
export function discoveryMarkup(result){return result.products.map((p,index)=>comparisonCard(comparisonModel(p,{live:true,index}))).join('');}
export function resolveSearchEndpoint(configured,base){
 if(configured){try{const u=new URL(configured);if(u.protocol==='https:'&&!u.username&&!u.password)return new URL('api/search',u.href.endsWith('/')?u.href:u.href+'/');}catch{}}
 return new URL('api/search',base);
}
export async function getDiscoveryCapabilities(endpoint,fetcher=fetch){
 try{const r=await fetcher(endpoint,{signal:AbortSignal.timeout(3000)});if(r.ok&&r.headers.get('content-type')?.includes('application/json'))return await r.json();}catch{}
 return {enabled:false,providers:[]};
}
// Encode printable ASCII so punctuation cannot break the Authorization grammar.
export function betaAuthorization(password){
 if(typeof password!=='string'||!/^[!-~]{12,132}$/.test(password))throw Error('Use a password of 12–132 characters without spaces.');
 return 'Trovayro '+btoa(password).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}
export async function unlockBeta(endpoint,token,fetcher=fetch){
 const r=await fetcher(new URL('search/access',new URL('.',endpoint)),{method:'POST',headers:{Authorization:betaAuthorization(token),'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(7000)});
 if(!r.ok)throw Error(r.status===401?'Invalid beta access code.':r.status===429?'Too many beta access attempts. Wait 15 minutes before trying again.':'Private beta unavailable.');
 return r.json();
}
export async function diagnoseBeta(endpoint,token,fetcher=fetch){
 const r=await fetcher(new URL('search/diagnostics',new URL('.',endpoint)),{method:'POST',headers:{Authorization:betaAuthorization(token),'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(12000)});
 if(!r.ok)throw Error('Private beta unavailable.');
 return r.json();
}
export async function liveDiscovery(endpoint,query,locale,fetcher=fetch,token=null){
 const r=await fetcher(endpoint,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:betaAuthorization(token)}:{})},body:JSON.stringify({query,locale}),signal:AbortSignal.timeout(65000)});
 if(!r.ok){const e=Error(r.status===401?'Beta access required.':r.status===429?'Beta limit reached or search busy.':'Search unavailable.');e.status=r.status;if(r.status===502){try{e.reason=(await r.json()).reason;}catch{}}throw e;}
 const data=await r.json();
 if(data.mode!=='dynamic-discovery'||!Array.isArray(data.products))throw Error('Invalid search response');
 return data;
}

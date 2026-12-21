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
export async function liveDiscovery(endpoint,query,locale,fetcher=fetch){
 const r=await fetcher(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({query,locale}),signal:AbortSignal.timeout(55000)});
 if(!r.ok)throw Error('Search unavailable');
 const data=await r.json();
 if(data.mode!=='dynamic-discovery'||!Array.isArray(data.products))throw Error('Invalid search response');
 return data;
}

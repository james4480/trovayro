const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const cash=(n,c)=>new Intl.NumberFormat('en-CH',{style:'currency',currency:c}).format(n);
const secure=u=>{try{const x=new URL(u);return x.protocol==='https:'&&!x.username&&!x.password;}catch{return false;}};
export function discoveryMarkup(result){
 return result.products.map(p=>{
 const offers=p.offers.filter(o=>secure(o.sourceUrl));
 const prices=offers.filter(o=>o.currency==='CHF').map(o=>o.price);
 const low=prices.length?Math.min(...prices):null;
 return '<article class="product"><div class="product-summary"><div class="product-category">Discovered product</div><h3>'+esc(p.name)+'</h3><p class="variant">'+esc(p.variant)+'</p><div class="lowest">'+(low===null?'Price in foreign currency':esc(cash(low,'CHF')))+'<small>Lowest discovered CHF item price</small></div><div class="comparison-meta"><span>'+offers.length+' sourced listing(s)</span><span>'+esc(p.identity)+'</span></div></div><div class="offers">'+offers.map(o=>'<div class="offer"><div class="offer-main"><span class="offer-name">'+esc(o.merchant)+'</span><small class="offer-caption">'+esc(o.title)+'</small></div><div class="offer-money"><b>'+esc(cash(o.price,o.currency))+'</b><small>'+esc(o.estimatedTotal!==null?'Est. '+cash(o.estimatedTotal,'CHF'):'Delivered cost unknown')+'</small></div><a class="retailer-link" target="_blank" rel="noopener noreferrer" href="'+esc(o.sourceUrl)+'">'+(o.linkType==='shopping-result'?'Shopping source':'Check source')+'</a><div class="offer-detail">'+esc(o.source)+' · '+esc(o.status)+(o.budgetStatus==='item-only-within'?' · Item within budget; delivery unknown.':'')+'</div></div>').join('')+'</div><div class="card-actions"><span class="muted">Retailer checkout is authoritative.</span></div></article>';
 }).join('');
}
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

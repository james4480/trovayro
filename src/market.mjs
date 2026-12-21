import {t} from './locales.mjs';
import {discoveryMarkup,resolveSearchEndpoint,getDiscoveryCapabilities,liveDiscovery} from './discovery-client.mjs';
import {findProducts,observedTotal,validMerchantLink,trackClick} from './market-core.mjs';
const $=s=>document.getElementById(s);
const chf=n=>new Intl.NumberFormat('en-CH',{style:'currency',currency:'CHF'}).format(n);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const base=new URL('../',import.meta.url);
let catalog,localSnapshot,registry,category=document.querySelector('main').dataset.category||'All',expanded=new Set(),aiIds=null,dynamic=null,requestId=0;
const endpoint=resolveSearchEndpoint(document.querySelector('main').dataset.searchApi,base);
const locale=document.documentElement.lang.slice(0,2);
const tx=s=>t(locale,s);
const pageBase=new URL(locale==='en'?'':locale+'/',base);
let capabilities={enabled:false,providers:[]};
const staticIds=new Set();
const productURL=p=>new URL(p.catalogueSource==='database'&&!staticIds.has(p.id)?'catalog-product/?id='+encodeURIComponent(p.id):'products/'+encodeURIComponent(p.id)+'/',pageBase);
const price=o=>o.price==null?'Unknown':chf(o.price);
const offerMarkup=(o,p,leading)=>{const total=observedTotal(o);return '<div class="offer'+(leading?' leading':'')+'"><div class="offer-main"><span class="offer-name">'+esc(o.merchant)+'</span><span class="offer-caption">'+esc(o.available===false?'Delivery unavailable':o.shipping===null?'Shipping unknown':o.shipping===0?'Listed free shipping':'Shipping '+chf(o.shipping))+'</span></div><div class="offer-money"><b>'+esc(price(o))+'</b><small>'+esc(total===null?'Total unknown':chf(total)+' listed total')+'</small></div>'+(validMerchantLink(o.url)?'<a class="retailer-link" target="_blank" rel="noopener noreferrer" href="'+esc(o.url)+'" data-merchant="'+esc(o.merchant)+'" data-product="'+esc(p.id)+'" aria-label="Check '+esc(o.merchant)+' for '+esc(p.name)+'">Visit shop</a>':'')+'<div class="offer-detail">'+esc(o.seller)+' · '+esc(o.status)+(o.retrievedAt?' · '+esc(o.observedAt?'Observed '+o.observedAt:'Retrieved '+o.retrievedAt+'; exact price date unknown'):'')+'</div></div>';};
function render(){
 if(dynamic){
  $('resultsTitle').textContent=tx('Web search results');
  $('answer').textContent=dynamic.products.length+' discovered products · '+dynamic.providers.join(' + ')+' · '+new Date(dynamic.asOf).toLocaleString()+(dynamic.cached?' (cached)':'')+(dynamic.unavailable.length?' · Some providers unavailable':'')+' · Prices are sourced estimates, not checkout-confirmed.';
  const items=[...dynamic.products];if($('sort').value==='offers')items.sort((a,b)=>b.offers.length-a.offers.length);else if($('sort').value.startsWith('price-')){const low=p=>Math.min(...p.offers.filter(o=>o.currency==='CHF').map(o=>o.price));items.sort((a,b)=>$('sort').value==='price-asc'?low(a)-low(b):low(b)-low(a));}
  $('results').innerHTML=discoveryMarkup({...dynamic,products:items})||'<p>No sourced offers were returned. Try a more specific model or budget.</p>';return;
 }
 const query=$('query').value.trim(),{rows:found,budget}=findProducts(catalog,query,category);
 let rows=aiIds===null?found:findProducts(catalog,budget===null?'':'under CHF '+budget,category).rows.filter(r=>aiIds.includes(r.p.id));
 const sort=$('sort').value;
 if(sort==='price-asc')rows.sort((a,b)=>(a.lowest??Infinity)-(b.lowest??Infinity));
 if(sort==='price-desc')rows.sort((a,b)=>(b.lowest??-Infinity)-(a.lowest??-Infinity));
 if(sort==='offers')rows.sort((a,b)=>b.p.offers.length-a.p.offers.length||b.score-a.score);
 $('resultsTitle').textContent=query?tx('Search results'):category==='All'?tx('Popular products'):tx(category);
 $('answer').textContent=(aiIds!==null?'AI-assisted match · ':'')+(rows.length?rows.length+' product'+(rows.length===1?'':'s')+(budget!==null?' with an observed listed total at or below '+chf(budget):''):'No matching sourced products. Try a model name or category.')+' · Prices are research observations, not live quotes.';
 $('results').innerHTML=rows.map(({p,lowest})=>{
 const offers=[...p.offers].sort((a,b)=>(observedTotal(a)??Infinity)-(observedTotal(b)??Infinity));
 const lowAdvertised=Math.min(...offers.filter(o=>o.available!==false&&typeof o.price==='number').map(o=>o.price));
 const totals=offers.map(observedTotal).filter(v=>v!==null);
 const spread=totals.length>1?Math.max(...totals)-Math.min(...totals):null;
 const foreign=registry?.listings.find(x=>x.productId===p.id);
 const open=expanded.has(p.id);
 return '<article class="product" id="'+esc(p.id)+'"><div class="product-summary"><div class="product-category">'+esc(tx(p.category))+'</div><h3><a href="'+esc(productURL(p).href)+'">'+esc(p.name)+'</a></h3><p class="variant">'+esc(p.variant)+'</p><div class="price-block"><div class="lowest">'+(Number.isFinite(lowAdvertised)?esc(chf(lowAdvertised)):'Price unknown')+'<small>'+tx('Lowest advertised item price')+'</small></div><div class="delivered"><b>'+esc(lowest===null?'Unknown':chf(lowest))+'</b><small>'+tx('Lowest listed delivered total')+'</small></div></div><div class="comparison-meta"><span>'+offers.length+' listing'+(offers.length!==1?'s':'')+'</span>'+(spread>0?'<span>'+esc(chf(spread))+' delivered-price difference</span>':'')+(offers.some(o=>o.older)?'<span class="older">Older source data</span>':'')+'</div></div><div class="offers">'+offers.map((o,i)=>offerMarkup(o,p,i===0&&observedTotal(o)!==null)).join('')+'</div><div class="card-actions"><button class="small details-toggle" data-details="'+esc(p.id)+'" aria-expanded="'+open+'">'+(open?tx('Hide comparison details'):tx('Comparison details'))+'</button>'+(foreign?'<a class="import-link" href="'+esc(new URL('import/?product='+encodeURIComponent(p.id),pageBase).href)+'">'+tx('Estimate from abroad')+'</a>':'')+'</div>'+(open?'<div class="expanded-detail"><strong>What to check</strong><p>Confirm model, condition, colour, seller, warranty, Swiss delivery and tax treatment. Observed listed totals are not checkout-confirmed. A lower item price with unknown shipping is not ranked as the lowest delivered total.</p></div>':'')+'</article>';
 }).join('');
}
try{const response=await fetch(new URL('./catalog.research.json',import.meta.url));if(!response.ok)throw Error('Catalogue unavailable');localSnapshot=await response.json();catalog=localSnapshot;for(const p of catalog.products)staticIds.add(p.id);try{registry=await(await fetch(new URL('./import.research.json',import.meta.url))).json();}catch{}render();}catch{$('answer').textContent='Catalogue unavailable. The import calculator remains available.';}
function resetAI(){aiIds=null;dynamic=null;requestId++;}
$('searchForm').addEventListener('submit',e=>{e.preventDefault();if(catalog){category='All';resetAI();catalog=localSnapshot||catalog;document.querySelectorAll('[data-category]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.category==='All'));render();if($('query').value.trim()&&capabilities.enabled)runDiscovery();else if(capabilities.catalogue)refreshCatalogue();$('compare').scrollIntoView({behavior:'smooth'});}});
document.querySelectorAll('[data-query]').forEach(b=>b.addEventListener('click',()=>{$('query').value=b.dataset.query;$('searchForm').requestSubmit();}));
document.querySelectorAll('[data-category]').forEach(b=>b.addEventListener('click',()=>{category=b.dataset.category;resetAI();$('query').value='';document.querySelectorAll('[data-category]').forEach(c=>c.setAttribute('aria-pressed',c===b));if(catalog){catalog=localSnapshot||catalog;render();}if(capabilities.catalogue)refreshCatalogue();}));
$('sort').addEventListener('change',()=>{if(catalog)render()});
function events(){try{return JSON.parse(localStorage.getItem('trovayro-clicks')||'[]');}catch{return [];}}
$('results').addEventListener('click',e=>{const a=e.target.closest('[data-merchant]');if(a){try{localStorage.setItem('trovayro-clicks',JSON.stringify(trackClick(events(),{merchant:a.dataset.merchant,product:a.dataset.product,at:new Date().toISOString()})));}catch{}}const b=e.target.closest('[data-details]');if(b){const id=b.dataset.details;expanded.has(id)?expanded.delete(id):expanded.add(id);render();document.querySelector('[data-details="'+id+'"]')?.focus();}});
$('exportClicks').addEventListener('click',()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(events(),null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='trovayro-local-clicks.json';a.click();URL.revokeObjectURL(url);});
async function runDiscovery(){
 const query=$('query').value.trim();if(query.length<2||!capabilities.enabled)return;
 const id=++requestId;$('aiSuggest').disabled=true;$('discoveryState').textContent='Searching across the web for retailers and exact product variants…';
 try{const result=await liveDiscovery(endpoint,query,locale);if(id===requestId&&$('query').value.trim()===query){dynamic=result;render();$('discoveryState').textContent='Live search returned sourced listings. Check exact variant and final checkout price.';}}
 catch{if(id===requestId)$('discoveryState').textContent='Live search unavailable. Showing saved research only; no new prices have been invented.';}
 finally{$('aiSuggest').disabled=false;}
}
async function refreshCatalogue(){
 const id=++requestId,query=$('query').value.trim(),cat=category;
 $('discoveryState').textContent=tx('Searching saved catalogue observations…');
 try{
  const url=new URL(query||cat!=='All'?'/api/catalog/search':'/api/catalog',endpoint);
  const options=query||cat!=='All'?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({query,category:cat})}:{};
  const response=await fetch(url,{...options,signal:AbortSignal.timeout(7000)});
  if(!response.ok)throw Error('Catalogue unavailable');
  const data=await response.json();
  if(data.mode!=='saved-observations'||!Array.isArray(data.products))throw Error('Invalid catalogue response');
  if(id!==requestId||query!==$('query').value.trim()||cat!==category)return;
  catalog=data;render();
  $('discoveryState').textContent=tx('Hosted catalogue online · saved observations, not live prices.')+(data.partial?' · Limited results; refine your search.':'');
 }catch{if(id===requestId)$('discoveryState').textContent=tx('Hosted catalogue unavailable. Showing the local research snapshot.');}
}
capabilities=await getDiscoveryCapabilities(endpoint);
$('aiSuggest').hidden=!capabilities.enabled;
$('discoveryState').textContent=capabilities.enabled?'Live discovery enabled · '+capabilities.providers.join(' + ')+' · Your search is sent to external providers.':capabilities.hosted?tx('Hosted API online. Live discovery is disabled; search uses saved research.'):tx('Live discovery API not connected in this preview. Search currently filters saved research; a connected provider will discover new products and shops automatically.');
$('aiSuggest').addEventListener('click',runDiscovery);

if(capabilities.catalogue)refreshCatalogue();

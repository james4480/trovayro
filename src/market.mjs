import {comparisonModel,comparisonCard,sortComparisons} from './comparison-card.mjs';
import {t} from './locales.mjs';
import {resolveSearchEndpoint,getDiscoveryCapabilities,liveDiscovery} from './discovery-client.mjs';
import {findProducts,trackClick} from './market-core.mjs';
const $=s=>document.getElementById(s);
const chf=n=>new Intl.NumberFormat('en-CH',{style:'currency',currency:'CHF'}).format(n);

const base=new URL('../',import.meta.url);
let catalog,localSnapshot,registry,category=document.querySelector('main').dataset.category||'All',expanded=new Set(),dynamic=null,requestId=0;
const endpoint=resolveSearchEndpoint(document.querySelector('main').dataset.searchApi,base);
const locale=document.documentElement.lang.slice(0,2);
const tx=s=>t(locale,s);
const pageBase=new URL(locale==='en'?'':locale+'/',base);
let capabilities={enabled:false,providers:[]};
const staticIds=new Set();
const productURL=p=>new URL(p.catalogueSource==='database'&&!staticIds.has(p.id)?'catalog-product/?id='+encodeURIComponent(p.id):'products/'+encodeURIComponent(p.id)+'/',pageBase);
function displayCards(items){
 const sorted=sortComparisons(items,$('sort').value);
 $('results').innerHTML=sorted.map(p=>{
  const foreign=!p.live&&registry?.listings.find(x=>x.productId===p.id);
  return comparisonCard(p,{tx,href:p.live?null:productURL(p).href,open:expanded.has(p.id),importHref:foreign?new URL('import/?product='+encodeURIComponent(p.id),pageBase).href:null});
 }).join('')||'<p>'+tx('No matching sourced products. Try a model name or category.')+'</p>';
}
function render(){
 if(dynamic){
  $('resultsTitle').textContent=tx('Web search results');
  $('answer').textContent=dynamic.products.length+' '+tx('discovered products')+' · '+dynamic.providers.join(' + ')+' · '+new Date(dynamic.asOf).toLocaleString()+(dynamic.cached?' (cached)':'')+(dynamic.unavailable.length?' · Some providers unavailable':'')+' · '+tx('Prices are sourced estimates, not checkout-confirmed.');
  displayCards(dynamic.products.map((p,index)=>comparisonModel(p,{live:true,index})));return;
 }
 if(!catalog)return;
 const query=$('query').value.trim(),{rows:found,budget}=findProducts(catalog,query,category);
 $('resultsTitle').textContent=query?tx('Search results'):category==='All'?tx('Popular products'):tx(category);
 $('answer').textContent=found.length+' '+tx('products')+(budget!==null?' · '+tx('Observed listed total at or below')+' '+chf(budget):'')+' · '+tx('Prices are research observations, not live quotes.');
 displayCards(found.map(({p})=>comparisonModel(p)));
}
try{const response=await fetch(new URL('./catalog.research.json',import.meta.url));if(!response.ok)throw Error('Catalogue unavailable');localSnapshot=await response.json();try{const reviews=await(await fetch(new URL('./reviews.research.json',import.meta.url))).json();for(const p of localSnapshot.products)p.reviewSources=reviews[p.id]||[];}catch{}catalog=localSnapshot;for(const p of catalog.products)staticIds.add(p.id);try{registry=await(await fetch(new URL('./import.research.json',import.meta.url))).json();}catch{}render();}catch{$('answer').textContent='Catalogue unavailable. The import calculator remains available.';}
function resetAI(){dynamic=null;expanded.clear();requestId++;}
$('searchForm').addEventListener('submit',e=>{e.preventDefault();category='All';resetAI();catalog=localSnapshot||catalog;document.querySelectorAll('[data-category]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.category==='All'));render();if($('query').value.trim()&&capabilities.enabled)runDiscovery();else if(capabilities.catalogue)refreshCatalogue();$('compare').scrollIntoView({behavior:'smooth'});});
document.querySelectorAll('[data-query]').forEach(b=>b.addEventListener('click',()=>{$('query').value=b.dataset.query;$('searchForm').requestSubmit();}));
document.querySelectorAll('[data-category]').forEach(b=>b.addEventListener('click',()=>{category=b.dataset.category;resetAI();$('query').value='';document.querySelectorAll('[data-category]').forEach(c=>c.setAttribute('aria-pressed',c===b));if(catalog){catalog=localSnapshot||catalog;render();}if(capabilities.catalogue)refreshCatalogue();}));
$('sort').addEventListener('change',()=>{if(catalog||dynamic)render()});
function events(){try{return JSON.parse(localStorage.getItem('trovayro-clicks')||'[]');}catch{return [];}}
$('results').addEventListener('click',e=>{const a=e.target.closest('[data-merchant]');if(a){try{localStorage.setItem('trovayro-clicks',JSON.stringify(trackClick(events(),{merchant:a.dataset.merchant,product:a.dataset.product,at:new Date().toISOString()})));}catch{}}const b=e.target.closest('[data-details]');if(b){const id=b.dataset.details;expanded.has(id)?expanded.delete(id):expanded.add(id);render();document.querySelector('[data-details="'+id+'"]')?.focus();}});
$('exportClicks').addEventListener('click',()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(events(),null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='trovayro-local-clicks.json';a.click();URL.revokeObjectURL(url);});
async function runDiscovery(){
 const query=$('query').value.trim();if(query.length<2||!capabilities.enabled)return;
 const id=++requestId;$('aiSuggest').disabled=true;$('discoveryState').textContent='Searching across the web for retailers and exact product variants…';
 try{const result=await liveDiscovery(endpoint,query,locale);if(id===requestId&&$('query').value.trim()===query){dynamic=result;render();$('discoveryState').textContent='Live search returned sourced listings. Check exact variant and final checkout price.';}}
 catch{if(id===requestId){$('discoveryState').textContent='Live search unavailable. Showing saved research only; no new prices have been invented.';if(capabilities.catalogue)refreshCatalogue();}}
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
  $('discoveryState').textContent=tx(capabilities.enabled?'Hosted catalogue online · saved observations, not live prices.':'Live search is not connected. Showing saved price and review observations.')+(data.partial?' · Limited results; refine your search.':'');
 }catch{if(id===requestId)$('discoveryState').textContent=tx('Hosted catalogue unavailable. Showing the local research snapshot.');}
}
capabilities=await getDiscoveryCapabilities(endpoint);
$('aiSuggest').hidden=!capabilities.enabled;
document.querySelectorAll('[data-live-example]').forEach(b=>b.hidden=!capabilities.enabled);
$('discoveryState').textContent=capabilities.enabled?'Live discovery enabled · '+capabilities.providers.join(' + ')+' · Your search is sent to external providers.':capabilities.hosted?tx('Hosted API online. Live discovery is disabled; search uses saved research.'):tx('Live discovery API not connected in this preview. Search currently filters saved research; a connected provider will discover new products and shops automatically.');
$('aiSuggest').addEventListener('click',runDiscovery);

if(capabilities.catalogue)refreshCatalogue();

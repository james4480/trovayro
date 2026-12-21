import {findProducts,observedTotal,validMerchantLink,trackClick} from './market-core.mjs';
const $=s=>document.getElementById(s);
const chf=n=>new Intl.NumberFormat('en-CH',{style:'currency',currency:'CHF'}).format(n);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const base=new URL('../',import.meta.url);
let catalog,registry,category='All',expanded=new Set(),aiIds=null;
const price=o=>o.price==null?'Unknown':chf(o.price);
const offerMarkup=(o,p,leading)=>{const total=observedTotal(o);return '<div class="offer'+(leading?' leading':'')+'"><div class="offer-main"><span class="offer-name">'+esc(o.merchant)+'</span><span class="offer-caption">'+esc(o.available===false?'Delivery unavailable':o.shipping===null?'Shipping unknown':o.shipping===0?'Listed free shipping':'Shipping '+chf(o.shipping))+'</span></div><div class="offer-money"><b>'+esc(price(o))+'</b><small>'+esc(total===null?'Total unknown':chf(total)+' listed total')+'</small></div>'+(validMerchantLink(o.url)?'<a class="retailer-link" target="_blank" rel="noopener noreferrer" href="'+esc(o.url)+'" data-merchant="'+esc(o.merchant)+'" data-product="'+esc(p.id)+'" aria-label="Check '+esc(o.merchant)+' for '+esc(p.name)+'">Visit shop</a>':'')+'<div class="offer-detail">'+esc(o.seller)+' · '+esc(o.status)+'</div></div>';};
function render(){
 const query=$('query').value.trim(),{rows:found,budget}=findProducts(catalog,query,category);
 let rows=aiIds===null?found:findProducts(catalog,budget===null?'':'under CHF '+budget,category).rows.filter(r=>aiIds.includes(r.p.id));
 const sort=$('sort').value;
 if(sort==='price-asc')rows.sort((a,b)=>(a.lowest??Infinity)-(b.lowest??Infinity));
 if(sort==='price-desc')rows.sort((a,b)=>(b.lowest??-Infinity)-(a.lowest??-Infinity));
 if(sort==='offers')rows.sort((a,b)=>b.p.offers.length-a.p.offers.length||b.score-a.score);
 $('resultsTitle').textContent=query?'Search results':category==='All'?'Popular products':category;
 $('answer').textContent=(aiIds!==null?'AI-assisted match · ':'')+(rows.length?rows.length+' product'+(rows.length===1?'':'s')+(budget!==null?' with an observed listed total at or below '+chf(budget):''):'No matching sourced products. Try a model name or category.')+' · Prices are research observations, not live quotes.';
 $('results').innerHTML=rows.map(({p,lowest})=>{
 const offers=[...p.offers].sort((a,b)=>(observedTotal(a)??Infinity)-(observedTotal(b)??Infinity));
 const lowAdvertised=Math.min(...offers.filter(o=>o.available!==false&&typeof o.price==='number').map(o=>o.price));
 const totals=offers.map(observedTotal).filter(v=>v!==null);
 const spread=totals.length>1?Math.max(...totals)-Math.min(...totals):null;
 const foreign=registry?.listings.find(x=>x.productId===p.id);
 const open=expanded.has(p.id);
 return '<article class="product" id="'+esc(p.id)+'"><div class="product-summary"><div class="product-category">'+esc(p.category)+'</div><h3>'+esc(p.name)+'</h3><p class="variant">'+esc(p.variant)+'</p><div class="price-block"><div class="lowest">'+(Number.isFinite(lowAdvertised)?esc(chf(lowAdvertised)):'Price unknown')+'<small>Lowest advertised item price</small></div><div class="delivered"><b>'+esc(lowest===null?'Unknown':chf(lowest))+'</b><small>Lowest listed delivered total</small></div></div><div class="comparison-meta"><span>'+offers.length+' listing'+(offers.length!==1?'s':'')+'</span>'+(spread>0?'<span>'+esc(chf(spread))+' delivered-price difference</span>':'')+(offers.some(o=>o.older)?'<span class="older">Older source data</span>':'')+'</div></div><div class="offers">'+offers.map((o,i)=>offerMarkup(o,p,i===0&&observedTotal(o)!==null)).join('')+'</div><div class="card-actions"><button class="small details-toggle" data-details="'+esc(p.id)+'" aria-expanded="'+open+'">'+(open?'Hide comparison details':'Comparison details')+'</button>'+(foreign?'<a class="import-link" href="'+esc(new URL('import/?product='+encodeURIComponent(p.id),base).href)+'">Estimate from abroad</a>':'')+'</div>'+(open?'<div class="expanded-detail"><strong>What to check</strong><p>Confirm model, condition, colour, seller, warranty, Swiss delivery and tax treatment. Observed listed totals are not checkout-confirmed. A lower item price with unknown shipping is not ranked as the lowest delivered total.</p></div>':'')+'</article>';
 }).join('');
}
try{const response=await fetch(new URL('./catalog.research.json',import.meta.url));if(!response.ok)throw Error('Catalogue unavailable');catalog=await response.json();try{registry=await(await fetch(new URL('./import.research.json',import.meta.url))).json();}catch{}render();}catch{$('answer').textContent='Catalogue unavailable. The import calculator remains available.';}
function resetAI(){aiIds=null;}
$('searchForm').addEventListener('submit',e=>{e.preventDefault();if(catalog){category='All';resetAI();document.querySelectorAll('[data-category]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.category==='All'));render();$('compare').scrollIntoView({behavior:'smooth'});}});
document.querySelectorAll('[data-query]').forEach(b=>b.addEventListener('click',()=>{$('query').value=b.dataset.query;$('searchForm').requestSubmit();}));
document.querySelectorAll('[data-category]').forEach(b=>b.addEventListener('click',()=>{category=b.dataset.category;resetAI();$('query').value='';document.querySelectorAll('[data-category]').forEach(c=>c.setAttribute('aria-pressed',c===b));if(catalog)render();}));
$('sort').addEventListener('change',()=>{if(catalog)render()});
function events(){try{return JSON.parse(localStorage.getItem('trovayro-clicks')||'[]');}catch{return [];}}
$('results').addEventListener('click',e=>{const a=e.target.closest('[data-merchant]');if(a){try{localStorage.setItem('trovayro-clicks',JSON.stringify(trackClick(events(),{merchant:a.dataset.merchant,product:a.dataset.product,at:new Date().toISOString()})));}catch{}}const b=e.target.closest('[data-details]');if(b){const id=b.dataset.details;expanded.has(id)?expanded.delete(id):expanded.add(id);render();document.querySelector('[data-details="'+id+'"]')?.focus();}});
$('exportClicks').addEventListener('click',()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(events(),null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='trovayro-local-clicks.json';a.click();URL.revokeObjectURL(url);});
try{const cap=await fetch(new URL('../api/assistant',import.meta.url),{signal:AbortSignal.timeout(3000)});if(cap.ok&&cap.headers.get('content-type')?.includes('application/json')&&(await cap.json()).enabled)$('aiSuggest').hidden=false;}catch{}
$('aiSuggest').addEventListener('click',async()=>{const query=$('query').value.trim();if(!query||!catalog)return;$('aiSuggest').disabled=true;try{const r=await fetch(new URL('../api/assistant',import.meta.url),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({query})});if(!r.ok)throw Error();const result=await r.json();if($('query').value.trim()===query){aiIds=result.ids;render();}}catch{$('answer').textContent='AI unavailable; catalogue search still works.';}finally{$('aiSuggest').disabled=false;}});

import {observedTotal,validMerchantLink} from './market-core.mjs';
import {aggregateReviews} from './pricing-reviews.mjs';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const number=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0;
const currency=c=>['CHF','EUR','GBP','USD'].includes(c);
const cash=(n,c='CHF')=>new Intl.NumberFormat('en-CH',{style:'currency',currency:c}).format(n);
const safe=o=>validMerchantLink(o.url||o.sourceUrl);
const pageLink=url=>{try{const u=new URL(url);return validMerchantLink(url)||(u.protocol==='http:'&&['localhost','127.0.0.1'].includes(u.hostname)&&!u.username&&!u.password);}catch{return false;}};
const total=(o,live)=>live?(o.currency==='CHF'&&o.available===true&&o.shipsToCH===true&&number(o.shipping)?observedTotal(o):null):observedTotal(o);
export function comparisonModel(raw,{live=false,index=0}={}){
 const offers=(Array.isArray(raw.offers)?raw.offers:[]).filter(o=>o&&safe(o)&&number(o.price)&&currency(o.currency)).map(o=>({...o,url:o.url||o.sourceUrl,displayTotal:total(o,live)}));
 offers.sort((a,b)=>(a.displayTotal??Infinity)-(b.displayTotal??Infinity)||(a.currency===b.currency?a.price-b.price:a.currency==='CHF'?-1:b.currency==='CHF'?1:0));
 const prices=offers.filter(o=>o.available!==false&&o.shipsToCH!==false&&o.currency==='CHF').map(o=>o.price),totals=offers.map(o=>o.displayTotal).filter(number);
 const sources=(Array.isArray(raw.reviewSources)?raw.reviewSources:[]).filter(r=>r&&validMerchantLink(r.url)&&r.scope==='product');
 const reviews=aggregateReviews(sources);
 return {...raw,id:live?'discovered-'+(index+1):raw.id,live,offers,reviewSources:sources,reviews,lowestItem:prices.length?Math.min(...prices):null,lowestDelivered:totals.length?Math.min(...totals):null,spread:totals.length>1?Math.max(...totals)-Math.min(...totals):null};
}
export function sortComparisons(items,sort){
 const compare=(a,b,direction)=>{if(a==null&&b==null)return 0;if(a==null)return 1;if(b==null)return -1;return direction*(a-b);};
 const list=[...items];
 if(sort==='price-asc'||sort==='price-desc')list.sort((a,b)=>compare(a.lowestItem,b.lowestItem,sort==='price-asc'?1:-1));
 if(sort==='rating')list.sort((a,b)=>compare(a.reviews.rating,b.reviews.rating,-1)||b.reviews.count-a.reviews.count);
 if(sort==='offers')list.sort((a,b)=>b.offers.length-a.offers.length);
 return list;
}
function offerMarkup(o,p,leading,tx){
 const total=o.displayTotal,shipping=o.available===false||o.shipsToCH===false?tx('Delivery unavailable'):o.shipping==null?tx('Shipping unknown'):o.shipping===0?tx('Listed free shipping'):tx('Shipping')+' '+cash(o.shipping,o.currency);
 const date=o.observedAt?' · '+tx(p.live?'Retrieved':'Observed')+' '+o.observedAt.slice(0,10):o.retrievedAt?' · '+tx('Retrieved')+' '+o.retrievedAt+'; '+tx('Exact price date unknown'):'';
 return '<div class="offer'+(leading?' leading':'')+'"><div class="offer-main"><span class="offer-name">'+esc(o.merchant)+'</span><span class="offer-caption">'+esc(shipping)+'</span></div><div class="offer-money"><b>'+esc(cash(o.price,o.currency))+'</b><small>'+esc(total===null?tx('Total unknown'):cash(total)+' '+tx(p.live?'estimated total':'listed total'))+'</small></div><a class="retailer-link" target="_blank" rel="noopener noreferrer" href="'+esc(o.url)+'" data-merchant="'+esc(o.merchant)+'" data-product="'+esc(p.id)+'" aria-label="'+esc(tx('Check source')+' '+o.merchant+' · '+p.name)+'">'+esc(tx(o.linkType==='shopping-result'?'Shopping source':'Visit shop'))+'</a><div class="offer-detail">'+esc(o.seller||o.merchant)+' · '+esc(o.status||'')+esc(date)+(o.budgetStatus==='item-only-within'?' · '+esc(tx('Item within budget; delivery unknown.')):'')+'</div></div>';
}
export function comparisonCard(p,{tx=s=>s,href=null,open=false,importHref=null}={}){
 const {offers,reviews}=p;
 const title=href&&pageLink(href)?'<a href="'+esc(href)+'">'+esc(p.name)+'</a>':esc(p.name);
 const summary=reviews.rating===null?'<span class="rating-missing">'+esc(tx('No sourced product ratings yet'))+'</span>':'<span class="rating-star" aria-hidden="true">★</span> <strong>'+esc(reviews.rating.toFixed(2))+' / 5</strong> <span>'+esc(reviews.count.toLocaleString('en-CH'))+' '+esc(tx('reported ratings'))+'</span>';
 const reviewList=p.reviewSources.map(r=>'<li><a href="'+esc(r.url)+'" target="_blank" rel="noopener noreferrer">'+esc(r.merchant||r.retailer||tx('Review source'))+'</a> · '+esc(r.rating)+' / 5 · '+esc(r.count)+' '+esc(tx('ratings'))+(r.variantScope==='model'?' · '+esc(tx('Model-level')):'')+(r.observed?' · '+esc(r.observed.slice(0,10)):'')+(reviews.sources.includes(r)?'':' · '+esc(tx('Shared pool; excluded')) )+'</li>').join('');
 const sourceLabel=p.live?tx('Discovered product'):tx(p.category||'Product');
 return '<article class="product" id="'+esc(p.id)+'"><div class="product-summary"><div class="product-category">'+esc(sourceLabel)+'</div><h3>'+title+'</h3><p class="variant">'+esc(p.variant)+'</p><div class="rating-row">'+summary+'</div><div class="price-block"><div class="lowest">'+esc(p.lowestItem===null?tx('Unknown'):cash(p.lowestItem))+'<small>'+esc(tx('Lowest advertised item price'))+'</small></div><div class="delivered"><b>'+esc(p.lowestDelivered===null?tx('Unknown'):cash(p.lowestDelivered))+'</b><small>'+esc(tx(p.live?'Lowest estimated delivered total':'Lowest listed delivered total'))+'</small></div></div><div class="comparison-meta"><span>'+offers.length+' '+esc(tx('listings'))+'</span>'+(p.spread>0?'<span>'+esc(cash(p.spread))+' '+esc(tx('delivered-price difference'))+'</span>':'')+(offers.some(o=>o.older)?'<span class="older">'+esc(tx('Older source data'))+'</span>':'')+'</div></div><div class="offers">'+offers.map((o,i)=>offerMarkup(o,p,i===0&&o.displayTotal!==null,tx)).join('')+'</div><div class="card-actions"><button class="small details-toggle" data-details="'+esc(p.id)+'" aria-expanded="'+open+'">'+esc(tx(open?'Hide comparison details':'Comparison details'))+'</button>'+(importHref&&pageLink(importHref)?'<a class="import-link" href="'+esc(importHref)+'">'+esc(tx('Estimate from abroad'))+'</a>':'')+'</div>'+(open?'<div class="expanded-detail"><strong>'+esc(tx('Review evidence'))+'</strong>'+(reviewList?'<p>'+reviews.groupCount+' '+esc(tx('known review pools; count-weighted, not necessarily unique reviewers.'))+'</p><ul class="review-sources">'+reviewList+'</ul>':'<p>'+esc(tx('No sourced product ratings yet'))+'</p>')+(p.live&&p.identity?'<p>'+esc(p.identity)+'</p>':'')+'<strong>'+esc(tx('What to check'))+'</strong><p>'+esc(tx('Confirm exact variant, seller, availability, shipping and final checkout price. Unknown shipping is not free shipping.'))+'</p></div>':'')+'</article>';
}

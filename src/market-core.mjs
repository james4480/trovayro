import {calculateLandedCost,RATES} from './landed-cost.mjs';
const positive=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0;
export function observedTotal(offer){
 if(offer.available===false||offer.currency!=='CHF'||!positive(offer.price)||!positive(offer.shipping))return null;
 return Math.round((offer.price+offer.shipping)*100)/100;
}
export function findProducts(catalog,query='',category='All'){
 query=query.toLowerCase().replace(/kopfhörer|casques?|écouteurs|cuffie|auricolari/g,'headphones').replace(/moins de|jusqu[’']à|sous|sotto|meno di|fino a/g,'under');
 const cleaned=query.toLowerCase().replace(/\b(under|below|budget|less than|max|up to|unter|bis)\s*(?:chf\s*)?\d+(?:[.,]\d+)?\s*(?:chf|francs?)?\b/g,' ');
 const budgetMatch=query.match(/(?:under|below|budget|less than|max|up to|unter|bis)\s*(?:chf\s*)?(\d+(?:[.,]\d+)?)/i);
 const budget=budgetMatch?Number(budgetMatch[1].replace(',','.')):null;
 const ignored=new Set(['find','me','a','an','the','for','compare','best','price','prices','cheap','cheapest','show','what','is','are','i','want','looking','buy','in','switzerland','swiss','recommend','please','good','with','and','to','cost','chf','deal','deals','can','you','some','get','of','shopping','available','à','de','di','der','die','das','für','mir','suche','cherche','trova','un','une','uno']);
 const tokens=cleaned.split(/[^\p{L}\p{N}]+/u).filter(t=>(t.length>1||/^\d$/.test(t))&&!ignored.has(t));
 const rows=catalog.products.filter(p=>category==='All'||p.category===category).map(p=>{
  const hay=[p.name,p.variant,p.category,...p.keywords].join(' ').toLowerCase();
  const score=tokens.filter(t=>hay.includes(t)).length;
  const totals=p.offers.map(observedTotal).filter(v=>v!==null);
  return {p,score,lowest:totals.length?Math.min(...totals):null};
 }).filter(r=>(!tokens.length||r.score===tokens.length)&&(budget===null||(r.lowest!==null&&r.lowest<=budget)));
 rows.sort((a,b)=>b.score-a.score||(a.lowest??Infinity)-(b.lowest??Infinity));
 return {rows,budget,tokens};
}
export function clearanceEstimate(zone,value){
 if(!['EU','WORLD'].includes(zone)||!positive(value))throw Error('Provide an origin and goods value in CHF.');
 return Math.round(Math.min(70,(zone==='EU'?13:16)+0.03*value)*100)/100;
}
export function estimateImport(input){
 let fee=input.clearance;
 if(input.mode!=='prepaid'&&input.feeMode==='post'&&positive(input.item)&&positive(input.customsFX)){
  fee=clearanceEstimate(input.zone,input.item*input.customsFX);
 }
 return calculateLandedCost({...input,clearance:fee,feesConfirmed:false,shippingConfirmed:false,checkoutConfirmed:false});
}
export function parseFX(json,currency){
 if(json.base!==currency||!/^\d{4}-\d{2}-\d{2}$/.test(json.date)||!positive(json.rates?.CHF)||json.rates.CHF===0)throw Error('Invalid reference exchange rate.');
 return {rate:json.rates.CHF,date:json.date};
}
export function validMerchantLink(url){try{const u=new URL(url);return u.protocol==='https:'&&!u.username&&!u.password;}catch{return false;}}
export function trackClick(events,event){
 return [...events.slice(-999),{type:'merchant_click',product:event.product,merchant:event.merchant,at:event.at}];
}

import {couponEstimate} from './pricing-reviews.mjs';
const form=document.getElementById('coupon'),result=document.getElementById('discountResult');
if(form){
 const c=await(await fetch(new URL('./catalog.research.json',import.meta.url))).json(),p=c.products.find(p=>p.id===form.dataset.product);
 const money=x=>new Intl.NumberFormat('en-CH',{style:'currency',currency:'CHF'}).format(x);
 let api=null,run=0;
 try{const u=new URL(document.documentElement.dataset.apiBase);if(u.protocol==='https:'&&!u.username&&!u.password)api=new URL('/api/coupon',u);}catch{}
 const describe=r=>r.ok?'Conditional item price '+money(r.price)+' · Saving '+money(r.saved)+' · '+(r.total===null?'Delivery unknown': 'Estimated delivered total '+money(r.total))+' · Verify eligibility and checkout.':r.reason;
 if(api){
  const note=document.createElement('p');note.className='fine';note.textContent='The estimate may be checked by Trovayro’s hosted calculation API. Only price and discount assumptions are transmitted; any voucher code stays in your browser.';form.append(note);
 }
 form.addEventListener('submit',async e=>{
  e.preventDefault();const id=++run;const data=new FormData(form),num=k=>data.get(k)===''?null:Number(data.get(k));
  const selected=p.offers[Number(data.get('offer'))],offer={price:selected.price,currency:selected.currency,shipping:selected.shipping,available:selected.available};
  const coupon={kind:data.get('kind'),value:num('discount'),minSpend:num('minimum'),cap:num('cap'),expiry:data.get('expiry'),eligible:data.get('eligible')==='on'};
  const r=couponEstimate(offer,coupon);result.textContent=describe(r);
  if(!api||!r.ok)return;
  try{
   const res=await fetch(api,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({offer,coupon}),signal:AbortSignal.timeout(5000)});
   if(!res.ok)throw Error('API unavailable');
   const remote=await res.json();
   if(id!==run)return;
   if(!remote.ok||!['price','saved','total'].every(key=>remote[key]===r[key]))throw Error('API result mismatch');
   result.textContent=describe(remote)+' Hosted API calculation checked.';
  }catch{if(id===run)result.textContent=describe(r)+' Local calculation used; hosted check unavailable.';}
 });
}

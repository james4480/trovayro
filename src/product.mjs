import {couponEstimate} from './pricing-reviews.mjs';
const root=new URL('../',import.meta.url),form=document.getElementById('coupon'),result=document.getElementById('discountResult');
if(form){const c=await(await fetch(new URL('./catalog.research.json',import.meta.url))).json(),p=c.products.find(p=>p.id===form.dataset.product);
const money=x=>new Intl.NumberFormat('en-CH',{style:'currency',currency:'CHF'}).format(x);
form.addEventListener('submit',e=>{e.preventDefault();const data=new FormData(form),num=k=>data.get(k)===''?null:Number(data.get(k));const r=couponEstimate(p.offers[Number(data.get('offer'))],{kind:data.get('kind'),value:num('discount'),minSpend:num('minimum'),cap:num('cap'),expiry:data.get('expiry'),eligible:data.get('eligible')==='on'});
result.textContent=r.ok?'Conditional item price '+money(r.price)+' · Saving '+money(r.saved)+' · '+(r.total===null?'Delivery unknown': 'Estimated delivered total '+money(r.total))+' · Verify eligibility and checkout.':r.reason;});}

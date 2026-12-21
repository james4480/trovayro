import {createHash} from 'node:crypto';
const day=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const money=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0;
export function promotionBatch(records,today=new Date().toISOString().slice(0,10)){
 if(!Array.isArray(records)||records.length>100||!day(today))throw Error('Invalid promotion input');
 const batch=[],rejected=[];
 for(const p of records){
  try{
   if(!p||!/^[a-z0-9-]{1,100}$/.test(p.productId)||p.termsReviewed!==true||p.displayAllowed!==true)throw Error('Review exact product terms and display permission first');
   const u=new URL(p.url);if(u.protocol!=='https:'||u.username||u.password||u.port||u.hostname!==p.merchantDomain||!u.hostname.includes('.'))throw Error('Merchant terms URL must match its domain');
   if(!day(p.validFrom)||!day(p.validUntil)||p.validFrom>today||p.validUntil<today||p.validFrom>p.validUntil)throw Error('Offer is not demonstrably active');
   if(!['newsletter','new-account','voucher','membership','unconditional'].includes(p.eligibility)||!['percent','fixed'].includes(p.kind)||!money(p.value)||p.value===0||(p.kind==='percent'&&p.value>100)||!money(p.minSpend??0)||!money(p.cap??0)||typeof p.description!=='string'||!p.description.trim()||p.description.length>500)throw Error('Invalid promotion or conditions');
   const data={merchant:p.merchantDomain,description:p.description,kind:p.kind,value:p.value,eligibility:p.eligibility,minSpend:p.minSpend??null,cap:p.cap??null,validFrom:p.validFrom,validUntil:p.validUntil,url:u.href,conditional:true,checkoutConfirmed:false};
   const id=createHash('sha256').update(JSON.stringify([p.productId,data,today])).digest('hex').slice(0,32);
   batch.push({sql:"INSERT INTO promotion_observations(id,product_id,merchant_key,observed_at,valid_until,state,payload) VALUES(?,?,?,?,?,'verified',?) ON CONFLICT(id) DO NOTHING",params:[id,p.productId,p.merchantDomain,today,p.validUntil,JSON.stringify(data)]});
  }catch(e){rejected.push({index:batch.length+rejected.length,reason:e.message});}
 }
 return {batch,rejected};
}

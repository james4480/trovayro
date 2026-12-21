const valid=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0;
const rounded=x=>Math.round(x*100)/100;
export function couponEstimate(offer,coupon,today=new Date().toISOString().slice(0,10)){
 if(!offer||offer.currency!=='CHF'||!valid(offer.price)||offer.available===false)return {ok:false,reason:'No eligible CHF item price.'};
 if(!coupon||coupon.eligible!==true)return {ok:false,reason:'Confirm eligibility for this estimate.'};
 if(!valid(coupon.value)||coupon.value===0||!['percent','fixed'].includes(coupon.kind)||(coupon.kind==='percent'&&coupon.value>100))return {ok:false,reason:'Enter a valid discount.'};
 if(coupon.expiry&&(!/^\d{4}-\d{2}-\d{2}$/.test(coupon.expiry)||coupon.expiry<today))return {ok:false,reason:'Discount expired or date invalid.'};
 if(coupon.minSpend!=null&&(!valid(coupon.minSpend)||offer.price<coupon.minSpend))return {ok:false,reason:'Minimum eligible spend not reached.'};
 if(coupon.cap!=null&&!valid(coupon.cap))return {ok:false,reason:'Invalid discount cap.'};
 const amount=coupon.kind==='percent'?offer.price*coupon.value/100:coupon.value;
 const saved=rounded(Math.min(offer.price,amount,coupon.cap??Infinity)),price=rounded(offer.price-saved);
 return {ok:true,original:offer.price,saved,price,total:valid(offer.shipping)?rounded(price+offer.shipping):null,conditional:true};
}
export function aggregateReviews(records){
 const pools=new Map();
 for(const r of records){if(!r||!r.group||r.scope!=='product'||!Number.isInteger(r.count)||r.count<=0||!valid(r.rating)||r.rating>5)continue;
 const previous=pools.get(r.group);if(!previous||String(r.observed)>String(previous.observed)||r.observed===previous.observed&&r.count>previous.count)pools.set(r.group,r);}
 const sources=[...pools.values()],count=sources.reduce((n,r)=>n+r.count,0);
 return {rating:count?Math.round(sources.reduce((n,r)=>n+r.rating*r.count,0)/count*100)/100:null,count,sources,groupCount:sources.length};
}

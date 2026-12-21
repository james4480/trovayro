export const SEO_POLICY={maxAgeHours:24,minimumComparableMerchants:2};
export function eligibleOffer(o,now=Date.now()){
 return !!(o?.displayAllowed===true && o?.exactVariant===true && o?.sourceUrl && o?.productUrl && /^https:\/\//.test(o.productUrl) && o.currency==='CHF' && o.availability==='in_stock' && Number.isFinite(o.price) && o.price>=0 && Number.isFinite(o.shipping) && o.shipping>=0 && Number.isFinite(Date.parse(o.observedAt)) && Date.parse(o.observedAt)<=now && now-Date.parse(o.observedAt)<=SEO_POLICY.maxAgeHours*3600000);
}
export function canIndexProduct(p,now=Date.now()){
 return p.demo===false&&p.editorialApproved===true&&p.identityVerified===true&&p.gtin&&new Set((p.verifiedOffers||[]).filter(o=>eligibleOffer(o,now)).map(o=>o.merchantDomain)).size>=SEO_POLICY.minimumComparableMerchants;
}
export function productStructuredData(p,canonical,now=Date.now()){
 if(!canIndexProduct(p,now))return null;
 const offers=p.verifiedOffers.filter(o=>eligibleOffer(o,now));
 // AggregateOffer is a product-snippet candidate, not proof of Merchant Listing eligibility.
 const prices=offers.map(o=>o.price);
 return {'@context':'https://schema.org','@type':'Product',name:p.name,description:p.spec,gtin:p.gtin,url:canonical,offers:{'@type':'AggregateOffer',priceCurrency:'CHF',lowPrice:Math.min(...prices).toFixed(2),highPrice:Math.max(...prices).toFixed(2),offerCount:offers.length}};
}

import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {canonicalProductURL,linkContext,estimateFromListing,vatBreakdown,parsePastedPrice} from '../src/import-core.mjs';
import {parseStructuredOffer,lookupProduct} from '../scripts/product-lookup.mjs';
const registry=JSON.parse(fs.readFileSync(new URL('../data/import.research.json',import.meta.url)));
const link=registry.listings[0].url;
test('exact German product link prefilled with observed price, published Swiss shipping, and conditional VAT',()=>{const c=linkContext(link+'?utm_source=test',registry);assert.equal(c.match.price,524.99);assert.equal(c.match.shipping,14.99);assert.equal(c.match.foreignVatRate,19);assert.equal(c.match.shippingConfirmed,false);});
test('no false product variant matching and no foreign free shipping assumption',()=>{assert.equal(linkContext(link+'?variant=999',registry).match,null);assert.equal(linkContext('https://www.bike-discount.de/de/another-product',registry).match,null);assert.equal(linkContext(registry.listings[1].url,registry).match.shipping,null);assert.throws(()=>canonicalProductURL('http://localhost/private'));assert.throws(()=>canonicalProductURL('https://127.0.0.1/private'));});
test('foreign VAT removed only by explicit selection',()=>{assert.deepEqual(vatBreakdown({listedPrice:119,vatTreatment:'as-listed'}),{item:119,foreignVAT:0});assert.deepEqual(vatBreakdown({listedPrice:119,vatTreatment:'removed',foreignVatRate:19}),{item:100,foreignVAT:0});assert.deepEqual(vatBreakdown({listedPrice:119,vatTreatment:'retained-separated',foreignVatRate:19}),{item:100,foreignVAT:19});});
const defaults={listedPrice:119,vatTreatment:'removed',foreignVatRate:19,mode:'recipient',feeMode:'post',zone:'EU',duty:0,paymentFX:1,customsFX:1,shipping:null};
test('missing shipping is unknown and optional low/high scenario is explicit',()=>{assert.equal(estimateFromListing(defaults).result.total,null);const r=estimateFromListing({...defaults,shippingScenario:[15,35]});assert.equal(r.kind,'scenario');assert.ok(r.low.total<r.high.total);assert.equal(r.low.rankable,false);});
test('quoted shipping produces non-rankable estimate and prepaid mode does not remove tax twice',()=>{const r=estimateFromListing({...defaults,shipping:15});assert.equal(r.kind,'estimate');assert.ok(r.result.total>115);assert.equal(r.result.rankable,false);assert.equal(vatBreakdown({listedPrice:119,vatTreatment:'removed',foreignVatRate:19,mode:'prepaid'}).item,119);});
test('German price punctuation is handled without guessing ambiguity',()=>{assert.equal(parsePastedPrice('€ 524,99','EUR'),524.99);assert.equal(parsePastedPrice('1.234,56 EUR','EUR'),1234.56);assert.throws(()=>parsePastedPrice('from 524.99','EUR'));});
test('structured offer parser rejects ambiguous variants and never interprets domestic shipping',()=>{
 const p={'@type':'Product',name:'Test device',offers:{'@type':'Offer',price:'119.99',priceCurrency:'EUR',shippingDetails:{shippingRate:{value:0}}}};
 const wrap=x=>'<script type="application/ld+json">'+JSON.stringify(x)+'</script>';
 assert.deepEqual(parseStructuredOffer(wrap(p)),{name:'Test device',price:119.99,currency:'EUR',shipping:null,source:'merchant Product/Offer structured data; verify checkout'});
 assert.equal(parseStructuredOffer(wrap([p,p])),null);assert.equal(parseStructuredOffer(wrap({...p,offers:{'@type':'AggregateOffer',lowPrice:'99',priceCurrency:'EUR'}})),null);
});
test('lookup never fetches unapproved merchant or dynamic query; refuses redirects',async()=>{
 const no=await lookupProduct(link,{approvedHosts:[],fetcher:()=>{throw Error('must not fetch')}});assert.equal(no.offer,null);
 const p={'@type':'Product',name:'Test device',offers:{'@type':'Offer',price:'119.99',priceCurrency:'EUR'}};
 const hit=await lookupProduct('https://www.merchant.test/product',{approvedHosts:['merchant.test'],fetcher:async(url,opts)=>{assert.equal(opts.redirect,'error');return new Response('<script type="application/ld+json">'+JSON.stringify(p)+'</script>',{headers:{'Content-Type':'text/html'}});}});
 assert.equal(hit.offer.price,119.99);
});

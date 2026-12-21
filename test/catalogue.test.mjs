import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {researchBatch,authorizedBatch} from '../scripts/catalogue-ingest.mjs';
import {getCatalogue,getProduct,catalogueStatus} from '../src/catalogue-api.mjs';
import {handleRequest} from '../src/worker.mjs';
const sqlite=await import('node:sqlite').catch(()=>null);
const read=async name=>JSON.parse(await fs.readFile(new URL('../data/'+name,import.meta.url),'utf8'));
const research=await read('catalog.research.json'),reviews=await read('reviews.research.json'),expansion=await read('catalog.expansion.2026-12-21.json');
async function fixture(){
 const db=new sqlite.DatabaseSync(':memory:');
 db.exec(await fs.readFile(new URL('../db/001-catalogue.sql',import.meta.url),'utf8'));
 const apply=batch=>batch.forEach(({sql,params})=>db.prepare(sql).run(...params));
 const a=researchBatch(research,reviews);apply(a.batch);apply(a.batch);apply(researchBatch(expansion,{}).batch);
 const adapter={prepare(sql){const s=db.prepare(sql);return {bind(...params){return {async all(){return {results:s.all(...params)}}}},async all(){return {results:s.all()}}}}};
 return {db,adapter,apply};
}
test('database seed is idempotent, dates and unknown shipping preserved', {skip:!sqlite},async()=>{
 const {db,adapter}=await fixture();const s=await catalogueStatus(adapter);
 assert.deepEqual([s.products,s.offers,s.reviews,s.verifiedIdentities,s.verifiedPromotions],[9,19,6,0,0]);
 assert.equal(s.indexingEnabled,false);
 const product=await getProduct(adapter,'garmin-forerunner-970-black');
 assert.equal(product.product.offers.length,3);assert.equal(product.indexable,false);
 assert.ok(product.product.offers.every(o=>o.checkoutConfirmed===false&&o.observedAt===null&&o.older===true));
 assert.equal(product.product.offers.filter(o=>o.shipping===null).length,2);
 const sony=await getProduct(adapter,'sony-xm5');assert.equal(sony.reviews.count,3149);
 const airpods=await getProduct(adapter,'airpods-pro-3');assert.equal(airpods.reviews.count,1797);
 await assert.rejects(getProduct(adapter,'../invalid'),{status:400});
 await assert.rejects(getProduct(adapter,'missing'),{status:404});db.close();
});
test('database search matches newly discovered retailers, respects budget and category', {skip:!sqlite},async()=>{
 const {db,adapter}=await fixture();
 const a=await getCatalogue(adapter,{query:'Forerunner 970'});assert.equal(a.products[0].id,'garmin-forerunner-970-black');
 const b=await getCatalogue(adapter,{query:'Kopfhörer unter CHF 250'});assert.ok(b.products.some(p=>p.id==='sony-xm5'));assert.ok(!b.products.some(p=>p.id==='sony-xm6-black'));
 assert.equal((await getCatalogue(adapter,{query:'uniqueunmatchedtoken'})).products.length,0);
 assert.equal((await getCatalogue(adapter,{query:'Forerunner 970',category:'Audio'})).products.length,0);
 await assert.rejects(getCatalogue(adapter,{query:'x'.repeat(401)}),{status:400});db.close();
});
test('new approved retailer can be ingested, but missing permission or exact identity cannot', {skip:!sqlite},async()=>{
 const {db,adapter,apply}=await fixture();
 const merchant={domain:'new-retailer.example.org',displayAllowed:true,permissionReference:'test permission (fixture)'};
 const csv='gtin,mpn,sku,name,condition,currency,price,shipping,availability,product_url,observed_at\n4006381333931,TEST-X,fixture,Test X,new,CHF,99,,in_stock,https://new-retailer.example.org/product,2026-12-21T11:00:00Z';
 const now=Date.parse('2026-12-21T12:00:00Z'),approvals={'04006381333931':{identityVerified:true,editorialApproved:true,mpn:'TEST-X',name:'Test X',variant:'Fixture only',category:'Other',keywords:['test'] }};
 assert.equal(authorizedBatch(csv,merchant,{},now).accepted,0);
 assert.equal(authorizedBatch(csv,{...merchant,displayAllowed:false},approvals,now).accepted,0);
 const batch=authorizedBatch(csv,merchant,approvals,now);assert.equal(batch.accepted,1);apply(batch.batch);
 const p=await getProduct(adapter,'gtin-04006381333931');assert.equal(p.product.identityState,'verified');assert.equal(p.product.offers[0].merchant,merchant.domain);assert.equal(p.product.offers[0].shipping,null);assert.equal(p.indexable,false);db.close();
});
test('worker exposes only read catalogue endpoints and distinguishes live search', {skip:!sqlite},async()=>{
 const {db,adapter}=await fixture();const env={CATALOGUE:adapter};
 const request=(p,body)=>handleRequest(new Request('https://api.example'+p,body?{method:'POST',headers:{'Content-Type':'application/json',Origin:'https://james4480.github.io'},body:JSON.stringify(body)}:{}),env);
 assert.equal((await(await request('/api/catalog/status')).json()).products,9);
 assert.equal((await(await request('/api/search')).json()).catalogue,true);
 const res=await request('/api/catalog/search',{query:'Forerunner 970'});assert.equal(res.status,200);assert.equal((await res.json()).products[0].id,'garmin-forerunner-970-black');
 assert.equal((await request('/api/catalog/products/garmin-forerunner-970-black')).status,200);
 assert.equal((await request('/api/catalog/write',{id:'bad'})).status,404);
 assert.equal((await request('/api/search',{query:'new product'})).status,503);db.close();
});
test('promotions require reviewed official terms, expiry and permission; not applied automatically', {skip:!sqlite},async()=>{
 const {promotionBatch}=await import('../scripts/promotion-ingest.mjs');
 const {db,adapter,apply}=await fixture();
 const promo={productId:'sony-xm5',merchantDomain:'merchant.example.org',url:'https://merchant.example.org/promotion',termsReviewed:true,displayAllowed:true,validFrom:'2026-01-01',validUntil:'2099-01-01',eligibility:'newsletter',kind:'percent',value:5,description:'TEST ONLY – newsletter eligibility required'};
 const bad=promotionBatch([{...promo,validUntil:null},{...promo,url:'https://unrelated.example.org/'},{...promo,validUntil:'2026-10-01'},{...promo,displayAllowed:false}],'2026-12-21');assert.equal(bad.batch.length,0);assert.equal(bad.rejected.length,4);
 const result=promotionBatch([promo],'2026-12-21');assert.equal(result.batch.length,1);apply(result.batch);
 const p=await getProduct(adapter,'sony-xm5');assert.equal(p.promotions.length,1);assert.equal(p.promotions[0].conditional,true);assert.equal(p.promotions[0].checkoutConfirmed,false);assert.equal(p.product.offers[0].price,199);db.close();
});
test('saved search returns the same sourced weighted review summary as product details', {skip:!sqlite},async()=>{
 const {db,adapter}=await fixture();
 const r=await getCatalogue(adapter,{query:'Sony WH-1000XM5'});
 assert.equal(r.products.length,1);assert.equal(r.products[0].reviewSummary.rating,4.5);assert.equal(r.products[0].reviewSummary.count,3149);
 const airpods=await getCatalogue(adapter,{query:'AirPods Pro 3'});assert.equal(airpods.products[0].reviewSummary.count,1797);db.close();
});

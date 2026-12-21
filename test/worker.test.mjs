import test from 'node:test';
import assert from 'node:assert/strict';
import {handleRequest} from '../src/worker.mjs';
const base='https://trovayro-api.example';
const origin='https://james4480.github.io';
const get=(path,headers={})=>handleRequest(new Request(base+path,{headers}));
const post=(path,data,headers={})=>handleRequest(new Request(base+path,{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(data)}));
test('hosted API health is honest; live search is deliberately unavailable',async()=>{
 const h=await get('/api/health');assert.equal(h.status,200);assert.equal((await h.json()).liveDiscovery,false);
 const r=await get('/api/search',{Origin:origin});assert.equal(r.headers.get('Access-Control-Allow-Origin'),origin);assert.equal((await r.json()).enabled,false);
 const p=await post('/api/search',{query:'new product'});assert.equal(p.status,503);
});
test('credential-free API returns conditional voucher estimate, not verification',async()=>{
 const r=await post('/api/coupon',{offer:{price:1000,shipping:10,currency:'CHF'},coupon:{value:5,kind:'percent',eligible:true}});
 assert.equal(r.status,200);const d=await r.json();assert.equal(d.price,950);assert.equal(d.total,960);assert.equal(d.conditional,true);
});
test('credential-free import calculator never ranks user provided estimate as checkout verified',async()=>{
 const r=await post('/api/landed-cost',{item:100,shipping:20,paymentFX:1,customsFX:1,clearance:15,duty:0,shippingConfirmed:true,feesConfirmed:true});
 const d=await r.json();assert.equal(r.status,200);assert.equal(d.rankable,false);assert.equal(d.total,145.94);
});
test('deduplicates supplied review pools and ignores unverified merchant-level reviews',async()=>{
 const rec=(group,count,rating,scope='product')=>({group,count,rating,scope,observed:'2026-12-21'});
 const r=await post('/api/reviews/aggregate',{records:[rec('shared',20,4),rec('shared',20,4),rec('other',10,5),rec('store',300,1,'merchant')]});
 const d=await r.json();assert.equal(d.count,30);assert.equal(d.rating,4.33);assert.equal(d.groupCount,2);
});
test('CORS origin, size, bad JSON, and methods are bounded',async()=>{
 assert.equal((await post('/api/coupon',{}, {Origin:'https://other.example'})).status,403);
 assert.equal((await post('/api/coupon',{large:'x'.repeat(33000)})).status,413);
 assert.equal((await handleRequest(new Request(base+'/api/coupon',{method:'POST',headers:{'Content-Type':'application/json'},body:'{'}))).status,400);
 assert.equal((await get('/api/coupon')).status,405);
 assert.equal((await get('/api/health?q=private')).status,400);
 const opt=await handleRequest(new Request(base+'/api/coupon',{method:'OPTIONS',headers:{Origin:origin}}));assert.equal(opt.status,204);
});

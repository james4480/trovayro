import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {findProducts,observedTotal,estimateImport,clearanceEstimate,parseFX,validMerchantLink,trackClick} from '../src/market-core.mjs';
const cat=JSON.parse(fs.readFileSync(new URL('../data/catalog.research.json',import.meta.url)));
test('budget and natural language matches sourced products only',()=>{assert.deepEqual(findProducts(cat,'Find headphones under CHF 250').rows.map(x=>x.p.id),['airpods-pro-3','sony-xm5']);assert.equal(findProducts(cat,'spaceship').rows.length,0);assert.equal(findProducts(cat,'Midea PortaSplit').rows[0].p.id,'midea-portasplit');});
test('missing shipping or unavailable stock never ranks',()=>{assert.equal(observedTotal(cat.products[1].offers[0]),null);assert.equal(observedTotal(cat.products[2].offers[1]),null);});
test('clearance caps and missing shipping',()=>{assert.equal(clearanceEstimate('EU',200),19);assert.equal(clearanceEstimate('WORLD',5000),70);assert.equal(estimateImport({item:200,shipping:null,paymentFX:1,customsFX:1,duty:0,feeMode:'post',zone:'EU'}).total,null);});
test('estimated imported offer is never rankable',()=>{const r=estimateImport({item:200,shipping:15,paymentFX:1,customsFX:1,duty:0,feeMode:'post',zone:'EU'});assert.equal(r.clearance,19);assert.equal(r.rankable,false);assert.equal(r.vat,18.95);});
test('reference rates and secure merchant links',()=>{assert.deepEqual(parseFX({base:'EUR',date:'2026-12-21',rates:{CHF:0.93}},'EUR'),{rate:.93,date:'2026-12-21'});assert.throws(()=>parseFX({base:'USD',date:'2026-12-21',rates:{CHF:0.93}},'EUR'));assert.equal(validMerchantLink('javascript:bad()'),false);assert.equal(trackClick([],{product:'p',merchant:'m',at:'today'}).length,1);});
import {suggestProducts} from '../scripts/assistant-api.mjs';
import {refreshFeed} from '../scripts/refresh-feeds.mjs';
test('model output cannot add unsourced products or override a budget',async()=>{
 const ids=await suggestProducts({query:'anything under CHF 250',catalog:cat,key:'mock',model:'mock',fetcher:async(_url,req)=>{assert.equal(JSON.parse(req.body).store,false);return {ok:true,json:async()=>({output:[{content:[{type:'output_text',text:'["sony-xm5","midea-portasplit","invented"]'}]}]})}}});
 assert.deepEqual(ids,['sony-xm5']);
});
test('feed refresh requires partner permission and never follows redirects',async()=>{
 await assert.rejects(refreshFeed({sourceUrl:'https://merchant.test/feed'}),/permission/);
 const result=await refreshFeed({displayAllowed:true,permissionReference:'TEST',sourceUrl:'https://merchant.test/feed',allowedFeedHost:'merchant.test'},{fetcher:async(url,req)=>{assert.equal(req.redirect,'error');return new Response('gtin,name\ninvalid,Example');}});
 assert.equal(result.accepted.length,0);assert.equal(result.rejected.length,1);
});

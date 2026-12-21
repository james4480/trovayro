import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createDiscovery,parseSearch,parseAIResponse,rankDiscovery} from '../scripts/discovery.mjs';
import {comparisonModel,comparisonCard,sortComparisons} from '../src/comparison-card.mjs';
import {findProducts} from '../src/market-core.mjs';
// Synthetic provider fixtures ONLY. Product names illustrate user queries;
// prices, merchants and rating values are invented test data, never published.
const source=(name,product)=>'https://'+name+'.example.org/'+product;
const shop=(name,product,price,shipping=null)=>({merchant:name,seller:name,title:product,url:source(name,product),price,currency:'CHF',condition:'new',shipping,shipsToCH:shipping===null?null:true,available:shipping===null?null:true});
const rating=(name,product,r,count,sharedPool=null)=>({merchant:name,url:source(name,product),scope:'product',variantScope:'model',scale:5,rating:r,count,sharedPool});
const pixel={name:'Google Pixel 10',variant:'Black · 128 GB',category:'Phones',offers:[shop('fixture-shop-a','pixel10',700,10),shop('fixture-shop-b','pixel10',680)],reviews:[rating('fixture-review-a','pixel10',4.5,100,'pool-a'),rating('fixture-review-b','pixel10',4.5,100,'pool-a'),rating('fixture-review-c','pixel10',4,50)]};
const galaxy={name:'Samsung Galaxy',variant:'Black · 256 GB',category:'Phones',offers:[shop('fixture-shop-z','galaxy',600,0)],reviews:[rating('fixture-review-z','galaxy',4.8,1000)]};
const makeResponse=(products,extra=[])=>({output:[{type:'web_search_call',status:'completed'},{type:'message',content:[{type:'output_text',text:JSON.stringify({products}),annotations:[...products.flatMap(x=>[...x.offers,...x.reviews]).map(x=>x.url),...extra].map(url=>({type:'url_citation',url}))}]}]});
test('exact-product query needs no catalogue or predetermined retailer',async()=>{
 let query;
 const d=createDiscovery({openAIKey:'fixture',openAIModel:'fixture',fetcher:async(_u,req)=>{query=JSON.parse(JSON.parse(req.body).input).query;return {ok:true,json:async()=>makeResponse([pixel])}}});
 const r=await d.search({query:'Google Pixel 10 Black'});
 assert.equal(query,'Google Pixel 10 Black');assert.equal(r.products.length,1);assert.equal(r.products[0].name,pixel.name);
 assert.equal(r.products[0].offers.length,2);assert.equal(r.products[0].reviewSummary.rating,4.33);assert.equal(r.products[0].reviewSummary.count,150);
 const card=comparisonModel(r.products[0],{live:true});assert.equal(card.lowestItem,680);assert.equal(card.lowestDelivered,710);assert.equal(card.reviews.rating,4.33);
});
test('broad search shows distinct model cards using same renderer and weighted review fields',async()=>{
 const d=createDiscovery({openAIKey:'fixture',openAIModel:'fixture',fetcher:async()=>({ok:true,json:async()=>makeResponse([pixel,galaxy])})});
 const r=await d.search({query:'Android phone'});const products=r.products.map((p,index)=>comparisonModel(p,{live:true,index}));
 assert.equal(products.length,2);assert.equal(sortComparisons(products,'rating')[0].name,galaxy.name);assert.equal(sortComparisons(products,'price-asc')[0].name,galaxy.name);
 const markup=products.map(p=>comparisonCard(p,{open:true})).join('');
 assert.equal((markup.match(/class="rating-row"/g)||[]).length,2);assert.match(markup,/4\.33 \/ 5/);assert.match(markup,/4\.80 \/ 5/);assert.match(markup,/Shared pool; excluded/);assert.match(markup,/Unknown|Total unknown/);
});
test('AI variant deduplication does not merge different colour or storage',()=>{
 const r=parseAIResponse(makeResponse([pixel,{...pixel,offers:[shop('other-fixture-shop','pixel10',699,0)]},{...pixel,variant:'White · 256 GB',offers:[shop('white-fixture','pixel10-white',750,0)],reviews:[]}]));
 assert.equal(r.length,2);assert.equal(r[0].offers.length,3);assert.equal(r[0].reviewSummary.count,150);
});
test('uncited, store-level, malformed or unscoped ratings are omitted',()=>{
 const invalid=[{...rating('not-cited','pixel10',5,99),url:'https://untrusted.example.org/no-evidence'},{...rating('own-store','pixel10',5,999),scope:'merchant'},{...rating('other','pixel10',5,999),variantScope:'other-model'},{...rating('badscale','pixel10',5,999),scale:10},{...rating('badcount','pixel10',5,-1)}];
 const payload=makeResponse([{...pixel,reviews:invalid}]);
 payload.output[1].content[0].annotations=payload.output[1].content[0].annotations.filter(a=>!a.url.includes('untrusted.'));
 const p=parseAIResponse(payload)[0];assert.equal(p.reviewSources.length,0);assert.equal(p.reviewSummary.rating,null);
});
test('saved data and live data use identical comparison classes with accurate labels',()=>{
 const saved=comparisonModel({id:'fixture-saved',name:pixel.name,variant:pixel.variant,offers:pixel.offers,reviewSources:[]});
 const live=comparisonModel(rankDiscovery(parseAIResponse(makeResponse([pixel])),parseSearch({query:'Pixel 10'}))[0],{live:true});
 for(const className of ['product','rating-row','price-block','offer','card-actions']){
  assert.ok(comparisonCard(saved).includes('class="'+className));assert.ok(comparisonCard(live).includes('class="'+className));
 }
 assert.match(comparisonCard(saved),/No sourced product ratings yet/);assert.match(comparisonCard(live),/Lowest estimated delivered total/);
});
test('fallback cannot mistake a black iPhone or Samsung for a missing Google Pixel',async()=>{
 const catalog=JSON.parse(await fs.readFile(new URL('../data/catalog.research.json',import.meta.url),'utf8'));
 assert.equal(findProducts(catalog,'Google Pixel 10 Black').rows.length,0);
 assert.deepEqual(findProducts(catalog,'Android phone').rows.map(x=>x.p.id),['galaxy-s26']);
});

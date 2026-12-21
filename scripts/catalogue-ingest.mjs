// Generate parameterized D1 batches for reviewed observations. Never publishes
// user submissions or external data automatically. Run using authorized D1 access.
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {processFeed,validGTIN} from './feed.mjs';
const hash=(parts)=>createHash('sha256').update(JSON.stringify(parts)).digest('hex').slice(0,32);
const json=x=>JSON.stringify(x);
const text=x=>typeof x==='string'&&x.trim().length>0&&x.length<=500;
const date=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}/.test(x)&&Number.isFinite(Date.parse(x));
const secure=x=>{try{const u=new URL(x);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!/^\d|localhost|\[/.test(u.hostname)&&u.hostname.includes('.')&&!/\.(local|internal)$/.test(u.hostname);}catch{return false;}};
const amount=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=1e7;
const categories=new Set(['Audio','Phones','Gaming','Home & living','Sports & outdoors','Computing','Other']);
const stmt=(sql,params)=>({sql,params});
function productStatement(p,at,state='research'){
 const key=[p.name,p.variant,p.category,...p.keywords].join(' ').toLowerCase();
 // Never downgrade already verified identity or overwrite product metadata with research.
 return stmt('INSERT INTO products(id,name,variant,category,search_text,gtin,mpn,identity_state,editorial_approved,payload,created_at) VALUES(?,?,?,?,?,?,?,?,?, ?,?) ON CONFLICT(id) DO NOTHING',
 [p.id,p.name,p.variant,p.category,key,p.gtin??null,p.mpn??null,state,p.editorialApproved===true?1:0,json({...p,offers:undefined}),at]);
}
function offerStatement(p,o,at,state='research'){
 const key=hash([o.merchant,o.seller??o.merchant,o.url]);
 const observed=o.observedAt??(o.older?null:at);
 const id=hash([p.id,key,observed,at,o.price,o.shipping,o.available]);
 return stmt('INSERT INTO offer_observations(id,product_id,retailer_key,retrieved_at,observed_at,evidence_state,payload) VALUES(?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING',
 [id,p.id,key,at,observed,state,json({...o,observedAt:observed,retrievedAt:at,evidenceState:state,checkoutConfirmed:false})]);
}
export function researchBatch(catalog,reviews){
 if(!date(catalog.retrieved)||!Array.isArray(catalog.products)||catalog.products.length>500)throw Error('Invalid research catalogue');
 const batch=[],ids=new Set();let offers=0,ratings=0;
 for(const p of catalog.products){
  if(!/^[a-z0-9-]{1,100}$/.test(p.id)||ids.has(p.id)||!text(p.name)||!text(p.variant)||!text(p.category)||!Array.isArray(p.keywords)||!Array.isArray(p.offers))throw Error('Invalid research product');
  ids.add(p.id);batch.push(productStatement({...p,editorialApproved:false,gtin:undefined,mpn:undefined},catalog.retrieved));
  for(const o of p.offers){
   if(!text(o.merchant)||!text(o.seller)||!secure(o.url)||o.currency!=='CHF'||!amount(o.price)||(o.shipping!==null&&!amount(o.shipping)))throw Error('Invalid research offer');
   batch.push(offerStatement(p,o,catalog.retrieved));offers++;
  }
  for(const r of reviews[p.id]||[]){
   if(!text(r.group)||r.scope!=='product'||!Number.isSafeInteger(r.count)||r.count<1||r.count>10000000||!amount(r.rating)||r.rating>5||!date(r.observed)||!secure(r.url))throw Error('Invalid review observation');
   const id=hash([p.id,r.group,r.url,r.observed,r.count,r.rating]);
   batch.push(stmt('INSERT INTO review_observations(id,product_id,review_group,observed_at,payload) VALUES(?,?,?,?,?) ON CONFLICT(id) DO NOTHING',[id,p.id,r.group,r.observed,json(r)]));ratings++;
  }
 }
 batch.push(stmt('INSERT INTO ingest_runs(id,source_kind,created_at,accepted,rejected,note) VALUES(?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING',[hash(['research',catalog.retrieved,catalog.products.map(p=>p.id)]),'research',catalog.retrieved,offers+ratings,0,'Dated research only; no merchant feed permissions or checkout confirmation claimed.']));
 return {batch,summary:{products:ids.size,offers,reviews:ratings}};
}
// Authorized feed path. Approval records are supplied by an operator after
// verifying the exact GTIN/MPN and written display permission. The ingestion
// path is not a public API and rejects unknown variants, not just merchants.
export function authorizedBatch(csv,merchant,approvals,now=Date.now()){
 const result=processFeed(csv,merchant,now),batch=[];let accepted=0;
 for(const record of result.accepted){
  const p=approvals[record.gtin];
  if(!p||p.identityVerified!==true||p.editorialApproved!==true||!validGTIN(record.gtin)||p.mpn!==record.mpn||!text(p.name)||!text(p.variant)||!categories.has(p.category)||!Array.isArray(p.keywords)||p.keywords.some(k=>!text(k))){result.rejected.push({sku:record.sku,reason:'Exact GTIN/MPN identity and editorial approval missing'});continue;}
  const product={id:'gtin-'+record.gtin,name:p.name,variant:p.variant,category:p.category,keywords:p.keywords,gtin:record.gtin,mpn:record.mpn,editorialApproved:true};
  batch.push(productStatement(product,record.observedAt,'verified'));
  // A standard feed does not certify shipping to an actual Swiss address.
  // Do not set checkoutConfirmed or SEO-eligible based on feed alone.
  batch.push(offerStatement(product,{merchant:merchant.domain,seller:merchant.domain,url:record.productUrl,currency:record.currency,price:record.price,shipping:record.shipping,available:record.availability==='in_stock'?true:record.availability==='out_of_stock'?false:null,status:'Authorized feed observation; delivery scope and checkout unconfirmed',observedAt:record.observedAt},record.observedAt,'authorized'));accepted++;
 }
 return {batch,accepted,rejected:result.rejected};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [mode,a,b,c]=process.argv.slice(2);
 if(mode==='research'){const result=researchBatch(JSON.parse(await fs.readFile(a,'utf8')),JSON.parse(await fs.readFile(b,'utf8')));console.log(JSON.stringify(result));}
 else if(mode==='authorized'){const result=authorizedBatch(await fs.readFile(a,'utf8'),JSON.parse(await fs.readFile(b,'utf8')),JSON.parse(await fs.readFile(c,'utf8')));console.log(JSON.stringify(result));}
 else throw Error('Use research catalog.json reviews.json or authorized feed.csv merchant.json approvals.json');
}

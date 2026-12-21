import {findProducts,validMerchantLink} from './market-core.mjs';
import {aggregateReviews} from './pricing-reviews.mjs';
const parse=x=>JSON.parse(x);
const maxProducts=40;
const maxCandidates=80;
const maxOffers=24;
const queryError=(message,status=400)=>Object.assign(Error(message),{status});
const validId=id=>typeof id==='string'&&/^[a-z0-9-]{1,100}$/.test(id);
const cats=new Set(['All','Audio','Phones','Gaming','Home & living','Sports & outdoors','Computing','Other']);
async function all(db,sql,params=[]){const stmt=db.prepare(sql);return (await (params.length?stmt.bind(...params):stmt).all()).results;}
function offer(row,now){
 const p=parse(row.payload);if(!validMerchantLink(p.url))return null;
 const observed=row.observed_at,ts=Date.parse(observed);
 return {...p,observedAt:observed,retrievedAt:row.retrieved_at,evidenceState:row.evidence_state,older:p.older===true||!Number.isFinite(ts)||now-ts>24*3600000,checkoutConfirmed:false};
}
async function hydrate(db,products,now=Date.now()){
 if(!products.length)return [];
 const ids=products.map(p=>p.id),slots=ids.map(()=>'?').join(',');
 // Limit each product to one latest observation per retailer/seller/listing;
 // preserve historical rows for price tracking, and return at most 24 offers.
 const rows=await all(db,'WITH newest AS (SELECT *,row_number() OVER(PARTITION BY product_id,retailer_key ORDER BY retrieved_at DESC,id DESC) AS rn FROM offer_observations WHERE product_id IN ('+slots+')), capped AS (SELECT *,row_number() OVER(PARTITION BY product_id ORDER BY retrieved_at DESC,id DESC) AS display_rank FROM newest WHERE rn=1) SELECT * FROM capped WHERE display_rank<=? ORDER BY product_id,display_rank',[...ids,maxOffers]);
 const grouped=new Map();
 for(const r of rows){const o=offer(r,now);if(o){if(!grouped.has(r.product_id))grouped.set(r.product_id,[]);grouped.get(r.product_id).push(o);}}
 const reviewRows=await all(db,`WITH ranked AS (SELECT *,row_number() OVER(PARTITION BY product_id,review_group ORDER BY observed_at DESC,CAST(json_extract(payload,'$.count') AS INTEGER) DESC,id DESC) AS rn FROM review_observations WHERE product_id IN (${slots})), capped AS (SELECT *,row_number() OVER(PARTITION BY product_id ORDER BY observed_at DESC,id DESC) AS display_rank FROM ranked WHERE rn=1) SELECT * FROM capped WHERE display_rank<=?`,[...ids,24]);
 const reviewGroups=new Map();
 for(const r of reviewRows){const x=parse(r.payload);if(!validMerchantLink(x.url))continue;if(!reviewGroups.has(r.product_id))reviewGroups.set(r.product_id,[]);reviewGroups.get(r.product_id).push(x);}
 return products.map(p=>{const reviewSources=reviewGroups.get(p.id)||[];return {...parse(p.payload),id:p.id,identityState:p.identity_state,offers:grouped.get(p.id)||[],reviewSources,reviewSummary:aggregateReviews(reviewSources),catalogueSource:'database',editorialApproved:!!p.editorial_approved};});
}
export async function getCatalogue(db,{query='',category='All'}={}){
 if(typeof query!=='string'||query.length>400||!cats.has(category))throw queryError('Invalid catalogue query or category.');
 const {tokens,budget}=findProducts({products:[]},query,category);
 const terms=[...new Set(tokens)].slice(0,8);
 const params=[],where=[];
 if(category!=='All'){where.push('category=?');params.push(category);}
 if(terms.length){where.push('('+terms.map(()=> 'search_text LIKE ?').join(' OR ')+')');params.push(...terms.map(t=>'%'+t+'%'));}
 const condition=where.length?' WHERE '+where.join(' AND '):'';
 // This bounded candidate search is a prototype. Move to indexed FTS/search
 // and cursor pagination before a large public catalogue launch.
 const rows=await all(db,'SELECT id,payload,identity_state,editorial_approved FROM products'+condition+' ORDER BY editorial_approved DESC,id LIMIT ?', [...params,maxCandidates+1]);
 const products=await hydrate(db,rows.slice(0,maxCandidates));
 const matched=findProducts({products},query,category).rows.map(r=>r.p);
 return {mode:'saved-observations',liveDiscovery:false,products:matched.slice(0,maxProducts),budget,matchCount:matched.length,partial:rows.length>maxCandidates||matched.length>maxProducts,asOf:new Date().toISOString()};
}
export async function getProduct(db,id){
 if(!validId(id))throw queryError('Invalid product identifier.');
 const rows=await all(db,'SELECT id,payload,identity_state,editorial_approved FROM products WHERE id=?',[id]);
 if(!rows.length)throw queryError('Product not found.',404);
 const [p]=await hydrate(db,rows);
 const reviews=(await all(db,'SELECT payload FROM review_observations WHERE product_id=? ORDER BY observed_at DESC LIMIT 100',[id])).map(r=>parse(r.payload));
 const history=(await all(db,'SELECT retrieved_at,observed_at,payload FROM offer_observations WHERE product_id=? ORDER BY retrieved_at DESC LIMIT 100',[id])).map(r=>{const x=parse(r.payload);return {merchant:x.merchant,itemPrice:x.price,currency:x.currency,observedAt:r.observed_at,retrievedAt:r.retrieved_at,shipping:x.shipping,url:x.url};});
 const promotions=(await all(db,"SELECT payload FROM promotion_observations WHERE product_id=? AND state='verified' AND valid_until IS NOT NULL AND valid_until>=? ORDER BY observed_at DESC LIMIT 20",[id,new Date().toISOString().slice(0,10)])).map(r=>parse(r.payload)).filter(p=>validMerchantLink(p.url));
 return {mode:'saved-observations',product:p,reviews:aggregateReviews(reviews),reviewSources:reviews,observations:history,promotions,liveDiscovery:false,indexable:false};
}
export async function catalogueStatus(db){
 const [r]=await all(db,'SELECT (SELECT count(*) FROM products) AS products,(SELECT count(*) FROM offer_observations) AS offers,(SELECT count(*) FROM review_observations) AS reviews,(SELECT count(*) FROM promotion_observations WHERE state=\'verified\' AND valid_until>=?) AS verifiedPromotions,(SELECT count(*) FROM products WHERE identity_state=\'verified\') AS verifiedIdentities',[new Date().toISOString().slice(0,10)]);
 // No indexable pages until a separately reviewed freshness, permission,
 // checkout shipping and independent-merchant verification pipeline exists.
 return {...r,indexingEnabled:false,liveDiscovery:false,mode:'saved-observations'};
}

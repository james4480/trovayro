import fs from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
export function parseCSV(text){
 const rows=[];let row=[],field='',quoted=false,afterQuote=false;
 for(let i=0;i<text.length;i++){const c=text[i];
 if(quoted){if(c==='"'){if(text[i+1]==='"'){field+='"';i++}else{quoted=false;afterQuote=true}}else field+=c;continue}
 if(afterQuote&&c!==','&&c!=='\r'&&c!=='\n')throw Error('Unexpected character after quote');
 if(c==='"'){if(field!=='')throw Error('Unexpected quote');quoted=true;afterQuote=false}
 else if(c===','){row.push(field);field='';afterQuote=false}
 else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(field);if(row.some(x=>x!==''))rows.push(row);row=[];field='';afterQuote=false}
 else field+=c;
 }
 if(quoted)throw Error('Unclosed quote');
 if(field.length||row.length){row.push(field);rows.push(row)}
 if(!rows.length)return [];
 const header=rows.shift().map(x=>x.trim().replace(/^\uFEFF/,''));
 if(new Set(header).size!==header.length)throw Error('Duplicate headers');
 return rows.map((r,i)=>{if(r.length!==header.length)throw Error('Column count mismatch row '+(i+2));return Object.fromEntries(header.map((k,j)=>[k,r[j].trim()]))});
}
export function validGTIN(v){
 if(!/^(?:\d{8}|\d{12}|\d{13}|\d{14})$/.test(v)||/^0+$/.test(v))return false;
 const a=[...v].map(Number),check=a.pop();return (10-a.reverse().reduce((sum,n,i)=>sum+n*(i%2===0?3:1),0)%10)%10===check;
}
const amount=s=>{if(!/^\d+(?:\.\d{1,2})?$/.test(s??''))return null;return Number(s)};
export function normalizeOffer(row,merchant,now=Date.now()){
 if(merchant?.displayAllowed!==true||!merchant?.permissionReference)throw Error('Merchant display permission is not recorded');
 if(!validGTIN(row.gtin))throw Error('Invalid or missing GTIN');
 if(row.currency!=='CHF')throw Error('Swiss domestic feed requires CHF');
 if(row.condition!=='new')throw Error('Only new products in initial import');
 if(!row.sku||!row.name||!row.mpn)throw Error('SKU, name and manufacturer part number required');
 const price=amount(row.price),shipping=amount(row.shipping);
 if(price===null||price<=0)throw Error('Invalid price');
 if(row.shipping!==''&&shipping===null)throw Error('Invalid shipping');
 const link=new URL(row.product_url);if(link.protocol!=='https:'||link.hostname!==merchant.domain||link.username||link.password)throw Error('Unapproved merchant URL');
 const ts=Date.parse(row.observed_at);if(!Number.isFinite(ts)||ts>now||now-ts>24*3600000)throw Error('Missing, future or stale observation');
 if(!['in_stock','out_of_stock','preorder','unknown'].includes(row.availability))throw Error('Invalid availability');
 return {gtin:row.gtin.padStart(14,'0'),mpn:row.mpn,sku:row.sku,name:row.name,condition:'new',currency:'CHF',price,shipping,deliveredPrice:shipping===null?null:Math.round((price+shipping)*100)/100,availability:row.availability,observedAt:new Date(ts).toISOString(),merchantDomain:merchant.domain,sourceUrl:merchant.sourceUrl,productUrl:link.href,displayAllowed:true,exactVariant:false,permissionReference:merchant.permissionReference,rankable:false,reason:'Requires identity review and confirmed shipping scope'};
}
export function processFeed(text,merchant,now=Date.now()){
 const accepted=[],rejected=[];
 for(const [i,row] of parseCSV(text).entries()){try{accepted.push(normalizeOffer(row,merchant,now))}catch(e){rejected.push({row:i+2,reason:e.message})}}
 return {accepted,rejected};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [, ,file,config,out]=process.argv;
 if(!file||!config||!out)throw Error('Usage: node scripts/feed.mjs input.csv merchant.json output.json');
 const result=processFeed(await fs.readFile(file,'utf8'),JSON.parse(await fs.readFile(config,'utf8')));
 await fs.writeFile(out,JSON.stringify(result,null,2));console.log('Accepted '+result.accepted.length+'; rejected '+result.rejected.length+' (not automatically published).');
}

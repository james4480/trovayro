import fs from 'node:fs/promises';
import {processFeed} from './feed.mjs';
import {pathToFileURL} from 'node:url';
// Partner-provided CSV only. No retailer scraping, no auto-publication.
export async function refreshFeed(merchant,{fetcher=fetch,env=process.env,now=Date.now()}={}){
 if(merchant.displayAllowed!==true||!merchant.permissionReference)throw Error('Recorded merchant permission required');
 const url=new URL(merchant.sourceUrl);
 if(url.protocol!=='https:'||url.username||url.password||!merchant.allowedFeedHost||url.hostname!==merchant.allowedFeedHost)throw Error('Unapproved feed URL');
 const headers={Accept:'text/csv'};
 if(merchant.tokenEnv){if(!/^[A-Z][A-Z0-9_]*$/.test(merchant.tokenEnv)||!env[merchant.tokenEnv])throw Error('Feed secret not configured');headers.Authorization='Bearer '+env[merchant.tokenEnv];}
 const r=await fetcher(url,{headers,redirect:'error',signal:AbortSignal.timeout(20000)});
 if(!r.ok)throw Error('Merchant feed request failed');
 const reader=r.body.getReader();let bytes=0;const chunks=[];
 try{while(true){const {value,done}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>5_000_000)throw Error('Feed exceeds 5 MB limit');chunks.push(value);}}finally{await reader.cancel().catch(()=>{});}
 const csv=Buffer.concat(chunks).toString('utf8');
 return processFeed(csv,merchant,now);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [,,config,out]=process.argv;if(!config||!out)throw Error('Usage: node scripts/refresh-feeds.mjs approved-merchant.json quarantine.json');
 const result=await refreshFeed(JSON.parse(await fs.readFile(config,'utf8')));
 await fs.writeFile(out,JSON.stringify(result,null,2));console.log('Imported '+result.accepted.length+' into review quarantine; '+result.rejected.length+' rejected.');
}

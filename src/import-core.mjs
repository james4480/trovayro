import {estimateImport} from './market-core.mjs';
const positive=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0;
// Never identify a product by hostname or slug similarity. Match only exact path and variant/offer query.
const tracking=/^(utm_[\w]+|msockid|gclid|fbclid|dclid|gbraid|wbraid|yclid)$/i;
export function canonicalProductURL(input){
 const u=new URL(input.trim());
 if(u.protocol!=='https:'||u.username||u.password||u.port||u.hostname.length>253||/^[\d.]+$/.test(u.hostname)||u.hostname.includes(':')||!u.hostname.includes('.')||u.hostname.endsWith('.local'))throw Error('Enter a public HTTPS product link.');
 u.hash='';for(const k of [...u.searchParams.keys()])if(tracking.test(k))u.searchParams.delete(k);
 u.searchParams.sort();u.hostname=u.hostname.replace(/^www\./,'');u.pathname=u.pathname.replace(/\/$/,'')||'/';
 return u.href;
}
export function linkContext(link,registry){
 const key=canonicalProductURL(link),u=new URL(key);
 const hit=registry.listings.find(x=>canonicalProductURL(x.url)===key);
 const countries={de:{country:'DE',currency:'EUR',zone:'EU'},fr:{country:'FR',currency:'EUR',zone:'EU'},at:{country:'AT',currency:'EUR',zone:'EU'},it:{country:'IT',currency:'EUR',zone:'EU'},nl:{country:'NL',currency:'EUR',zone:'EU'},es:{country:'ES',currency:'EUR',zone:'EU'},be:{country:'BE',currency:'EUR',zone:'EU'},uk:{country:'GB',currency:'GBP',zone:'WORLD'},ch:{country:'CH',currency:'CHF',zone:'WORLD'}};
 const suffix=u.hostname.split('.').at(-1);
 return {key,host:u.hostname,match:hit??null,shippingRule:registry.listings.find(x=>x.shippingSource&&new URL(canonicalProductURL(x.url)).hostname===u.hostname)??null,inferred:hit?{country:hit.country,currency:hit.currency,zone:'EU'}:countries[suffix]??{country:null,currency:null,zone:null}};
}
export function vatBreakdown({listedPrice,vatTreatment,foreignVatRate=0,mode='recipient'}){
 if(!positive(listedPrice))throw Error('Enter the advertised or checkout item price.');
 if(!['as-listed','removed','retained-separated'].includes(vatTreatment))throw Error('Choose how foreign VAT is treated.');
 if(mode==='prepaid'||vatTreatment==='as-listed')return {item:listedPrice,foreignVAT:0};
 if(!positive(foreignVatRate)||foreignVatRate>100)throw Error('Enter a valid foreign VAT rate.');
 const item=Math.round(listedPrice/(1+foreignVatRate/100)*100)/100;
 return {item,foreignVAT:vatTreatment==='retained-separated'?Math.round((listedPrice-item)*100)/100:0};
}
export function estimateFromListing(input){
 const taxes=vatBreakdown(input);
 const common={...input,...taxes};
 if(input.shipping===null||input.shipping===undefined){
  if(!Array.isArray(input.shippingScenario)||input.shippingScenario.length!==2||input.shippingScenario.some(n=>!positive(n))||input.shippingScenario[0]>input.shippingScenario[1])return {kind:'unknown',result:estimateImport({...common,shipping:null})};
  const estimates=input.shippingScenario.map(shipping=>estimateImport({...common,shipping}));
  return {kind:'scenario',low:estimates[0],high:estimates[1],shippingScenario:input.shippingScenario};
 }
 return {kind:'estimate',result:estimateImport(common)};
}
export function parsePastedPrice(raw,currency){
 const v=String(raw).trim();
 if(!v)return null;
 // Structured manual amount, not arbitrary ambiguous page text.
 const normalized=v.replace(/[\s'’]/g,'').replace(/^(CHF|EUR|GBP|USD|€|£|\$)/i,'').replace(/(CHF|EUR|GBP|USD|€|£|\$)$/i,'');
 let n=normalized;
 if(/^\d{1,3}(?:\.\d{3})+,\d{2}$/.test(n))n=n.replaceAll('.','').replace(',','.');
 else if(/^\d+,\d{1,2}$/.test(n))n=n.replace(',','.');
 else if(/^\d{1,3}(?:,\d{3})+\.\d{2}$/.test(n))n=n.replaceAll(',','');
 if(!/^\d+(?:\.\d{1,2})?$/.test(n))throw Error('Enter one unambiguous price, e.g. 524.99.');
 const result=Number(n);if(!positive(result)||result>1e7)throw Error('Invalid item price.');
 return result;
}

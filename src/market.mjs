import {comparisonModel,comparisonCard,sortComparisons} from './comparison-card.mjs';
import {t} from './locales.mjs';
import {resolveSearchEndpoint,getDiscoveryCapabilities,liveDiscovery,unlockBeta,diagnoseBeta} from './discovery-client.mjs';
import {findProducts,trackClick} from './market-core.mjs';
const $=s=>document.getElementById(s);
const chf=n=>new Intl.NumberFormat('en-CH',{style:'currency',currency:'CHF'}).format(n);

const base=new URL('../',import.meta.url);
let catalog,localSnapshot,registry,category=document.querySelector('main').dataset.category||'All',expanded=new Set(),dynamic=null,requestId=0;
const endpoint=resolveSearchEndpoint(document.querySelector('main').dataset.searchApi,base);
const locale=document.documentElement.lang.slice(0,2);
const tx=s=>t(locale,s);
const pageBase=new URL(locale==='en'?'':locale+'/',base);
let capabilities={enabled:false,providers:[]},betaToken=null,betaInfo=null,betaCheckId=0;
const canDiscover=()=>capabilities.requiresBetaToken?!!betaToken&&!!betaInfo?.ready:capabilities.enabled;
const savedNote=$('snapshotNote').textContent;
const readinessMessages={'provider-not-configured':'OpenAI API key is missing or incomplete in the Worker configuration. Add OPENAI_API_KEY as a Cloudflare Worker secret, then refresh beta status.','catalogue-unavailable':'Beta database is unavailable. No provider call was made.','pilot-not-initialized':'Beta budget has not been initialized.','pilot-paused':'The private beta is paused.'};
const providerMessages={
 'model-access-ok':'OpenAI accepted the API key and returned model metadata. Billing and live web search are not yet verified.',
 'provider-credential':'OpenAI rejected the API key. Check that the full active secret key is saved as OPENAI_API_KEY in Cloudflare, not the masked key or tracking ID.',
 'provider-permission':'OpenAI denied access. Check the key’s endpoint permissions and project model permissions. A restricted key may deny the metadata check even if search is permitted.',
 'provider-model':'OpenAI did not grant access to the configured model. Check model access in the OpenAI project.',
 'provider-billing':'OpenAI reports insufficient quota or a billing limit. Check API billing, credits and project limits.',
 'provider-rate-limit':'OpenAI rate limit reached. Wait before retrying.',
 'provider-request':'OpenAI rejected the search request parameters. Developer review required before retrying.',
 'provider-evidence':'OpenAI returned evidence that could not be validated. No unsupported prices were displayed.',
 'provider-incomplete':'OpenAI did not complete the search response. Developer review required.',
 'provider-unavailable':'OpenAI connection unavailable. No successful response was received.',
 'provider-not-configured':readinessMessages['provider-not-configured']
};
const providerMessage=reason=>Object.hasOwn(providerMessages,reason)?providerMessages[reason]:providerMessages['provider-unavailable'];
const staticIds=new Set();
const productURL=p=>new URL(p.catalogueSource==='database'&&!staticIds.has(p.id)?'catalog-product/?id='+encodeURIComponent(p.id):'products/'+encodeURIComponent(p.id)+'/',pageBase);
function displayCards(items){
 const sorted=sortComparisons(items,$('sort').value);
 $('results').innerHTML=sorted.map(p=>{
  const foreign=!p.live&&registry?.listings.find(x=>x.productId===p.id);
  return comparisonCard(p,{tx,href:p.live?null:productURL(p).href,open:expanded.has(p.id),importHref:foreign?new URL('import/?product='+encodeURIComponent(p.id),pageBase).href:null});
 }).join('')||'<p>'+tx('No matching sourced products. Try a model name or category.')+'</p>';
}
function render(){
 $('resultMode').textContent=tx(dynamic?'Web search evidence':'Saved price observations');
 $('snapshotNote').textContent=dynamic?tx('Source-backed search results, not live merchant feeds or confirmed checkout prices. Verify exact variant, availability and delivery.'):savedNote;
 if(dynamic){
  $('resultsTitle').textContent=tx('Web search results');
  $('answer').textContent=dynamic.products.length+' '+tx('discovered products')+' · '+dynamic.providers.join(' + ')+' · '+new Date(dynamic.asOf).toLocaleString()+(dynamic.cached?' (cached)':'')+(dynamic.unavailable.length?' · Some providers unavailable':'')+' · '+tx('Prices are sourced estimates, not checkout-confirmed.');
  displayCards(dynamic.products.map((p,index)=>comparisonModel(p,{live:true,index})));return;
 }
 if(!catalog)return;
 const query=$('query').value.trim(),{rows:found,budget}=findProducts(catalog,query,category);
 $('resultsTitle').textContent=query?tx('Search results'):category==='All'?tx('Popular products'):tx(category);
 $('answer').textContent=found.length+' '+tx('products')+(budget!==null?' · '+tx('Observed listed total at or below')+' '+chf(budget):'')+' · '+tx('Prices are research observations, not live quotes.');
 displayCards(found.map(({p})=>comparisonModel(p)));
}
try{const response=await fetch(new URL('./catalog.research.json',import.meta.url));if(!response.ok)throw Error('Catalogue unavailable');localSnapshot=await response.json();try{const reviews=await(await fetch(new URL('./reviews.research.json',import.meta.url))).json();for(const p of localSnapshot.products)p.reviewSources=reviews[p.id]||[];}catch{}catalog=localSnapshot;for(const p of catalog.products)staticIds.add(p.id);try{registry=await(await fetch(new URL('./import.research.json',import.meta.url))).json();}catch{}render();}catch{$('answer').textContent='Catalogue unavailable. The import calculator remains available.';}
function resetAI(){dynamic=null;expanded.clear();requestId++;}
$('searchForm').addEventListener('submit',e=>{e.preventDefault();category='All';resetAI();catalog=localSnapshot||catalog;document.querySelectorAll('[data-category]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.category==='All'));render();if($('query').value.trim()&&canDiscover())runDiscovery();else if(capabilities.catalogue)refreshCatalogue();$('compare').scrollIntoView({behavior:'smooth'});});
document.querySelectorAll('[data-query]').forEach(b=>b.addEventListener('click',()=>{$('query').value=b.dataset.query;$('searchForm').requestSubmit();}));
document.querySelectorAll('[data-category]').forEach(b=>b.addEventListener('click',()=>{category=b.dataset.category;resetAI();$('query').value='';document.querySelectorAll('[data-category]').forEach(c=>c.setAttribute('aria-pressed',c===b));if(catalog){catalog=localSnapshot||catalog;render();}if(capabilities.catalogue)refreshCatalogue();}));
$('sort').addEventListener('change',()=>{if(catalog||dynamic)render()});
function events(){try{return JSON.parse(localStorage.getItem('trovayro-clicks')||'[]');}catch{return [];}}
$('results').addEventListener('click',e=>{const a=e.target.closest('[data-merchant]');if(a){try{localStorage.setItem('trovayro-clicks',JSON.stringify(trackClick(events(),{merchant:a.dataset.merchant,product:a.dataset.product,at:new Date().toISOString()})));}catch{}}const b=e.target.closest('[data-details]');if(b){const id=b.dataset.details;expanded.has(id)?expanded.delete(id):expanded.add(id);render();document.querySelector('[data-details="'+id+'"]')?.focus();}});
$('exportClicks').addEventListener('click',()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(events(),null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='trovayro-local-clicks.json';a.click();URL.revokeObjectURL(url);});
async function runDiscovery(){
 const query=$('query').value.trim();if(query.length<2||!canDiscover())return;
 const id=++requestId;$('aiSuggest').disabled=true;$('discoveryState').textContent='Searching across the web for retailers and exact product variants…';
 try{const result=await liveDiscovery(endpoint,query,locale,fetch,betaToken);if(id===requestId&&$('query').value.trim()===query){dynamic=result;render();$('discoveryState').textContent='Live search returned sourced listings. Check exact variant and final checkout price.';}}
 catch(e){if(id===requestId){const message=e.status===429?'Beta search limit reached or another search is running. Showing saved observations.':e.status===502?providerMessage(e.reason)+' '+tx('Showing saved observations.'):'Live search unavailable. Showing saved observations.';$('discoveryState').textContent=tx(message);if(capabilities.catalogue)await refreshCatalogue(message);}}
 finally{$('aiSuggest').disabled=false;if(betaToken)void refreshBetaStatus();}
}
async function refreshCatalogue(finalMessage=null){
 const id=++requestId,query=$('query').value.trim(),cat=category;
 $('discoveryState').textContent=tx('Searching saved catalogue observations…');
 try{
  const url=new URL(query||cat!=='All'?'/api/catalog/search':'/api/catalog',endpoint);
  const options=query||cat!=='All'?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({query,category:cat})}:{};
  const response=await fetch(url,{...options,signal:AbortSignal.timeout(7000)});
  if(!response.ok)throw Error('Catalogue unavailable');
  const data=await response.json();
  if(data.mode!=='saved-observations'||!Array.isArray(data.products))throw Error('Invalid catalogue response');
  if(id!==requestId||query!==$('query').value.trim()||cat!==category)return;
  catalog=data;render();
  $('discoveryState').textContent=tx(finalMessage||(canDiscover()?'Hosted catalogue online · saved observations, not live prices.':capabilities.requiresBetaToken&&!betaToken&&capabilities.accessAvailable?'Private beta locked. Showing saved price and review observations.':'Live search is not connected. Showing saved price and review observations.'))+(data.partial?' · Limited results; refine your search.':'');
 }catch{if(id===requestId)$('discoveryState').textContent=tx('Hosted catalogue unavailable. Showing the local research snapshot.');}
}
capabilities=await getDiscoveryCapabilities(endpoint);
function updateBetaUI(){
 const protectedBeta=capabilities.requiresBetaToken&&(capabilities.accessAvailable||capabilities.enabled||!!betaToken);
 $('betaPanel').hidden=!protectedBeta;
 $('betaForm').hidden=!protectedBeta||!!betaToken;
 $('betaLock').hidden=!protectedBeta||!betaToken;
 $('betaRefresh').hidden=!protectedBeta||!betaToken;
 $('betaDiagnose').hidden=!protectedBeta||!betaToken;
 if(!betaToken){$('betaDiagnosis').hidden=true;$('betaDiagnosis').textContent='';}
 $('aiSuggest').hidden=!canDiscover();
 document.querySelectorAll('[data-live-example]').forEach(b=>b.hidden=!canDiscover());
 $('discoveryState').textContent=canDiscover()?tx('Live discovery enabled. Searches are sent to external providers.'):protectedBeta&&!betaToken?tx('Private beta locked. Showing saved price and review observations.'):tx('Live search is not connected. Showing saved price and review observations.');
}
$('betaForm').addEventListener('submit',async e=>{
 e.preventDefault();const token=$('betaCode').value;
 const submit=$('betaForm').querySelector('button');submit.disabled=true;
 try{const access=await unlockBeta(endpoint,token);if(!access.ok)throw Error('Private beta unavailable.');
  betaToken=token;betaInfo=access;$('betaRefresh').disabled=false;$('betaCode').value='';showBetaStatus();updateBetaUI();
 }catch(e){$('betaStatus').textContent=tx(e.message);$('betaCode').value='';}finally{submit.disabled=false;}
});
$('betaLock').addEventListener('click',()=>{betaToken=null;betaInfo=null;betaCheckId++;$('betaCode').value='';resetAI();catalog=localSnapshot||catalog;render();updateBetaUI();$('betaStatus').textContent=tx('Private beta locked.');if(capabilities.catalogue)refreshCatalogue();});
function showBetaStatus(){
 const a=betaInfo;
 const status=a.ready?tx('Private beta unlocked · configuration ready; provider not yet verified'):tx(readinessMessages[a.reason]||'Private beta unavailable.');
 const quota=Number.isFinite(a.remaining)&&Number.isFinite(a.estimatedUSD)&&Number.isFinite(a.estimatedLimitUSD)?' · '+a.remaining+' '+tx('searches left in the pilot')+' · '+a.dailyRemaining+' '+tx('new searches available today')+' · '+tx('Estimated usage')+' USD '+a.estimatedUSD.toFixed(2)+' / '+a.estimatedLimitUSD.toFixed(2):'';
 $('betaStatus').textContent=status+quota+(a.ready?(a.estimatedLimitReached?' · '+tx('Estimated spending limit reached. Cached results only.'):a.remaining===0||a.dailyRemaining===0?' · '+tx('Search limit reached. Cached results only.'):'')+' · '+tx('Queries are sent to OpenAI. Do not include personal data.'):'');
}
async function refreshBetaStatus(){
 if(!betaToken)return;
 const token=betaToken,id=++betaCheckId;
 $('betaRefresh').disabled=true;
 try{
  const result=await unlockBeta(endpoint,token);
  if(id!==betaCheckId||token!==betaToken)return;
  if(!result.ok)throw Error('Private beta unavailable.');
  betaInfo=result;showBetaStatus();
  // Keep the current result/search status intact while updating controls.
  $('aiSuggest').hidden=!canDiscover();
  document.querySelectorAll('[data-live-example]').forEach(b=>b.hidden=!canDiscover());
 }catch(e){if(id===betaCheckId&&token===betaToken){betaInfo=null;$('betaStatus').textContent=tx(e.message);updateBetaUI();}}
 finally{if(id===betaCheckId)$('betaRefresh').disabled=false;}
}
$('betaRefresh').addEventListener('click',refreshBetaStatus);
$('betaDiagnose').addEventListener('click',async()=>{
 const token=betaToken;if(!token)return;
 const button=$('betaDiagnose'),status=$('betaDiagnosis');
 status.hidden=false;status.textContent=tx('Checking OpenAI model access (no search unit used)…');button.disabled=true;
 try{const result=await diagnoseBeta(endpoint,token);if(token===betaToken)status.textContent=tx(providerMessage(result.reason));}
 catch(e){if(token===betaToken)status.textContent=tx(e.message);}
 finally{button.disabled=false;}
});
$('aiSuggest').addEventListener('click',runDiscovery);
updateBetaUI();
if(capabilities.catalogue)refreshCatalogue();

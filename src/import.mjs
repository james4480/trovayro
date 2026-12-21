import {linkContext,estimateFromListing,parsePastedPrice} from './import-core.mjs';
import {observedTotal,parseFX} from './market-core.mjs';
const $=s=>document.getElementById(s);
const chf=n=>new Intl.NumberFormat('en-CH',{style:'currency',currency:'CHF'}).format(n);
const money=(n,c)=>new Intl.NumberFormat('en-CH',{style:'currency',currency:c}).format(n);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let registry={listings:[]},catalog=null,fxRun=0,lookupRun=0,lookupEnabled=false;
const num=id=>$(id).value===''?null:Number($(id).value);
try{registry=await(await fetch(new URL('./import.research.json',import.meta.url))).json();catalog=await(await fetch(new URL('./catalog.research.json',import.meta.url))).json();}catch{$('linkStatus').textContent='Research data unavailable; enter checkout details manually.';}
try{const response=await fetch(new URL('../api/product-lookup',import.meta.url),{signal:AbortSignal.timeout(2000)});if(response.ok&&response.headers.get('content-type')?.includes('application/json'))lookupEnabled=Boolean((await response.json()).enabled);}catch{}
const setLink=(el,url)=>{el.hidden=!url;if(url)el.href=url;else el.removeAttribute('href');};
function changeCurrency(c){$('currency').value=c;$('paymentFX').value=$('customsFX').value=c==='CHF'?'1':'';$('fxStatus').textContent='';}
async function loadFX(){
 const c=$('currency').value,run=++fxRun;
 $('fxButton').disabled=true;$('fxStatus').textContent='Loading reference FX…';
 try{let v=c==='CHF'?{rate:1,date:'CHF'}:parseFX(await (await fetch('https://api.frankfurter.dev/v1/latest?base='+c+'&symbols=CHF',{signal:AbortSignal.timeout(8000)})).json(),c);
 if(run!==fxRun||$('currency').value!==c)return false;
 $('paymentFX').value=v.rate;$('customsFX').value=v.rate;$('fxStatus').textContent='Indicative '+v.date+' · replace with actual payment/customs rates.';return true;
 }catch{if(run===fxRun){$('fxStatus').textContent='Reference FX unavailable; enter rates manually.';$('advanced').open=true;}return false;}finally{if(run===fxRun)$('fxButton').disabled=false;}
}
function taxVisibility(){ $('foreignRateField').hidden=!['removed','retained-separated'].includes($('taxMode').value); }
$('taxMode').addEventListener('change',taxVisibility);
$('scenario').addEventListener('change',()=>{$('scenarioFields').hidden=!$('scenario').checked;});
$('currency').addEventListener('change',()=>{changeCurrency($('currency').value);loadFX();});
$('fxButton').addEventListener('click',loadFX);
$('ordinary').addEventListener('change',()=>{if($('ordinary').value==='ordinary')$('duty').value='0';else{$('duty').value='';$('advanced').open=true;}});
function resultMarkup(r){
 const line=(name,val)=>val===null||val===undefined?'':'<div class="cost-line"><span>'+esc(name)+'</span><b>'+esc(chf(val))+'</b></div>';
 return line('Seller checkout incl. shipping',r.sellerTotal)+line('Carrier clearance',r.clearance)+line('Customs duty',r.duty)+line('Swiss import VAT',r.vat)+line('Other delivery costs',r.domestic)+line('Payment fee',r.fxFee);
}
function drawOutcome(out){
 const swiss=num('swiss');
 const savings=r=>r.total!==null&&swiss!==null?'<div class="cost-line"><span>'+esc(swiss>=r.total?'Indicative saving vs Swiss listing':'Indicative extra cost vs Swiss listing')+'</span><b>'+esc(chf(Math.abs(swiss-r.total)))+'</b></div>':'';
 const warnings=r=>'<ul>'+r.warnings.map(w=>'<li>'+esc(w)+'</li>').join('')+'</ul>';
 if(out.kind==='scenario'){
 const {low,high}=out;
 if(low.total===null||high.total===null){$('costResult').innerHTML='<span class="mini-title">Estimated delivered price</span><div class="big-price">Unknown</div><p>Duty or carrier assumptions are still missing.</p>'+warnings(low);return;}
 $('costResult').innerHTML='<span class="mini-title">Illustrative shipping range</span><div class="big-price range">'+esc(chf(low.total))+' – '+esc(chf(high.total))+'</div><p>Assuming shipping of '+esc(money(out.shippingScenario[0],$('currency').value))+' to '+esc(money(out.shippingScenario[1],$('currency').value))+'. Not a quote or verified Swiss delivery.</p><strong>Low scenario breakdown</strong>'+resultMarkup(low)+(swiss!==null?'<p>Swiss comparison: '+esc(chf(swiss))+'.</p>':'')+warnings(low);
 }else{
 const r=out.result;
 $('costResult').innerHTML='<span class="mini-title">Estimated delivered price</span><div class="big-price">'+(r.total===null?'Unknown':esc(chf(r.total)))+'</div>'+resultMarkup(r)+savings(r)+'<p><strong>Unconfirmed estimate</strong></p>'+(swiss!==null?'<p>'+esc($('swissNote').textContent)+'</p>':'')+warnings(r);
 }
}
function calculate(){
 try{
 const listedPrice=parsePastedPrice($('price').value,$('currency').value);
 if(listedPrice===null)throw Error('Enter the advertised or checkout item price.');
 if(!$('zone').value&&$('taxMode').value!=='prepaid')throw Error('Confirm the actual dispatch region.');
 const mode=$('taxMode').value==='prepaid'?'prepaid':'recipient';
 const out=estimateFromListing({listedPrice,vatTreatment:mode==='prepaid'?'as-listed':$('taxMode').value,foreignVatRate:num('foreignVatRate')??0,mode,rate:$('rate').value,feeMode:$('feeMode').value,zone:$('zone').value||'WORLD',shipping:num('shipping'),shippingScenario:$('scenario').checked?[num('shippingLow'),num('shippingHigh')]:null,paymentFX:num('paymentFX'),customsFX:num('customsFX'),clearance:num('clearance'),duty:num('duty'),domestic:num('domestic')??0,fxFee:num('fxFee')??0});
 drawOutcome(out);
 }catch(e){$('costResult').textContent=e.message;if(!num('paymentFX')||!num('customsFX'))$('advanced').open=true;}
}
$('importForm').addEventListener('submit',async e=>{e.preventDefault();if(!num('paymentFX')||!num('customsFX'))await loadFX();calculate();});
async function analyseLink(){
 const run=++lookupRun;
 // Reset values tied to the prior listing. Don't reuse an unrelated quote.
 $('price').value='';$('shipping').value='';$('swiss').value='';$('foreignVatRate').value='';$('taxMode').value='as-listed';taxVisibility();$('ordinary').value='';$('duty').value='';$('zone').value='';$('scenario').checked=false;$('scenarioFields').hidden=true;$('vatEvidence').textContent='The conservative default does not assume export VAT is removed.';$('shippingNote').textContent='Use Swiss delivery, not domestic delivery.';$('swissNote').textContent='Optional — use a verified Swiss checkout price.';$('costResult').innerHTML='<span class="mini-title">Estimated delivered price</span><div class="big-price">CHF —</div><p>Confirm the details and calculate.</p>';setLink($('merchantSource'),null);setLink($('shippingSource'),null);
 try{
 const c=linkContext($('productUrl').value,registry),hit=c.match;
 setLink($('merchantSource'),$('productUrl').value);
 if(c.inferred.currency)changeCurrency(c.inferred.currency);
 if(c.inferred.zone)$('zone').value=c.inferred.zone;
 if(!hit){
  $('linkStatus').textContent='Product link recognised: '+c.host+'. No verified price is available in the prototype for this exact link. Open the merchant page, enter its item price and Swiss shipping (or select a scenario). Currency and dispatch region, if suggested, are only inferred from the domain.';
  if(c.shippingRule&&c.shippingRule.shipping!==null){$('shippingNote').textContent='A published standard Swiss parcel rate of '+money(c.shippingRule.shipping,c.shippingRule.currency)+' is available, but check whether this product qualifies and enter the applicable rate.';setLink($('shippingSource'),c.shippingRule.shippingSource);}
  // Optional same-origin approved merchant lookup. Static Pages remains manual.
  if(lookupEnabled)try{
    const endpoint=new URL('../api/product-lookup',import.meta.url);
    const r=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url:$('productUrl').value}),signal:AbortSignal.timeout(9000)});
    if(r.ok&&r.headers.get('content-type')?.includes('application/json')){
      const data=await r.json();
      if(run!==lookupRun)return;
      if(data.offer&&typeof data.offer.price==='number'&&['EUR','GBP','USD','CHF'].includes(data.offer.currency)){
        $('price').value=data.offer.price;changeCurrency(data.offer.currency);
        $('linkStatus').textContent='Source-extracted price found: '+data.offer.name+' · '+money(data.offer.price,data.offer.currency)+'. Confirm the variant and Swiss checkout. Confirm shipping separately; delivery is not checkout-verified.';
      }
    }
  }catch{}
 }else{
  $('price').value=hit.price;$('currency').value=hit.currency;$('shipping').value=hit.shipping??'';
  if(hit.foreignVatRate!==undefined)$('foreignVatRate').value=hit.foreignVatRate;
  $('vatEvidence').textContent=hit.vatEvidence;
  $('shippingNote').textContent=hit.shippingEvidence||hit.internationalDelivery;
  if(hit.shippingSource)setLink($('shippingSource'),hit.shippingSource);
  if(hit.ordinaryIndustrial){$('ordinary').value='ordinary';$('duty').value='0';}
  const p=catalog?.products.find(x=>x.id===hit.productId);
  const comparable=p?.offers.filter(x=>!x.older).map(observedTotal).filter(x=>x!==null)??[];
  if(comparable.length){$('swiss').value=Math.min(...comparable);$('swissNote').textContent='Prefilled from dated Swiss research; verify checkout.';}else if(p?.offers.length){const old=p.offers.map(observedTotal).filter(x=>x!==null);if(old.length){$('swiss').value=Math.min(...old);$('swissNote').textContent='Older Swiss research observation only — recheck before relying on comparison.';}}
  $('linkStatus').textContent=hit.name+' · '+hit.merchant+' · '+money(hit.price,hit.currency)+' (research snapshot '+registry.retrieved+'). '+(hit.shipping!==null?'Published Swiss standard delivery estimate: '+money(hit.shipping,hit.currency)+'. ':'Swiss delivery not verified. ')+hit.internationalDelivery+'. Recheck price, variant and checkout.';
 }
 if(run!==lookupRun)return;const ready=await loadFX();if(run!==lookupRun)return;
 if(ready&&$('price').value&&$('shipping').value!==''&&$('duty').value!=='')calculate();
 }catch(e){$('linkStatus').textContent=e.message||'Enter a valid public HTTPS product link.';}
}
$('linkForm').addEventListener('submit',e=>{e.preventDefault();analyseLink();});
document.querySelectorAll('[data-example]').forEach(b=>b.addEventListener('click',()=>{const hit=registry.listings.find(x=>x.id===b.dataset.example);if(hit){$('productUrl').value=hit.url;$('linkForm').requestSubmit();}}));
const product=new URL(location.href).searchParams.get('product');
const hit=registry.listings.find(x=>x.productId===product);
if(hit){$('productUrl').value=hit.url;analyseLink();}

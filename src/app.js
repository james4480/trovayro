'use strict';
const $ = id => document.getElementById(id);
const cash = n => Number(n).toLocaleString('de-CH',{minimumFractionDigits:2,maximumFractionDigits:2});
const whole = n => Number(n).toLocaleString('de-CH',{maximumFractionDigits:0});
const money = n => 'CHF '+cash(n);
const escapeHTML = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const retailers = {
  Galaxus:'https://www.galaxus.ch/', Brack:'https://www.brack.ch/', 'MediaMarkt':'https://www.mediamarkt.ch/', 'Interdiscount':'https://www.interdiscount.ch/', 'Digitec':'https://www.digitec.ch/'
};
const products = window.TROVAYRO_CATALOG;
const categories = [['All products','▦'],['Audio','♫'],['Phones','▯'],['Computing','▰'],['Home & living','⌂']];
function loadLocal(key, fallback){try{return JSON.parse(localStorage.getItem(key)) ?? fallback}catch{return fallback}}
function saveLocal(key,val){try{localStorage.setItem(key,JSON.stringify(val))}catch{}}
const state={view:'discover',category:'All products',query:'',searchBudget:null,manualBudget:null,stock:false,deals:false,sort:'recommended',saved:new Set(loadLocal('vr-saved',[])),alerts:loadLocal('vr-alerts',{}),compare:new Set()};
let timer;
function notice(message){$('toast').textContent=message;$('toast').classList.add('show');clearTimeout(timer);timer=setTimeout(()=>$('toast').classList.remove('show'),2500)}
function sortedOffers(p){return p.offers.map(([shop,price,shipping,inStock])=>({shop,price,shipping,inStock,total:price+shipping})).sort((a,b)=>a.total-b.total)}
function best(p){return sortedOffers(p).filter(x=>x.inStock)[0]||sortedOffers(p)[0]}
function matchScore(p,q){
 const clean=q.toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9äöüß -]/g,' ');
 const stop=new Set(['a','an','the','for','in','and','with','i','want','need','best','good','find','buy','under','below','around','budget','max','maximum','chf','fr','switzerland','swiss','new','product','products','des','de','der','die','das','ein','eine','mit','für','unter','bis','preis','beste','ich','suche','versand','günstig','cheap','quiet','leise','high','quality','small','compact','price','cheap','available','how','much','looking','recommend','please','portable','less','than','nicht','mehr','als']);
 const tokens=clean.split(/[\s-]+/).filter(w=>w.length>1&&!stop.has(w)&&!/^\d+$/.test(w));
 const hay=(p.name+' '+p.terms+' '+p.category+' '+p.spec).toLowerCase().replace(/[’']/g,'');
 if(!tokens.length)return 1;
 const words=new Set(hay.split(/[^a-z0-9äöüß]+/).filter(Boolean)); return tokens.reduce((n,w)=>n+(words.has(w)?w.length>=5?2:1:0),0);
}
function parseBudget(q){
 const n=q.match(/(?:under|below|less than|up to|budget(?: of)?|max(?:imum)?|unter|bis(?: zu)?|weniger als|höchstens)\s*(?:chf|fr\.?|sfr\.?|\s)*([0-9][0-9'’., ]*)/i) || q.match(/(?:chf|fr\.?|sfr\.?)\s*([0-9][0-9'’., ]*)/i);
 if(!n)return null;
 let raw=n[1].trim().replace(/['’ ]/g,'');
 if(/[.,]\d{3}(?:[.,]|$)/.test(raw))raw=raw.replace(/[.,]/g,'');else raw=raw.replace(',','.');
 const val=Number(raw);return Number.isFinite(val)&&val>=0?val:null;
}
function queryText(q){return q.replace(/[\d'’.,]+\s*(?:chf|fr\.?|sfr\.?)/gi,'').replace(/(?:chf|fr\.?|sfr\.?)\s*[\d'’.,]+/gi,'')}
function effectiveBudget(){return state.manualBudget===null?state.searchBudget:state.searchBudget===null?state.manualBudget:Math.min(state.manualBudget,state.searchBudget)}
function filtered(){
 let list=products.filter(p=>{
  if(state.view==='saved'&&!state.saved.has(p.id)&&!state.alerts[p.id]) return false;
  if(state.view==='deals'&&p.drop<10)return false;
  if(state.category!=='All products'&&p.category!==state.category)return false;
  if(state.query&&matchScore(p,queryText(state.query))<=0)return false;
  if(effectiveBudget()!==null&&best(p).total>effectiveBudget())return false;
  if(state.stock&&!p.offers.some(o=>o[3]))return false;
  if(state.deals&&p.drop<10)return false;
  return true;
 });
 if(state.sort==='price')list.sort((a,b)=>best(a).total-best(b).total);
 else if(state.sort==='drop'||state.view==='deals')list.sort((a,b)=>b.drop-a.drop);
 else if(state.sort==='rating')list.sort((a,b)=>b.score-a.score);
 else if(state.query)list.sort((a,b)=>matchScore(b,queryText(state.query))-matchScore(a,queryText(state.query))||b.score-a.score);
 return list;
}
function renderCategories(){
 $('categories').innerHTML=categories.map(([v,icon])=>'<button class="category '+(state.category===v?'active':'')+'" data-category="'+v+'" aria-pressed="'+(state.category===v)+'"><span class="category-icon">'+icon+'</span>'+v+'</button>').join('');
}
function render(){
 document.querySelectorAll('[data-nav]').forEach(b=>b.classList.toggle('active',b.dataset.nav===state.view));
 $('savedCount').textContent=new Set([...state.saved,...Object.keys(state.alerts)]).size;
 const list=filtered();
 renderCategories();
 $('catalogTitle').textContent=state.view==='saved'?'Your watchlist':state.query?'Search results':state.view==='deals'?'Price drops':'Popular picks';
 $('catalogSubtitle').textContent=state.view==='saved'?'Your saved products and personal price targets.':state.query?'Matching products from the illustrative catalogue.':state.view==='deals'?'Products with the largest illustrative recent price reductions.':'Discover products worth keeping an eye on.';
 $('resultCount').textContent=list.length+' product'+(list.length===1?'':'s');
 $('resultMeta').textContent=' · sample offers';
 $('clearAll').hidden=!(state.query||state.category!=='All products'||state.manualBudget!==null||state.stock||state.deals);
 $('filterCount').textContent= (state.manualBudget!==null||state.stock||state.deals)?[state.manualBudget!==null,state.stock,state.deals].filter(Boolean).length:'';
 $('insight').hidden=!state.query;
 if(state.query){
 const budget=effectiveBudget();
 const top=list[0];
 let summary=list.length?'Found '+list.length+' catalogue match'+(list.length===1?'':'es')+(budget!==null?' within CHF '+whole(budget):'')+'. '+top.name+' '+(list.length===1?'is the matching product':'is first in your selected sort')+'. '+top.tradeoff:'No matching sample products '+(budget!==null?'within CHF '+whole(budget):'in this catalogue')+'. Try a different model, category or budget.';
 $('insight').innerHTML='<span class="spark">✳</span><div><h3>Shopping assistant · catalogue demo</h3><p>'+escapeHTML(summary)+' This preview uses keyword matching and budget rules, not a live AI model or web-wide search.</p></div>';
 }
 $('productGrid').innerHTML=list.length?list.map(card).join(''):'<div class="empty"><h3>'+ (state.view==='saved'?'Nothing on your watchlist yet':'No matching products')+'</h3><p>'+ (state.view==='saved'?'Tap the heart on a product or save a price target.':'Try a different category, budget or search. This demo has only six sample products.')+'</p><button class="primary" id="emptyReset">'+ (state.view==='saved'?'Explore products':'Reset filters')+'</button></div>';
 $('sort').value=state.sort;
 $('budget').value=state.manualBudget??'';
 $('stockOnly').checked=state.stock;
 $('dealsOnly').checked=state.deals;
 renderTray();
}
function card(p){
 const b=best(p),saved=state.saved.has(p.id),checked=state.compare.has(p.id),alert=state.alerts[p.id];
 return '<article class="product-card"><div class="image-area has-image" data-detail="'+p.id+'"><div class="product-image" style="background-position:'+p.pos+'"></div><span class="image-fallback">'+p.icon+'</span><span class="tag '+(alert?'neutral':'')+'">'+(alert?'Target CHF '+whole(alert):'−'+p.drop+'% price trend')+'</span><button class="save-btn '+(saved?'saved':'')+'" data-save="'+p.id+'" aria-label="'+(saved?'Remove from watchlist':'Save to watchlist')+'" aria-pressed="'+saved+'">'+(saved?'♥':'♡')+'</button></div><div class="product-body"><div class="product-meta"><span class="product-category">'+p.category+'</span><span class="rating"><span>✦</span> '+p.score.toFixed(1)+' demo score / 10</span></div><a class="product-title" href="'+window.TROVAYRO_ROOT+'ch/en/product/'+p.slug+'/">'+p.name+'</a><p class="product-spec">'+p.spec+'</p><div class="price-row"><div><div class="price-label">From · delivered</div><div class="price"><small>CHF</small>'+cash(b.total)+'</div></div><span class="trend">↘ '+p.drop+'% vs. 90d</span></div><div class="offer-caption">'+b.shop+' · '+p.offers.length+' sample shops</div><div class="card-actions"><button class="primary" data-detail="'+p.id+'">Compare offers</button><label class="compare-check"><input type="checkbox" data-compare="'+p.id+'" '+(checked?'checked':'')+'> Compare</label></div></div></article>';
}
function renderTray(){
 const n=state.compare.size;
 $('compareTray').hidden=n===0;
 $('compareLabel').textContent=n+' selected for comparison';
 $('compareNames').textContent=products.filter(p=>state.compare.has(p.id)).map(p=>p.name).join(' · ');
 $('compareOpen').disabled=n<2;
 $('compareOpen').style.opacity=n<2?'.6':'1';
}
function goView(view){state.view=view;state.category='All products';state.query='';state.searchBudget=null;state.manualBudget=null;state.stock=false;state.deals=false;state.sort=view==='deals'?'drop':'recommended';$('query').value='';render();$('catalog').scrollIntoView({behavior:'smooth',block:'start'})}
function reset(){state.category='All products';state.query='';state.searchBudget=null;state.manualBudget=null;state.stock=false;state.deals=false;$('query').value='';render()}
function runQuery(q){q=q.trim();state.view='discover';state.category='All products';state.query=q;state.searchBudget=parseBudget(q);state.manualBudget=null;state.stock=false;state.deals=false;state.sort='recommended';$('query').value=q;render();$('catalog').scrollIntoView({behavior:'smooth',block:'start'})}
function toggleSave(id){
 if(state.saved.has(id)){state.saved.delete(id);notice('Removed from watchlist')}else{state.saved.add(id);notice('Saved to watchlist')}
 saveLocal('vr-saved',[...state.saved]);render();
}
function openModal(html){$('modalContent').innerHTML=html;if(!$('modal').open)$('modal').showModal();$('modal').scrollTop=0}
function closeModal(){$('modal').close()}
function chart(p,days){
 let values=p.history.slice(days===30?-4:days===60?-7:0);const low=Math.min(...values)*.98,high=Math.max(...values)*1.02;
 const points=values.map((v,i)=>[i/(values.length-1)*600,10+(high-v)/(high-low)*125]);const line=points.map(a=>a.join(',')).join(' ');
 return '<div class="modal-chart"><svg viewBox="0 0 600 150" preserveAspectRatio="none" role="img" aria-label="Illustrative '+days+' day price history"><polygon points="0,150 '+line+' 600,150" fill="#ebe8ff"/><polyline points="'+line+'" fill="none" stroke="#6756e8" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg></div><div class="chart-labels"><span>'+days+' days ago · '+money(values[0])+'</span><span>Latest · '+money(values.at(-1))+'</span></div>';
}
function detail(id){
 const p=products.find(x=>x.id===id);if(!p)return;
 const offers=sortedOffers(p),bestOffer=best(p),alert=state.alerts[p.id];
 openModal('<div class="modal-inner"><div class="modal-top"><div class="modal-image"><div class="product-image" style="background-position:'+p.pos+'"></div></div><div><div class="section-kicker">'+p.category.toUpperCase()+'</div><h2>'+p.name+'</h2><p>'+p.spec+'</p><div class="modal-price">'+money(bestOffer.total)+'</div><p class="demo-text">Illustrative lowest in-stock delivered price</p><div class="modal-actions"><button class="secondary" id="detailSave">'+(state.saved.has(id)?'♥ Saved':'♡ Watch product')+'</button><button class="secondary" id="detailCompare">'+(state.compare.has(id)?'Remove from comparison':'Add to comparison')+'</button></div></div></div><p class="modal-note"><strong>Demonstration only.</strong> These prices and availability are fictional. Retailer links open shop homepages, not verified listings.</p><h3>Compare delivered prices</h3><div class="merchant-table"><div class="merchant-row header"><span>Retailer</span><span>Product + delivery</span><span>Total price</span><span></span></div>'+offers.map(o=>'<div class="merchant-row"><div><strong>'+o.shop+'</strong><span class="stock '+(!o.inStock?'out':'')+'">'+(o.inStock?'Sample: in stock':'Sample: unavailable')+'</span></div><span>'+cash(o.price)+' + '+cash(o.shipping)+'</span><strong class="'+(o.shop===bestOffer.shop?'best-price':'')+'">'+money(o.total)+'</strong><a class="secondary" href="'+retailers[o.shop]+'" target="_blank" rel="noopener noreferrer">Shop site</a></div>').join('')+'</div><h3>Price history · illustrative</h3><div class="chart-controls"><button data-range="30">30 days</button><button data-range="60">60 days</button><button data-range="90" class="active">90 days</button></div><div id="historyChart" style="margin-top:12px">'+chart(p,90)+'</div><h3>Set your price target</h3><p>Save a target in your local watchlist. This preview does not send notifications or check live prices.</p><form class="alert-form" id="alertForm"><input type="number" id="alertPrice" aria-label="Target delivered price in CHF" step="1" min="1" max="100000" required placeholder="Target price in CHF" value="'+(alert||Math.round(bestOffer.total*.9))+'"><button class="primary" type="submit">Save target</button>'+(alert?'<button class="secondary" id="removeAlert" type="button">Remove</button>':'')+'</form><h3>What to consider</h3><p>'+p.feature+' '+p.tradeoff+' The value score is an illustrative example, not an independent test or current customer rating.</p></div>');
 $('detailSave').onclick=()=>{toggleSave(id);$('detailSave').textContent=state.saved.has(id)?'♥ Saved':'♡ Watch product'};
 $('detailCompare').onclick=()=>{toggleCompare(id);$('detailCompare').textContent=state.compare.has(id)?'Remove from comparison':'Add to comparison'};
 document.querySelectorAll('[data-range]').forEach(b=>b.onclick=()=>{document.querySelectorAll('[data-range]').forEach(x=>x.classList.toggle('active',x===b));$('historyChart').innerHTML=chart(p,Number(b.dataset.range))});
 $('alertForm').onsubmit=e=>{e.preventDefault();state.alerts[id]=Number($('alertPrice').value);state.saved.add(id);saveLocal('vr-alerts',state.alerts);saveLocal('vr-saved',[...state.saved]);render();detail(id);notice('Price target saved on this device')};
 if($('removeAlert'))$('removeAlert').onclick=()=>{delete state.alerts[id];saveLocal('vr-alerts',state.alerts);render();detail(id);notice('Price target removed')};
}
function toggleCompare(id){if(state.compare.has(id))state.compare.delete(id);else if(state.compare.size<3)state.compare.add(id);else notice('Compare up to three products at a time');render()}
function compare(){
 const ps=products.filter(p=>state.compare.has(p.id));if(ps.length<2)return;
 const rows=[['Product',p=>'<strong>'+p.name+'</strong>'],['Category',p=>p.category],['Specification',p=>p.spec],['Lowest delivered price',p=>'<strong>'+money(best(p).total)+'</strong>'],['Sample retailer',p=>best(p).shop],['Price change (90d)',p=>'−'+p.drop+'%'],['Demo value score',p=>p.score.toFixed(1)+' / 10'],['Things to consider',p=>p.tradeoff]];
 openModal('<div class="modal-inner"><div class="section-kicker">COMPARE</div><h2>Compare your shortlist</h2><p>Side-by-side sample data. Price differences are not meaningful across unrelated categories.</p><div class="compare-table"><table><tbody>'+rows.map(([label,fn])=>'<tr><th scope="row">'+label+'</th>'+ps.map(p=>'<td>'+fn(p)+'</td>').join('')+'</tr>').join('')+'<tr><th></th>'+ps.map(p=>'<td><button class="secondary" data-compare-detail="'+p.id+'">View offers</button></td>').join('')+'</tr></tbody></table></div></div>');
 document.querySelectorAll('[data-compare-detail]').forEach(b=>b.onclick=()=>detail(b.dataset.compareDetail));
}
function guide(){
 openModal('<div class="modal-inner"><div class="section-kicker">TRANSPARENT BY DESIGN</div><h2>How Trovayro compares</h2><p>Our concept is to help you select the right product and find a reliable price without hunting through multiple retailers.</p><ul class="guide-list"><li><b>✳</b><div><strong>Understand what you need</strong><p>The prototype parses product keywords and budget. A production AI assistant would interpret trade-offs and only recommend results grounded in verified catalogue data.</p></div></li><li><b>▤</b><div><strong>Match product variants</strong><p>Production retailer records should match by GTIN/EAN or manufacturer part number, including storage, size, condition and regional versions.</p></div></li><li><b>CHF</b><div><strong>Rank by real delivered cost</strong><p>Sort equivalent, in-stock items by product price plus shipping, and identify missing delivery or warranty information. Sponsored placements must be explicitly labelled.</p></div></li><li><b>⌁</b><div><strong>Use observed price history</strong><p>A production price trend would be derived from stored merchant observations, not invented discounts. Sample prices, scores and histories in this preview are illustrative.</p></div></li><li><b>♡</b><div><strong>Save targets privately</strong><p>Watchlists and targets are stored in this browser. No accounts, live tracking or email notifications are connected.</p></div></li></ul></div>');
}
function privacy(){
 openModal('<div class="modal-inner"><h2>Privacy & demo data</h2><p>This concept uses six illustrative products and offers. Product artwork is representative and generated; it is not verified photography of the named products. Retailer names identify example shops, not commercial partners.</p><p>Watchlists and price targets are stored locally on your device. No actual purchases, affiliate tracking, external search, AI processing or email delivery take place in this preview.</p><button class="secondary" id="clearLocal">Clear my local watchlist and targets</button></div>');
 $('clearLocal').onclick=()=>{state.saved.clear();state.alerts={};saveLocal('vr-saved',[]);saveLocal('vr-alerts',{});render();notice('Local watchlist and targets cleared');closeModal()};
}
function partner(){
 openModal('<div class="modal-inner"><div class="section-kicker">PARTNER WITH PREISPILOT</div><h2>Reach shoppers who know what they want.</h2><p>Concept for a Swiss comparison platform with transparent merchant listings, buyer intent and product-level referrals. No commercial integrations or live traffic are active yet.</p><div class="business-grid"><div class="business-box"><h3>Retailer data feeds</h3><p>Connect a CSV, XML or API feed with GTIN, product name, SKU, CHF price incl. VAT, shipping, stock and product URL.</p></div><div class="business-box"><h3>Performance referrals</h3><p>Participating retailers can use approved, tracked links and agree a commission per verified sale or a cost per qualified click.</p></div><div class="business-box"><h3>Merchant insights</h3><p>Future opt-in analytics: product coverage, price position, interest and feed-quality diagnostics.</p></div><div class="business-box"><h3>Ranking integrity</h3><p>Paid placements are separate and labelled. Organic offer ranking uses delivered price and availability, never commission.</p></div></div><h3>Illustrative affiliate revenue calculator</h3><p>Explore a scenario, not a forecast. All assumptions are editable; figures exclude costs, returns, VAT where applicable, attribution failure and tax.</p><div class="calculator"><div class="calc-grid"><label>Monthly visitors<input id="visitors" type="number" min="0" max="100000000" value="50000"></label><label>Retailer click-through (%)<input id="ctr" type="number" min="0" max="100" step=".1" value="30"></label><label>Retailer conversion (%)<input id="conversion" type="number" min="0" max="100" step=".1" value="4"></label><label>Average order value (CHF)<input id="aov" type="number" min="0" value="300"></label><label>Commission (%)<input id="rate" type="number" min="0" max="100" step=".1" value="2"></label></div><div class="calc-output"><small>Illustrative gross monthly affiliate revenue</small><strong id="revenue"></strong><div id="revDetails" style="font-size:13px;color:#677181;margin-top:7px"></div></div></div><h3>Merchant feed readiness</h3><p>Start with electronics and home appliances where catalogue identities are easier to match. Request written approval to use and display data and affiliate links.</p></div>');
 const calc=()=>{const val=(id,cap=Infinity)=>Math.min(Math.max(Number($(id).value)||0,0),cap);const clicks=val('visitors')*val('ctr',100)/100;const orders=clicks*val('conversion',100)/100;const sales=orders*val('aov');const rev=sales*val('rate',100)/100;$('revenue').textContent='CHF '+whole(rev);$('revDetails').textContent=whole(clicks)+' outbound clicks · '+whole(orders)+' orders · CHF '+whole(sales)+' merchant sales'}
 ['visitors','ctr','conversion','aov','rate'].forEach(id=>$(id).oninput=calc);calc();
}
$('searchForm').onsubmit=e=>{e.preventDefault();runQuery($('query').value)};
$('query').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();runQuery($('query').value)}};
document.querySelectorAll('[data-query]').forEach(b=>b.onclick=()=>runQuery(b.dataset.query));
document.querySelectorAll('[data-nav]').forEach(b=>b.onclick=()=>goView(b.dataset.nav));
$('categories').onclick=e=>{const btn=e.target.closest('[data-category]');if(btn){state.category=btn.dataset.category;render()}};
$('productGrid').onclick=e=>{const save=e.target.closest('[data-save]');if(save){e.stopPropagation();toggleSave(save.dataset.save);return}const d=e.target.closest('[data-detail]');if(d){detail(d.dataset.detail);return}if(e.target.id==='emptyReset'){if(state.view==='saved')goView('discover');else reset()}};
$('productGrid').onchange=e=>{if(e.target.matches('[data-compare]'))toggleCompare(e.target.dataset.compare)};
$('clearAll').onclick=reset;
$('filterToggle').onclick=()=>{$('filterPanel').hidden=!$('filterPanel').hidden};
$('sort').onchange=()=>{state.sort=$('sort').value;render()};
$('budget').onchange=()=>{state.manualBudget=$('budget').value===''?null:Math.max(0,Number($('budget').value));render()};
$('stockOnly').onchange=()=>{state.stock=$('stockOnly').checked;render()};
$('dealsOnly').onchange=()=>{state.deals=$('dealsOnly').checked;render()};
$('resetFilters').onclick=()=>{state.manualBudget=null;state.stock=false;state.deals=false;render()};
$('compareClear').onclick=()=>{state.compare.clear();render()};
$('compareOpen').onclick=compare;
$('modalClose').onclick=closeModal;
$('modal').onclick=e=>{if(e.target===$('modal'))closeModal()};
['aboutDemo','openGuide','footerGuide'].forEach(id=>$(id).onclick=guide);
['partnerOpen','footerPartner'].forEach(id=>$(id).onclick=partner);
$('privacyOpen').onclick=privacy;
render();

const incoming = new URLSearchParams(location.search).get('q'); if(incoming) runQuery(incoming);

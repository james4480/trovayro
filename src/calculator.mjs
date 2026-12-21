import {calculateLandedCost} from './landed-cost.mjs';
const $=id=>document.getElementById(id);
const value=id=>$(id).value===''?null:Number($(id).value);
const chf=n=>n===null||n===undefined?'Not known':'CHF '+n.toLocaleString('de-CH',{minimumFractionDigits:2,maximumFractionDigits:2});
const german=document.documentElement.lang.startsWith('de');
const t=(en,de)=>german?de:en;
const warningDE={
'Shipping to your Swiss address is unconfirmed.':'Die Lieferung an deine Schweizer Adresse ist nicht bestätigt.',
'Shipping price is missing; delivered cost cannot be calculated.':'Versandkosten fehlen; der Gesamtpreis kann nicht berechnet werden.',
'Do not assume prepaid taxes: merchant must confirm all Swiss VAT, duty and clearance are included.':'Der Händler muss bestätigen, dass Schweizer MWST, Zoll und Verzollung vollständig enthalten sind.',
'Verify this is not additional foreign VAT charged alongside Swiss tax.':'Prüfe, ob neben Schweizer Steuern zusätzliche ausländische MWST verrechnet wird.',
'Duty or carrier clearance is unknown; obtain a quote or enter an explicit estimate.':'Zoll oder Verzollungsgebühr unbekannt; hole ein Angebot ein oder gib eine ausdrückliche Schätzung ein.',
'Carrier fees or duty are estimates, so this offer must not be ranked as a confirmed delivered price.':'Kuriergebühren oder Zollabgaben sind Schätzungen; dieses Angebot ist kein verifizierter Gesamtpreis.',
'Foreign VAT is included in the amount paid but excluded from Swiss VAT assessment only if identified separately on the invoice.':'Ausländische MWST zählt zum bezahlten Betrag; aus der Schweizer Bemessungsgrundlage wird sie nur bei separatem Ausweis auf der Rechnung ausgeschlossen.'
};
const safe=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function compute(){
 try{
 const r=calculateLandedCost({item:value('item'),foreignVAT:value('foreignVAT')??0,shipping:value('shipping'),paymentFX:value('paymentFX'),customsFX:value('customsFX'),clearance:value('clearance'),duty:value('duty'),domestic:value('domestic')??0,fxFee:value('fxFee')??0,mode:$('mode').value,rate:$('rate').value,shippingConfirmed:$('shippingConfirmed').checked,feesConfirmed:$('feesConfirmed').checked,checkoutConfirmed:$('checkoutConfirmed').checked});
 const swiss=value('swissPrice');
 const savings=swiss!==null&&r.total!==null?swiss-r.total:null;
 const rows=[[t('Seller payment (CHF converted)','Zahlung an Händler (umgerechnet)'),r.sellerTotal],[t('Customs assessment base','Bemessungsgrundlage'),r.taxBase],[t('Import VAT to pay','Zu zahlende Einfuhr-MWST'),r.vat],[t('Customs duty','Zollabgabe'),r.duty],[t('Carrier clearance','Verzollungsgebühr'),r.clearance],[t('Other domestic costs','Weitere Kosten bis Zielort'),r.domestic],[t('FX payment fees','Währungsgebühren'),r.fxFee]];
 $('costResult').innerHTML='<div class="cost-total"><span>'+t('Estimated total delivered cost','Geschätzter Gesamtpreis inklusive Lieferung')+'</span><strong>'+chf(r.total)+'</strong><span class="calc-confidence">'+(r.rankable?t('Inputs confirmed by you · estimate only','Von dir bestätigte Eingaben · nur Schätzung'):t('Unconfirmed inputs · do not rank as verified','Unbestätigte Angaben · kein verifizierter Gesamtpreis'))+'</span></div><div class="cost-breakdown">'+rows.filter(x=>x[1]!==undefined&&x[1]!==null).map(([k,v])=>'<div><span>'+k+'</span><strong>'+chf(v)+'</strong></div>').join('')+'</div>'+(r.vatWaived?'<p class="modal-note">'+t('Estimated import VAT is CHF 5 or less, so normally not collected. This does not waive courier charges.','Die geschätzte Einfuhr-MWST beträgt höchstens CHF 5 und wird normalerweise nicht erhoben. Kuriergebühren sind dadurch nicht ausgeschlossen.')+'</p>':'')+(savings!==null?'<div class="cost-saving">'+(savings>=0?t('Estimated savings vs Swiss offer: ','Geschätzte Ersparnis gegenüber Schweizer Angebot: '):t('Estimated additional cost vs Swiss offer: ','Geschätzte Mehrkosten gegenüber Schweizer Angebot: '))+chf(Math.abs(savings))+'</div>':'')+(r.warnings.length?'<ul class="cost-warnings">'+r.warnings.map(x=>'<li>'+safe(german?(warningDE[x]||x):x)+'</li>').join('')+'</ul>':'');
 }catch(e){$('costResult').innerHTML='<p class="modal-note">'+safe(e.message)+'</p>'}
}
$('costForm').addEventListener('input',compute);
$('costForm').addEventListener('submit',e=>{e.preventDefault();compute()});
$('mode').addEventListener('change',()=>{$('prepaidConfirm').hidden=$('mode').value!=='prepaid';$('recipientConfirm').hidden=$('mode').value==='prepaid';compute()});
compute();

// Swiss postal/courier imports: estimate only. Assumptions are supplied by the caller.
// Sources: https://www.bazg.admin.ch/en/courier-by-post-online-shopping-mail-order-importation-companies
// https://www.bazg.admin.ch/en/assessment-basis-import-tax-vat-act
// https://www.bazg.admin.ch/en/onlineshopping-taxable-goods-value-example
export const RATES={standard:0.081,reduced:0.026};
const round=n=>Math.round((n+Number.EPSILON)*100)/100;
const num=(name,v,required=true)=>{if(v===null||v===undefined||v===''){if(!required)return null;throw new Error(name+' is required.');}if(typeof v!=='number'||!Number.isFinite(v)||v<0)throw new Error(name+' must be a non-negative finite number.');return v;};
export function calculateLandedCost(input){
 const {mode='recipient',rate='standard',shippingConfirmed=false,feesConfirmed=false,checkoutConfirmed=false}=input;
 if(!['recipient','prepaid'].includes(mode))throw new Error('Select recipient-paid or fully prepaid checkout.');
 if(!Object.hasOwn(RATES,rate))throw new Error('Unknown Swiss import VAT rate.');
 const item=num('Item price excluding separately identified foreign VAT',input.item);
 const foreignVAT=num('Foreign VAT actually paid',input.foreignVAT??0);
 const shipping=num('Shipping and insurance in seller currency',input.shipping,false);
 const paymentFX=num('Payment CHF per currency unit',input.paymentFX);
 const customsFX=num('Customs CHF per currency unit',input.customsFX);
 if(paymentFX<=0||customsFX<=0)throw new Error('Exchange rates must be positive.');
 const clearance=num('Carrier clearance in CHF',input.clearance,false);
 const duty=num('Duty in CHF',input.duty,false);
 const domestic=num('Other costs to Swiss destination in CHF',input.domestic??0);
 const fxFee=num('Payment or conversion fees in CHF',input.fxFee??0);
 const warnings=[];
 if(!shippingConfirmed)warnings.push('Shipping to your Swiss address is unconfirmed.');
 if(shipping===null){warnings.push('Shipping price is missing; delivered cost cannot be calculated.');return {complete:false,rankable:false,warnings,total:null};}
 const sellerTotal=round((item+foreignVAT+shipping)*paymentFX);
 if(mode==='prepaid'){
   if(!checkoutConfirmed)warnings.push('Do not assume prepaid taxes: merchant must confirm all Swiss VAT, duty and clearance are included.');
   if(foreignVAT>0)warnings.push('Verify this is not additional foreign VAT charged alongside Swiss tax.');
   return {complete:checkoutConfirmed&&shippingConfirmed,rankable:checkoutConfirmed&&shippingConfirmed,mode,sellerTotal,foreignVATPaid:round(foreignVAT*paymentFX),clearance:0,duty:0,vat:null,taxBase:null,domestic:round(domestic),fxFee,total:round(sellerTotal+domestic+fxFee),warnings};
 }
 if(clearance===null||duty===null){warnings.push('Duty or carrier clearance is unknown; obtain a quote or enter an explicit estimate.');return {complete:false,rankable:false,mode,sellerTotal,foreignVATPaid:round(foreignVAT*paymentFX),total:null,warnings};}
 if(!feesConfirmed)warnings.push('Carrier fees or duty are estimates, so this offer must not be ranked as a confirmed delivered price.');
 if(foreignVAT>0)warnings.push('Foreign VAT is included in the amount paid but excluded from Swiss VAT assessment only if identified separately on the invoice.');
 const dutyLevied=duty<5?0:duty;
 const taxBase=round((item+shipping)*customsFX+clearance+dutyLevied+domestic);
 // The FOCBS worked example assesses on a rounded CHF base; actual collection/rounding can vary.
 const taxBaseRounded=Math.round(taxBase);
 const assessedVAT=round(taxBaseRounded*RATES[rate]);
 const vat=assessedVAT<=5?0:assessedVAT;
 const total=round(sellerTotal+clearance+dutyLevied+domestic+vat+fxFee);
 return {complete:shippingConfirmed&&feesConfirmed,rankable:shippingConfirmed&&feesConfirmed,mode,sellerTotal,foreignVATPaid:round(foreignVAT*paymentFX),taxBase,taxBaseRounded,vat,assessedVAT,rate:RATES[rate],duty:round(dutyLevied),clearance:round(clearance),domestic:round(domestic),fxFee,vatWaived:assessedVAT<=5,total,warnings};
}
export const landedCostTool = {
 name:'calculate_swiss_landed_cost',
 description:'Estimate the delivered CHF cost for ordinary online purchases shipped to Switzerland. Ask for merchant shipping, invoice tax breakdown, rates, duty and carrier fees. Unknown costs must be null, never zero. Prepaid mode requires confirmed all-inclusive checkout. Not a tax ruling.',
 parameters:{type:'object',additionalProperties:false,properties:{
  item:{type:'number',minimum:0,description:'Net item amount in seller currency, or all-inclusive checkout item amount in prepaid mode'},
  foreignVAT:{type:'number',minimum:0,description:'Separately identified foreign VAT actually paid, in seller currency'},
  shipping:{type:['number','null'],minimum:0,description:'Quoted shipping and insurance in seller currency; null if not known'},
  paymentFX:{type:'number',exclusiveMinimum:0,description:'CHF debited per seller currency unit'},
  customsFX:{type:'number',exclusiveMinimum:0,description:'FOCBS applicable foreign exchange sell rate; user-supplied estimate if not verified'},
  clearance:{type:['number','null'],minimum:0,description:'Known or explicitly estimated carrier clearance before import VAT in CHF'},
  duty:{type:['number','null'],minimum:0,description:'Calculated duty before de minimis in CHF; null if unknown'},
  domestic:{type:'number',minimum:0,description:'Other costs to Swiss destination not already included'},
  fxFee:{type:'number',minimum:0,description:'Additional payment conversion fee in CHF'},
  mode:{type:'string',enum:['recipient','prepaid']},
  rate:{type:'string',enum:['standard','reduced']},
  shippingConfirmed:{type:'boolean'},feesConfirmed:{type:'boolean'},checkoutConfirmed:{type:'boolean'}
 },required:['item','foreignVAT','shipping','paymentFX','customsFX','clearance','duty','domestic','fxFee','mode','rate','shippingConfirmed','feesConfirmed','checkoutConfirmed']}
};

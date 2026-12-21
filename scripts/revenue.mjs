import {pathToFileURL} from 'node:url';
export function model(a){
 const num=k=>{const v=Number(a[k]??0);if(!Number.isFinite(v)||v<0)throw Error('Invalid '+k);return v};
 const pct=k=>{const v=num(k);if(v>1)throw Error(k+' must be 0–1');return v};
 const visitors=num('visitors'),outbound=visitors*pct('clickRate'),affiliateClicks=outbound*pct('affiliateShare'),cpcClicks=outbound*pct('cpcShare');
 if(affiliateClicks+cpcClicks>outbound+1e-7)throw Error('CPA and CPC shares must be disjoint and sum to <=100%');
 const orders=affiliateClicks*pct('conversion')*(1-pct('returnRate'));
 const affiliate=orders*num('averageOrder')*pct('commission')*pct('attribution');
 const cpc=cpcClicks*num('cpc');
 const b2b=num('b2bAccounts')*num('b2bPrice');
 const sponsored=num('sponsoredSlots')*num('slotPrice');
 const revenue=affiliate+cpc+b2b+sponsored;
 const costs=num('fixedCost')+visitors*num('variableCostPerVisit')+num('paidAcquisition');
 const revenuePerVisit=visitors?(affiliate+cpc)/visitors:0;
 const variableMargin=revenuePerVisit-num('variableCostPerVisit');
 const breakEvenVisits=variableMargin>0?Math.max(0,(num('fixedCost')+num('paidAcquisition')-b2b-sponsored)/variableMargin):null;
 return {visitors,outbound,affiliateClicks,cpcClicks,orders,affiliate,cpc,b2b,sponsored,revenue,costs,operatingContribution:revenue-costs,revenuePerVisit,breakEvenVisits};
}
export const assumptions={visitors:50000,clickRate:.30,affiliateShare:.7,cpcShare:.2,conversion:.04,returnRate:.08,averageOrder:300,commission:.025,attribution:.8,cpc:.12,b2bAccounts:0,b2bPrice:99,sponsoredSlots:0,slotPrice:250,fixedCost:900,variableCostPerVisit:.005,paidAcquisition:0};
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 for(const visitors of [10000,50000,100000,250000])console.log(JSON.stringify(model({...assumptions,visitors})));
}

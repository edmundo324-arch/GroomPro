export type Offer={code:string;plan:string;name:string;cents:number;length:number;unit:'days'|'weeks'|'months';basis:'total'|'monthly';active:boolean};
export type SalesCatalog={revision:number;rates:Record<string,number>;offers:Offer[]};
export const emptySalesCatalog:SalesCatalog={revision:0,rates:{},offers:[]};
export function salesCatalogUpdate(old:SalesCatalog,input:any,features:string[],plans:string[]):SalesCatalog{
 if(input.revision!==old.revision)throw Error('Sales pricing changed. Reload the plans before saving.');
 const next={...old,revision:old.revision+1};
 if(input.action==='MODULE_RATES'){
 if(!input.rates||Array.isArray(input.rates)||typeof input.rates!=='object')throw Error('Enter a monthly price for each selected module.');
 for(const [code,v] of Object.entries(input.rates))if(!features.includes(code)||!validPrice(v))throw Error('Use an available module and a valid price.');
 return {...next,rates:input.rates};
 }
 const o=input.offer;
 if(!o||typeof o.code!=='string'||!/^[-A-Z0-9_]{1,40}$/.test(o.code)||!plans.includes(o.plan)||typeof o.name!=='string'||!o.name.trim()||o.name.length>120||!validPrice(o.cents)||!Number.isInteger(o.length)||o.length<1||o.length>3650||!['days','weeks','months'].includes(o.unit)||!['total','monthly'].includes(o.basis)||typeof o.active!=='boolean')throw Error('Review the offer code, plan, price and duration before saving.');
 return {...next,offers:[...old.offers.filter(x=>x.code!==o.code),{code:o.code,plan:o.plan,name:o.name.trim(),cents:o.cents,length:o.length,unit:o.unit,basis:o.basis,active:o.active}]};
}
function validPrice(n:unknown){return typeof n==='number'&&Number.isSafeInteger(n)&&n>=0&&n<=2147483647;}
export function offerEnds(start:Date,o:Pick<Offer,'length'|'unit'>){
 const end=new Date(start);
 if(o.unit==='months'){const day=end.getUTCDate();end.setUTCDate(1);end.setUTCMonth(end.getUTCMonth()+o.length);const last=new Date(Date.UTC(end.getUTCFullYear(),end.getUTCMonth()+1,0)).getUTCDate();end.setUTCDate(Math.min(day,last));}
 else end.setUTCDate(end.getUTCDate()+o.length*(o.unit==='weeks'?7:1));
 return end;
}
export function offerDescription(o:Offer,regular:number){return '$'+(o.cents/100).toFixed(2)+(o.basis==='total'?' total':' per month')+' for '+o.length+' '+(o.length===1?o.unit.slice(0,-1):o.unit)+', then $'+(regular/100).toFixed(2)+' per month';}


export function moduleTotal(features:string[],rates:Record<string,number>):number|null{
 const unique=[...new Set(features)];
 if(!unique.length||unique.some(code=>!Object.hasOwn(rates,code)||!validPrice(rates[code])))return null;
 const cents=unique.reduce((sum,code)=>sum+rates[code],0);
 return validPrice(cents)?cents:null;
}

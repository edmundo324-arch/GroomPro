const test=require('node:test'),assert=require('node:assert/strict');
require('./load-ts.cjs');
const {emptySalesCatalog,salesCatalogUpdate,moduleTotal,offerEnds,offerDescription}=require('../src/lib/subscription-offers.ts');
const {starterPlans}=require('../src/lib/subscription-tiers.ts');
const offer={code:'EXPO50',plan:'GP_GROWTH',name:'Grooming Expo',cents:5000,basis:'total',length:3,unit:'months',active:true};
test('expo offer and item rates are separate from regular plan pricing',()=>{
 assert.deepEqual(starterPlans.map(p=>p.monthlyCents),[4999,8999,12999,15999]);
 const rates={REPORTS:1299,INVENTORY:0};
 const catalog=salesCatalogUpdate(emptySalesCatalog,{action:'MODULE_RATES',rates,revision:0},Object.keys(rates),[]);
 assert.equal(moduleTotal(['REPORTS','INVENTORY','REPORTS'],catalog.rates),1299);
 assert.equal(moduleTotal(['REPORTS','MESSAGING'],catalog.rates),null);
 const result=salesCatalogUpdate(catalog,{action:'PROMOTION',offer,revision:1},[],['GP_GROWTH']);
 assert.equal(offerDescription(result.offers[0],12999),'$50.00 total for 3 months, then $129.99 per month');
 assert.throws(()=>salesCatalogUpdate(result,{action:'PROMOTION',offer,revision:1},[],['GP_GROWTH']),/Reload/);
});
test('days, weeks and month ends use the chosen term',()=>{
 const start=new Date('2028-01-31T12:00Z');
 for(const [unit,length,expected] of [['days',1,'2028-02-01'],['weeks',2,'2028-02-14'],['months',1,'2028-02-29'],['months',3,'2028-04-30']]){
 assert.equal(offerEnds(start,{unit,length}).toISOString().slice(0,10),expected);}
 assert.throws(()=>salesCatalogUpdate(emptySalesCatalog,{action:'PROMOTION',revision:0,offer:{...offer,length:-1}},[],['GP_GROWTH']));
});
test('only a developer starts a requested promotion, preserving its accepted price and duration',async()=>{
 const ts=require('typescript'),fs=require('fs'),rows=[],subscriptions=[],audits=[];
 const db={tenantSetting:{
 findUnique:async({where})=>rows.find(r=>where.id?r.id===where.id:r.tenantId===where.tenantId_settingKey.tenantId&&r.settingKey===where.tenantId_settingKey.settingKey),
 create:async({data})=>{rows.push({...data,id:'request'});},updateMany:async({where,data})=>{Object.assign(rows.find(r=>r.id===where.id),data);return {count:1}}
 },subscriptionPlan:{findUnique:async()=>({code:'GP_GROWTH',name:'Growth',active:true,monthlyCents:12999})},subscription:{findUnique:async()=>null,upsert:async x=>subscriptions.push(x)},auditEntry:{create:async x=>audits.push(x)}};
 db.$transaction=f=>f(db);
 rows.push({id:'groompro-platform-sales-catalog',value:{revision:1,offers:[offer],rates:{}}});
 let role='ADMIN';const api={},deps={'next/server':{NextResponse:{json:Response.json}},'@/src/lib/db':{db},'@/src/lib/platform-access':{platformSession:async()=>({tenantId:'shop',user:{role,id:'staff'}}),isPlatformAdmin:()=>role==='DEVELOPER'},'@/src/lib/request-policy':{withRequestPolicy:f=>f},'@/src/lib/subscription-offers':require('../src/lib/subscription-offers.ts')};
 new Function('require','exports',ts.transpileModule(fs.readFileSync('app/api/subscription-offers/route.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(k=>deps[k],api);
 const post=b=>api.POST({method:'POST',json:async()=>b});
 assert.equal((await post({action:'QUOTE',code:'expo50'})).status,200);
 assert.equal((await post({action:'REQUEST',code:'expo50',revision:0,regularCents:12999})).status,400);
 assert.equal((await post({action:'REQUEST',code:'expo50',revision:1,regularCents:12999})).status,200);
 assert.equal((await post({action:'START_OFFER'})).status,403);assert.equal(subscriptions.length,0);
 role='DEVELOPER';const res=await post({action:'START_OFFER'});assert.equal(res.status,200);assert.equal(subscriptions.length,1);assert.equal(audits.length,1);
 assert.equal((await post({action:'START_OFFER'})).status,400);
});

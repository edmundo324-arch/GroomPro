const test=require('node:test'),assert=require('node:assert/strict');
require('./load-ts.cjs');
const {addonSummary,changeAddon}=require('../src/lib/subscription-addons.ts');
const {findSettings}=require('../src/lib/settings-search.ts');

test('Rubber Doggies adds and removes Campaign Builder at its agreed price while staying on Salon',async()=>{
 const tenantId='rubber-doggies',flags=new Map(),audit=[],links=['MESSAGING'],rate={VISUAL_CAMPAIGNS:1500};
 const plan={code:'GP_SALON',name:'Salon',monthlyCents:8999};
 const db={$queryRaw:async()=>[],subscription:{findUnique:async()=>({plan:plan.code,status:'active'})},subscriptionPlan:{findUnique:async()=>plan},
 featureModule:{findMany:async()=>[{code:'VISUAL_CAMPAIGNS',name:'Campaign Builder'}]},tenantSetting:{findUnique:async()=>({value:{rates:rate}})},
 planFeature:{findMany:async()=>links.map(featureCode=>({featureCode})),findUnique:async({where})=>links.includes(where.planCode_featureCode.featureCode)},
 tenantFeature:{findMany:async({where})=>[...flags.values()].filter(f=>f.tenantId===where.tenantId),findUnique:async({where})=>flags.get(where.tenantId_featureCode.featureCode),
 upsert:async({where,create,update})=>{const code=where.tenantId_featureCode.featureCode;flags.set(code,flags.has(code)?{...flags.get(code),...update}:create)}},auditEntry:{create:async data=>audit.push(data)}};
 const input={code:'VISUAL_CAMPAIGNS',action:'ADD',plan:'GP_SALON',cents:1500};
 assert.equal((await addonSummary(db,tenantId)).total,8999);
 await assert.rejects(changeAddon(db,tenantId,'owner',{...input,cents:999}),/price/);
 const bought=await changeAddon(db,tenantId,'owner',input);
 assert.equal(bought.plan,'GP_SALON');assert.equal(bought.base,8999);assert.equal(bought.total,10499);
 await changeAddon(db,tenantId,'owner',input);assert.equal(audit.length,1);
 rate.VISUAL_CAMPAIGNS=2000;assert.equal((await addonSummary(db,tenantId)).total,10499);
 links.push('VISUAL_CAMPAIGNS');assert.equal((await addonSummary(db,tenantId)).total,8999);links.pop();
 plan.name='Solo Salon';const renamed=await addonSummary(db,tenantId);assert.equal(renamed.name,'Solo Salon');assert.equal(renamed.total,10499);
 const removed=await changeAddon(db,tenantId,'owner',{...input,action:'REMOVE'});assert.equal(removed.total,8999);assert.equal(removed.plan,'GP_SALON');assert.equal(audit.length,2);
});
test('search discovers new catalog modules and the monthly add-on controls',()=>{
 assert.ok(findSettings('monthly add-ons','ADMIN').some(e=>e.anchor==='monthly-addons'));
 assert.ok(findSettings('Coat Journal','ADMIN',[],[{name:'Coat Journal',code:'COAT_JOURNAL'}]).some(e=>e.anchor==='feature-COAT_JOURNAL'));
});

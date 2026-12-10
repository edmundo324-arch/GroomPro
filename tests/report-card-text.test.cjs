const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
test('report cards require explicit, configured text delivery at this shop',async()=>{
 let available=false, sent=0;
 const deps={
 'next/server':{NextResponse:{json:Response.json}},
 'request-location':{requestLocation:async()=> 'shop'},
 'employee-session':{getActiveEmployeeSession:async()=>({user:{id:'employee'}})},
 'request-policy':{withRequestPolicy:f=>f},'audit':{writeAudit:async()=>{}},
 'feature-access':{isFeatureEnabled:async()=>true},
 db:{db:{ticket:{findFirst:async({where})=>where.tenantId==='test'&&where.locationId==='shop'&&where.id==='ticket'?{id:'ticket',customerId:'family'}:null}}},
 sms:{TextingPlanError:class extends Error{},smsConfigured:async()=>available,sendCustomerSms:async()=>{sent++;return {communication:{id:'one'}}}}
 };
 const api={};
 new Function('require','exports',ts.transpileModule(fs.readFileSync('app/api/tickets/report-card/route.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(k=>deps[k]||deps[k.split('/').pop()]||{},api);
 const post=async overrides=>(await api.POST({headers:{get:()=> 'test'},cookies:{get:()=>({value:'s'})},json:async()=>({ticketId:'ticket',phoneId:'phone',body:'Example',action:'SEND_SMS',...overrides})})).status;
 assert.equal(await post({}),403);
 available=true;
 for(const patch of [{action:undefined},{action:'SAVE'},{phoneId:''},{body:' '},{ticketId:'other'}]) assert.equal(await post(patch),400);
 assert.equal(sent,0);
 assert.equal(await post({}),200);
 assert.equal(sent,1);
});

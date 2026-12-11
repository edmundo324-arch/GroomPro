require('./load-ts.cjs');
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
const presentation=require('../src/lib/calendar-presentation.ts');
const {validInstructions}=require('../src/lib/grooming-notes-rules.ts');
function route(file,deps){
 const exported={};
 const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function('exports','require',code)(exported,name=>deps[name]||{});
 return exported;
}
const common={'@/src/lib/calendar-presentation':presentation,'@/src/lib/arrival-order':require('../src/lib/arrival-order.ts'),'@/src/lib/recover-package-roles':require('../src/lib/recover-package-roles.ts'),'@/src/lib/whiteboard-roles':require('../src/lib/whiteboard-roles.ts'),'next/server':{NextResponse:Response},'@/src/lib/request-policy':{withRequestPolicy:fn=>fn,hidePlatformOwners:async()=>false}};
test('all six types survive notes validation and resolve separately for booked dogs, including old tickets',async()=>{
 const types=['GR','FW','FFT','VIP GR','VIP FW','VIP FFT'];
 const stored=['GR','FW','FFT','GR/FFT VIP','FW VIP','FFT VIP'];
 const lines=types.map((type,i)=>({petId:'dog'+i,packageName:type,role:type.includes('FW')?'BATH':'GROOM'}));
 types.forEach(classification=>assert.equal(validInstructions({classification,body:'',tbf:'',ears:'',tail:'',specialNotes:''}).classification,classification));
 const ticket={id:'ticket',pets:lines.map(({petId})=>({petId})),lines};
 const db={ticket:{findMany:async()=>[ticket]},location:{findFirst:async()=>({timezone:'UTC'})},whiteboardSnapshot:{findUnique:async()=>null},tenantSetting:{findMany:async()=>[],findUnique:async()=>null},user:{findMany:async()=>[]}};
 const api=route('app/api/whiteboard/route.ts',{...common,'@/src/lib/db':{db},'@/src/lib/calendar-presentation':presentation,'@/src/lib/operating-hours':require('../src/lib/operating-hours.ts'),'@/src/lib/workflow-settings':{workflowSettings:async()=>({})},'@/src/lib/request-location':{requestLocation:async()=>'here'},'@/src/lib/groomer-assignment':{boardAvailability:async()=>new Map(),reconcileEmployeeAssignments:async()=>{}}});
 const get=async()=>(await (await api.GET({headers:{get:()=>'shop'},nextUrl:new URL('https://test/?date=2026-12-02')})).json()).tickets[0].pets.map(p=>p.serviceType);
 assert.deepEqual(await get(),stored);
 db.tenantSetting.findMany=async()=>[{settingKey:presentation.petServiceTypesKey('ticket'),value:{dog0:'FW VIP'}}];
 assert.deepEqual(await get(),['FW VIP',...stored.slice(1)]);
 for(const type of stored)assert.equal(presentation.resolvedStyle('SCHEDULED|'+type).color,presentation.categoryColors[type]);
});
test('staff preview stays with the selected shop customer and only managers can reset access',async()=>{
 let role='FRONT',signed=true,resets=[],audits=[];
 const db={customer:{findFirst:async({where})=>where.tenantId==='shop'&&where.id==='abby-owner'?{id:where.id,phones:[{normalized:'5555550100'}]}:null},$transaction:fn=>fn({$queryRaw:async()=>{},tenantSetting:{deleteMany:async v=>resets.push(v.where)},auditEntry:{create:async v=>audits.push(v.data)}})};
 const api=route('app/api/customer-portal/support/route.ts',{...common,'@/src/lib/db':{db},'@/src/lib/platform-access':{platformSession:async()=>signed?{tenantId:'shop',user:{id:'employee',role}}:null},'@/src/lib/request-location':{requestLocation:async()=>'here'},'@/src/lib/customer-agreement-store':{readAgreementConfig:async()=>({}),agreementProfile:async(_db,_tenant,s)=>({id:s.customerId,pets:[]})},'../view':{portalView:async(t,l,s,p)=>({profile:p})}});
 const call=(action,customerId='abby-owner')=>api.POST({json:async()=>({customerId,action,tenantId:'ignored'})});
 assert.equal((await call('preview','other-shop-owner')).status,404);
 assert.equal((await (await call('preview')).json()).view.profile.id,'abby-owner');
 assert.equal((await call('edit')).status,400);
 assert.equal((await call('reset')).status,403);
 role='MANAGER';assert.equal((await call('reset')).status,200);
 assert.equal(resets[0].tenantId,'shop');assert.equal(resets[0].AND[0].value.equals,true);
 assert.equal(resets[0].AND[1].OR[0].value.equals,'abby-owner');
 assert.equal(audits[0].actorUserId,'employee');
 signed=false;assert.equal((await call('preview')).status,401);
});
test('Bonita has one package assignment per column, and waiting states survive changes without assigning fake employees',async()=>{
 const rules=require('../src/lib/whiteboard-roles.ts');
 const dog='bonita',ticket={id:'t',pets:[{petId:dog}],checkedInAt:new Date(),lines:[
  {id:'extra',petId:dog,role:'PREP'},{id:'prep',packageGroupKey:'pkg',petId:dog,role:'PREP'},
  {id:'wash',packageGroupKey:'pkg',petId:dog,role:'BATH'},{id:'groom',packageGroupKey:'pkg',petId:dog,role:'GROOM'}]};
 const values=new Map(),changes=[];
 const tx={$queryRaw:async()=>{},tenantSetting:{findUnique:async q=>values.get(q.where.tenantId_settingKey.settingKey),upsert:async q=>values.set(q.create.settingKey,{value:q.update.value})},ticketLine:{updateMany:async q=>{changes.push(q);return {count:q.where.id.in.length}}}};
 const db={tenantSetting:{findMany:async()=>[]},ticket:{findFirst:async()=>ticket},user:{findFirst:async()=>({id:'groomer',jobTitle:null})},$transaction:fn=>fn(tx)};
 let settings={};
 const api=route('app/api/whiteboard/route.ts',{...common,'@/src/lib/db':{db},'@/src/lib/whiteboard-roles':rules,'@/src/lib/workflow-settings':{workflowSettings:async()=>settings},'@/src/lib/request-location':{requestLocation:async()=>'here'},'@/src/lib/groomer-assignment':{syncActualGroomers:async()=>{}},'@/src/lib/employee-session':{getActiveEmployeeSession:async()=>({user:{id:'staff'}})},'@/src/lib/audit':{writeAudit:async()=>{}}});
 const patch=(lineRole,fields)=>api.PATCH({headers:{get:()=>'shop'},cookies:{get:()=>({value:'cookie'})},json:async()=>({ticketId:'t',petId:dog,action:'ASSIGN',lineRole,...fields})});
 assert.deepEqual(rules.boardLinesForDog(ticket.lines,dog,['PREP']).map(l=>l.id),['prep']);
 assert.equal((await patch('PREP',{userId:'staff'})).status,200);
 assert.deepEqual(changes[0].where.id.in,['prep']);
 assert.equal((await patch('BATH',{handoff:'PAW'})).status,200);
 assert.equal((await patch('GROOM',{handoff:'WAG'})).status,200);
 assert.equal(changes.length,1);
 assert.deepEqual(values.get(rules.handoffKey('t')).value,{'bonita:BATH':'PAW','bonita:GROOM':'WAG'});
 assert.equal((await patch('GROOM',{userId:'groomer'})).status,200);
 assert.deepEqual(values.get(rules.handoffKey('t')).value,{'bonita:BATH':'PAW'});
 assert.equal(changes.at(-1).data.assignedUserId,'groomer');
 settings={boardHandoffs:{PAW:{enabled:false,label:'Next',description:'Next at bath'}}};
 assert.equal((await patch('BATH',{handoff:'PAW'})).status,400);
 assert.equal(rules.boardHandoffs(settings.boardHandoffs).WAG.enabled,true);
 assert.equal(rules.boardHandoffs(settings.boardHandoffs).PAW.label,'Next');
 ticket.checkedInAt=null;
 assert.equal((await patch('GROOM',{userId:'groomer'})).status,409);
 ticket.lines=[{id:'one',petId:dog,role:'PREP'},{id:'two',petId:dog,role:'PREP'},{id:'other',petId:'honey',role:'PREP'}];
 assert.equal((await patch('PREP',{userId:'staff'})).status,200);
 assert.deepEqual(changes.at(-1).where.id.in,['one','two']);
});

test('FFT qualification is specific to the dog’s booked service',()=>{
 const {employeeCanHandleBoardRoles:can}=require('../src/lib/whiteboard-roles.ts');
 for(const type of ['FFT','FFT VIP'])assert.equal(can('Prep, Bath, FFT',['GROOM'],type),true);
 for(const type of ['GR','GR/FFT VIP','FW',''])assert.equal(can('Prep, Bath, FFT',['GROOM'],type),false);
 assert.equal(can('Prep,Bath',['PREP','BATH'],'GR'),true);
 assert.equal(can('Prep,Bath,Groom',['GROOM'],'GR'),true);
});

test('Whiteboard recognizes prep titles without granting unrelated qualifications',()=>{
 const {employeeCanHandleBoardRoles:can}=require('../src/lib/whiteboard-roles.ts');
 for(const name of ['Prepper','Preparer','Prep','Preparation']){
  assert.equal(can(name+', Bather',['PREP','BATH']),true);
  assert.equal(can(name,['PREP','BATH']),false);
  assert.equal(can(name+', Bather, FFT',['GROOM'],'GR'),false);
 }
 assert.equal(can('Bather',['PREP']),false);
});

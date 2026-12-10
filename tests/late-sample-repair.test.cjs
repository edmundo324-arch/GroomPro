const test=require('node:test'),assert=require('node:assert/strict'),ts=require('typescript'),fs=require('node:fs');
require('./load-ts.cjs');
const {scheduledCards}=require('../scripts/report-sample-timecards.ts');
const shop={id:'shop',timezone:'America/Chicago'};
const prefix='REPORT_SAMPLE_WORK_20261208:';
function fixture(){
 const workers=['PREP','BATH','GROOM'].map(jobTitle=>({id:jobTitle,jobTitle,locationId:'shop'}));
 const weekly=Array.from({length:7},(_,dayOfWeek)=>({dayOfWeek,id:'s'+dayOfWeek,startTime:'08:30',endTime:'17:00'}));
 const values=new Map(['EMPLOYEE_SKILLS','SHIFTS_WITH_Q','ROSTER_V2:done'].map(k=>[prefix+k,true]));
 values.set('REPORT_SAMPLE_CLOCK_20261209_V1',true);
 for(const w of workers)values.set('TIME_CLOCK:'+w.id,{revision:1,shifts:scheduledCards(w.id,[],weekly,[],()=>shop).added});
 const tickets=Array.from({length:18},(_,i)=>{
  const id='test'+i,scheduledStart=new Date(Date.UTC(2026,10,10+i,22,30));
  values.set(prefix+id,true);
  return {id,orderNumber:500+i,status:'CLOSED',locationId:'shop',scheduledStart,durationMin:160,closedAt:scheduledStart,totalCents:100,
   pets:[{id:'dog'+i,petId:'pet'}],lines:workers.map(w=>({id:id+w.id,role:w.id,petId:'pet',packageId:'package'}))};
 });
 const audit=[],roles=[],commissions=[];
 const db={$transaction:fn=>fn(db),$queryRaw:async()=>[],user:{findMany:async()=>workers},location:{findMany:async()=>[shop]},
  service:{findMany:async()=>[{name:'Anal Expression G'}]},auditEntry:{findMany:async()=>tickets.map(t=>({entityId:t.id})),create:async({data})=>audit.push(data)},
  ticket:{findMany:async()=>tickets,findUniqueOrThrow:async({where})=>tickets.find(t=>t.id===where.id)},
  ticketLine:{updateMany:async({where,data})=>{if(where.id)roles.push([where.id.in[0],data.assignedUserId])}},
  tenantSetting:{
   findUnique:async({where})=>{const k=where.tenantId_settingKey.settingKey;return values.has(k)?{value:values.get(k)}:null},
   findMany:async({where})=>[...values.keys()].filter(k=>k.startsWith(where.settingKey.startsWith)).map(settingKey=>({settingKey})),
   update:async({where,data})=>values.set(where.tenantId_settingKey.settingKey,data.value),
   create:async({data})=>values.set(data.settingKey,data.value),upsert:async({create})=>values.set(create.settingKey,create.value)}};
 const api={};
 const mock={
  '../src/lib/db':{db},'../src/lib/groomer-assignment':{employeeAvailable:async(t,u,l,d,min)=>min===1,syncActualGroomers:async()=>{}},
  '../src/lib/calendar-blocks':{resourceBlocked:async()=>false},'../src/lib/workflow-settings':{workflowSettings:async()=>({posLayout:{}})},
  '../src/lib/calendar-presentation':{petServiceTypesKey:id=>'types'+id,petServiceType:()=> 'GR'},
  '../src/lib/ticket-settlement':{ticketSettledCents:t=>t.totalCents},
  '../src/lib/employee-compensation':{finalizeTicketCommissions:async(tx,t,id)=>commissions.push(id)},
  '../src/lib/pricing':{},'../src/lib/board-display':{}
 };
 const source=fs.readFileSync('scripts/report-sample-work.ts','utf8');
 new Function('require','exports',ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(
  key=>mock[key]||require(key.startsWith('./')?'../scripts/'+key.slice(2):key),api);
 return {run:()=>api.repairSampleWork(db,'fixture'),roles,values,commissions,audit};
}
test('18 historical visits repair all 54 service assignments and attendance only once',async()=>{
 const f=fixture();
 assert.deepEqual(await f.run(),{tickets:18,dogs:18});
 assert.equal(f.roles.length,54);
 for(const [line,employee] of f.roles)assert.ok(line.endsWith(employee));
 assert.equal(f.commissions.length,18);
 assert.equal(f.audit.length,18);
 for(const key of ['PREP','BATH','GROOM']){
  const shifts=f.values.get('TIME_CLOCK:'+key).shifts.filter(s=>s.testScheduledEnd);
  assert.equal(shifts.length,18);
  assert.ok(shifts.every(s=>Date.parse(s.end)-Date.parse(s.testScheduledEnd)===130*60000&&s.breaks.length===1));
 }
 await f.run();
 assert.equal(f.roles.length,54);
 assert.equal(f.commissions.length,18);
 assert.equal(f.audit.length,18);
});

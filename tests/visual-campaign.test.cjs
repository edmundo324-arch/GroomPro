const test=require('node:test'),assert=require('node:assert/strict');
require('./load-ts.cjs');
const {editLibrary,emptyLibrary,checkRange,templateBodies}=require('../src/lib/visual-campaign.ts');
const {campaignDeliveries}=require('../src/lib/visual-campaign-delivery.ts');
const {defaultAppointmentMessagePolicy:policy}=require('../src/lib/appointment-message-policy.ts');
const now=new Date('2026-11-29T12:00:00Z');
const draft={id:require('node:crypto').randomUUID(),name:'After grooming',trigger:'REVIEW',body:'Thank you, {firstName}!',channels:['EMAIL'],checks:[],mode:'replace'};
test('draft, rename, duplicate, activate, conflict, pause and delete',()=>{
 let lib=emptyLibrary;
 const apply=(action,campaign,mode)=>lib=editLibrary(lib,{action,campaign,revision:lib.revision,mode},now);
 apply('save',draft);assert.equal(lib.campaigns[0].activated,null);
 apply('save',{...draft,name:'Review invitation'});const copy={...draft,id:require('node:crypto').randomUUID()};apply('save',copy);
 apply('activate',draft,'replace');assert.throws(()=>apply('activate',copy,'replace'),/already replaces/);apply('activate',copy,'both');
 assert.throws(()=>apply('delete',draft),/Deactivate/);apply('deactivate',draft);apply('delete',draft);assert.equal(lib.campaigns.length,1);
 assert.throws(()=>editLibrary(lib,{action:'delete',id:copy.id,revision:0}),/Another employee/);
});
test('templates use the current business wording, with calendar-month windows clamped to month end',()=>{
 assert.equal(templateBodies({...policy,pickupText:'Your own wording'}).PICKUP,'Your own wording');
 assert.equal(checkRange({amount:1,unit:'months',direction:'past'},new Date('2026-03-31T10:00Z')).gte.toISOString(),'2026-02-28T10:00:00.000Z');
});
test('other campaign delivery and upcoming appointment must both match the same business and customer',async()=>{
 const check={event:'campaign',direction:'past',unit:'weeks',amount:2,exists:true,campaignId:'prior'};
 const campaign={...draft,activated:'2026-10-01',checks:[check,{...check,event:'appointment',direction:'future'}]};
 let booked=true;const db={tenantSetting:{findMany:async({where})=>{assert.equal(where.tenantId,'business');return [{value:{id:'receipt'}}]}},communication:{findFirst:async({where})=>{assert.equal(where.customerId,'family');return {id:'receipt'}}},ticket:{findFirst:async({where})=>{assert.equal(where.tenantId,'business');assert.equal(+where.scheduledStart.gt,+now);return booked?{id:'ticket'}:null}}};
 const run=()=>campaignDeliveries(db,{campaigns:[campaign]},'business','family','REVIEW',['EMAIL'],now,now);
 assert.equal((await run())[0].campaign.id,draft.id);booked=false;assert.equal((await run())[0].campaign,null);
});
test('a future confirmation uses the appointment schedule and skips an already confirmed visit',async()=>{
 const target={...draft,id:'prior',trigger:'CONFIRMATION',activated:'2026-10-01'};
 const check={event:'campaign',direction:'future',unit:'days',amount:5,exists:true,campaignId:target.id};
 const campaign={...draft,activated:'2026-10-01',checks:[check]};
 let state=null;const start=new Date('2026-12-02T12:00Z'),db={ticket:{findMany:async()=>[{id:'t',scheduledStart:start,status:'OPEN',location:{timezone:'UTC'}}]},tenantSetting:{findMany:async()=>[{settingKey:'CUSTOMER_ATTENDANCE:t',value:state}]}};
 const run=()=>campaignDeliveries(db,{campaigns:[target,campaign]},'business','family','REVIEW',['EMAIL'],now,now,{...policy,confirmationTimes:[{daysBefore:1,time:'09:00'}]});
 assert.equal((await run())[0].campaign.id,draft.id);state={scheduledStart:start.toISOString(),confirmedAt:now.toISOString()};assert.equal((await run())[0].campaign,null);
});

test('marketing dates and send times use shop time and hold replacements until due',async()=>{
 const zone={id:'shop',timezone:'America/Chicago'};
 const schedule={start:'2026-12-02',end:'2026-12-02',mode:'time',time:'07:00',lunchEnd:'13:00'};
 const campaign={...draft,marketing:true,activated:'2026-11-01',schedule};
 const run=(at,db={})=>campaignDeliveries(db,{campaigns:[campaign]},'business','family','REVIEW',['EMAIL'],new Date(at),new Date(at),undefined,zone);
 assert.equal((await run('2026-12-02T05:00Z'))[0].campaign,null);
 assert.deepEqual(await run('2026-12-02T12:59Z'),[]);
 assert.equal((await run('2026-12-02T13:00Z'))[0].campaign,campaign);
 assert.equal((await run('2026-12-03T06:01Z'))[0].campaign,null);
 Object.assign(schedule,{mode:'lunch',time:'12:00'});
 assert.equal((await run('2026-12-02T18:15Z'))[0].campaign,campaign);
 assert.deepEqual(await run('2026-12-02T19:00Z'),[]);
 schedule.mode='closing';
 const day={date:schedule.start,open:'08:00',close:'15:00',closed:false};
 const db={location:{findFirst:async()=>zone},tenantSetting:{findUnique:async({where})=>where.tenantId_settingKey.settingKey.startsWith('SPECIAL_HOURS')?{value:[day]}:null}};
 assert.deepEqual(await run('2026-12-02T20:59Z',db),[]);
 assert.equal((await run('2026-12-02T21:00Z',db))[0].campaign,campaign);
 day.closed=true;assert.deepEqual(await run('2026-12-02T22:00Z',db),[]);
 assert.throws(()=>editLibrary(emptyLibrary,{action:'save',revision:0,campaign:{...draft,marketing:true,schedule:{...schedule,end:'2026-12-01'}}}),/date range/);
});

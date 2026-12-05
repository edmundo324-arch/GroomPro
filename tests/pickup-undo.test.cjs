require('./load-ts.cjs');const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
function fixture(){let signedIn=true;const ticket={id:'t',tenantId:'tenant',locationId:'shop',customerId:'c',status:'READY',pickupAt:new Date('2030-01-01T10:00Z'),checkedInAt:new Date('2030-01-01T09:00Z'),displayStatus:null,orderNumber:1},updates=[],audits=[];
const db={ticket:{findFirst:async q=>q.where.locationId&&q.where.locationId!==ticket.locationId?null:{...ticket},update:async q=>{assert.equal(q.where.status,ticket.status);if(q.where.pickupAt)assert.equal(+q.where.pickupAt,+ticket.pickupAt);updates.push(q);Object.assign(ticket,q.data);return{...ticket}},updateMany:async q=>{Object.assign(ticket,q.data);return{count:1}}},tenantSetting:{findUnique:async()=>null},auditEntry:{findFirst:async()=>({details:{previousStatus:'IN_PROGRESS',previousDisplayStatus:'Finishing'}})}};
class Request{constructor(url,o){this.url=url;this.headers=o.headers;this.body=o.body;this.cookies={get:()=>({value:'sid'})}}async json(){return JSON.parse(this.body)}clone(){return this}}
const deps={'@/src/lib/arrival-order':require('../src/lib/arrival-order.ts'),'next/server':{NextRequest:Request,NextResponse:{json:Response.json}},'@/src/lib/operating-hours':require('../src/lib/operating-hours.ts'),'@/src/lib/db':{db},'@/src/lib/employee-session':{getActiveEmployeeSession:async()=>signedIn?{user:{id:'employee'}}:null},'@/src/lib/customer-attendance':{recordStaffAttendance:async()=>{}},'@/src/lib/workflow-settings':{workflowSettings:async()=>({customStatuses:[]})},'@/src/lib/request-location':{requestLocation:async()=> 'shop'},'@/src/lib/audit':{writeAudit:async q=>audits.push(q)}};
deps['@/src/lib/offline-transaction']=require('../src/lib/offline-transaction.ts');
const api={};new Function('require','exports',ts.transpileModule(fs.readFileSync('src/lib/actions/ticket-status.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(k=>deps[k],api);
db.$queryRaw=async()=>[];db.$transaction=async f=>f(db);db.location={findFirst:async()=>({timezone:'America/Chicago'})};db.ticket.aggregate=async q=>{assert.equal(q.where.OR[0].scheduledStart.gte.toISOString(),'2030-01-01T06:00:00.000Z');return {_max:{arrivalPriority:3}}};
return{db,ticket,updates,audits,logout:()=>signedIn=false,call:b=>api.PATCH(new Request('https://test.invalid/api/tickets/status',{headers:new Headers({'x-tenant-id':'tenant'}),body:JSON.stringify({ticketId:'t',...b})}))};}
test('notice Undo restores the actual preceding status and tenant label, and clears the pickup timestamp',async()=>{const f=fixture(),r=await f.call({status:'CHECKED_IN',action:'UNDO_READY',expectedPickupAt:f.ticket.pickupAt.toISOString()});assert.equal(r.status,200);assert.equal(f.ticket.status,'IN_PROGRESS');assert.equal(f.ticket.displayStatus,'Finishing');assert.equal(f.ticket.pickupAt,null);assert.equal(f.audits[0].action,'UNDO_READY');});
test('expired notice, wrong shop and locked staff session cannot undo a later completion',async()=>{for(const change of [f=>f.ticket.locationId='other',f=>f.ticket.pickupAt=new Date('2030-01-02'),f=>f.logout()]){const f=fixture();change(f);const r=await f.call({status:'CHECKED_IN',action:'UNDO_READY',expectedPickupAt:'2030-01-01T10:00:00.000Z'});assert.ok(r.status>=400);assert.equal(f.updates.length,0);}});
test('changing Ready back from Whiteboard clears its pickup event; completing again gets a fresh grace period',async()=>{const f=fixture();assert.equal((await f.call({status:'IN_PROGRESS'})).status,200);assert.equal(f.ticket.pickupAt,null);assert.equal((await f.call({status:'READY'})).status,200);assert.ok(f.ticket.pickupAt instanceof Date);assert.equal(f.audits.at(-1).details.previousStatus,'IN_PROGRESS');});

test('check-in repairs missing arrival number and preserves original check-in time',async()=>{const f=fixture();f.ticket.status='CHECKED_IN';f.ticket.scheduledStart=new Date('2030-01-01T15:00:00Z');const original=+f.ticket.checkedInAt;const r=await f.call({status:'CHECKED_IN'});assert.equal(r.status,200);const d=await r.json();assert.equal(d.ticket.arrivalPriority,4);assert.equal(+new Date(d.ticket.checkedInAt),original);assert.equal(f.ticket.arrivalPriority,4)});
test('new check-in returns saved status, time and arrival number together',async()=>{const f=fixture();f.ticket.status='OPEN';f.ticket.checkedInAt=null;f.ticket.scheduledStart=new Date('2030-01-01T15:00:00Z');const r=await f.call({status:'CHECKED_IN'});assert.equal(r.status,200);const d=await r.json();assert.equal(d.ticket.status,'CHECKED_IN');assert.ok(d.ticket.checkedInAt);assert.equal(d.ticket.arrivalPriority,4)});

test('check-in uses the appointment day and shop, and retry preserves the saved number and time',async()=>{const f=fixture();f.ticket.status='OPEN';f.ticket.checkedInAt=null;f.ticket.scheduledStart=new Date('2030-01-01T15:00:00Z');let counted=0;f.db.ticket.aggregate=async q=>{counted++;assert.equal(q.where.tenantId,'tenant');assert.equal(q.where.locationId,'shop');assert.equal(q.where.OR[0].scheduledStart.gte.toISOString(),'2030-01-01T06:00:00.000Z');assert.equal(q.where.OR[0].scheduledStart.lt.toISOString(),'2030-01-02T06:00:00.000Z');return {_max:{arrivalPriority:6}}};assert.equal((await f.call({status:'CHECKED_IN'})).status,200);const original=+f.ticket.checkedInAt;const r=await f.call({status:'CHECKED_IN'});assert.equal(r.status,200);const d=await r.json();assert.equal(d.ticket.arrivalPriority,7);assert.equal(+new Date(d.ticket.checkedInAt),original);assert.equal(counted,1)});

test('a stale check-in request keeps the number assigned by another device while waiting for the shop lock',async()=>{const f=fixture();f.ticket.status='OPEN';f.ticket.checkedInAt=null;const firstCheckIn=new Date('2030-01-01T14:55:00Z');let locked=false;f.db.$queryRaw=async(strings,...values)=>{assert.match(strings.join('?'),/Location.*FOR UPDATE/);assert.deepEqual(values,['shop','tenant']);locked=true;Object.assign(f.ticket,{status:'CHECKED_IN',arrivalPriority:8,checkedInAt:firstCheckIn});return []};f.db.ticket.aggregate=async()=>{throw Error('The prior arrival number must not be replaced')};const r=await f.call({status:'CHECKED_IN'});assert.equal(r.status,200);const d=await r.json();assert.equal(locked,true);assert.equal(d.ticket.arrivalPriority,8);assert.equal(+new Date(d.ticket.checkedInAt),+firstCheckIn)});
test('a verified delayed check-in retains its device time and never overwrites an existing check-in',async()=>{
 const {offlineTransaction}=require('../src/lib/offline-transaction.ts'),recorded=new Date('2026-11-27T08:27:00Z');
 for(const existing of [null,new Date('2026-11-27T08:15:00Z')]){const f=fixture();f.ticket.status='OPEN';f.ticket.checkedInAt=existing;f.ticket.scheduledStart=new Date('2030-01-01T15:00:00Z');const r=await offlineTransaction.run({checkedInAt:recorded},()=>f.call({status:'CHECKED_IN',checkedInAt:'1900-01-01T00:00:00Z'}));assert.equal(r.status,200);const d=await r.json();assert.equal(d.ticket.checkedInAt,(existing||recorded).toISOString());assert.equal(d.ticket.arrivalPriority,4);assert.equal(f.ticket.scheduledStart.toISOString(),'2030-01-01T15:00:00.000Z');}
 const f=fixture();f.ticket.status='OPEN';f.ticket.checkedInAt=null;f.ticket.scheduledStart=new Date('2030-01-01T15:00:00Z');const before=Date.now(),r=await f.call({status:'CHECKED_IN',checkedInAt:recorded.toISOString()});assert.equal(r.status,200);assert.ok(+new Date((await r.json()).ticket.checkedInAt)>=before,'Ordinary status requests cannot supply a device time');
});

test('repair fills the missing shared order once and preserves the visit',async()=>{
 const f=fixture(),request={action:'REPAIR_ARRIVAL',status:'CHECKED_IN'};
 f.ticket.scheduledStart=f.ticket.checkedInAt;f.ticket.displayStatus='Ready for family';
 const before={...f.ticket};
 assert.equal((await f.call(request)).status,200);
 assert.deepEqual(f.ticket,{...before,arrivalPriority:4});
 assert.equal((await f.call(request)).status,200);
 assert.equal(f.updates.length,1);
});

test('staff can correct both visit times without changing status and stale edits are rejected', async () => {
 const f = fixture();
 for (const [field, value] of [['checkedInAt','2030-01-01T09:15:00Z'],['pickupAt','2030-01-01T10:15:00Z']]) {
  const edit = {status:'READY',action:'EDIT_VISIT_TIME',field,value,expectedAt:f.ticket[field].toISOString()};
  assert.equal((await f.call(edit)).status,200);
  assert.equal(+f.ticket[field],Date.parse(value));
  assert.equal(f.ticket.status,'READY');
  assert.equal((await f.call(edit)).status,409);
 }
 assert.equal((await f.call({status:'READY',action:'EDIT_VISIT_TIME',field:'pickupAt',value:'2030-01-01T08:00:00Z',expectedAt:f.ticket.pickupAt.toISOString()})).status,400);
});

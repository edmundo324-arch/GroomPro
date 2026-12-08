require('./load-ts.cjs');
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
function compile(file,deps){const api={};new Function('require','exports',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(k=>{if(!(k in deps))throw Error('Missing '+k);return deps[k]},api);return api;}
const json=(body,o={})=>({body,status:o.status||200});
function fixture(todayOnly=false){let approved=true,session=null,saved=null,restricted=false,configured=true,called=false,sent=false;const settings=new Map();const queries=[],writes=[],locations=[{id:'shop',name:'North',timezone:'America/Chicago'}];const ticket={id:'t',orderNumber:12,pickupAt:new Date('2030-01-01T10:00Z'),pets:[{pet:{name:'Tabby'}}],customer:{active:true,appointmentSms:true,invalidSmsNumber:false,phones:[{id:'p'}]}};
const db={location:{findMany:async q=>{assert.equal(q.where.tenantId,'tenant');return locations},findFirst:async q=>locations.find(l=>l.id===q.where.id)},tenantSetting:{findMany:async q=>Array.from(settings).filter(([k])=>k.startsWith(q.where.settingKey.startsWith)).map(([,value])=>({value})),findUnique:async q=>q.where.tenantId_settingKey.settingKey.startsWith('PICKUP_NOTICE_DEVICE:')?(saved?{value:saved}:null):(settings.has(q.where.tenantId_settingKey.settingKey)?{value:settings.get(q.where.tenantId_settingKey.settingKey)}:null),upsert:async q=>{writes.push(q);if(q.where.tenantId_settingKey.settingKey.startsWith('PICKUP_NOTICE_DEVICE:'))saved=q.update.value;else settings.set(q.where.tenantId_settingKey.settingKey,q.update.value)}},ticket:{findFirst:async q=>q.where.id==='t'&&q.where.tenantId==='tenant'&&q.where.locationId==='shop'?ticket:null,findMany:async q=>{queries.push(q);return[ticket]}},auditEntry:{findFirst:async()=>called?{id:'call'}:null},communication:{findFirst:async()=>sent?{id:'text',sentAt:ticket.pickupAt}:null}};
const deps={'@/src/lib/pricing':{},'@/src/lib/board-display':require('../src/lib/board-display.ts'),'@/src/lib/operating-hours':require('../src/lib/operating-hours.ts'),'@/src/lib/human-communication':require('../src/lib/human-communication.ts'),'@/src/lib/pickup-call':require('../src/lib/pickup-call.ts'),'next/server':{NextResponse:{json}},'@/src/lib/db':{db},'@/src/lib/device-authorization':{deviceApprovalCookie:'approval',deviceApproved:async(t,d,p)=>approved&&t==='tenant'&&d==='device'&&p==='proof'},'@/src/lib/business-context':{businessCookie:'tenant',deviceCookie:'device',sessionCookie:'session'},'@/src/lib/platform-business':{currentBusinessSession:async()=>session},'@/src/lib/platform-restrictions':{platformRestriction:async()=>restricted},'@/src/lib/appointment-message-store':{readAppointmentMessageSettings:async()=>({activeSince:'2029-01-01',policy:{pickupNoticesTodayOnly:todayOnly,enabled:true,pickupEnabled:true,pickupDelayMinutes:5,channels:['SMS'],publicOrigin:'https://test.invalid'}})},'@/src/lib/sms':{smsConfigured:()=>configured},'@/src/lib/feature-access':{customerContactFeature:'SMS',isFeatureEnabled:async()=>true},'@/src/lib/request-policy':{withRequestPolicy:h=>h}};
const api=compile('app/api/pickup-notices/route.ts',deps),request=(body={})=>({cookies:{get:k=>({value:({tenant:'tenant',device:'device',approval:'proof',session:'sid'})[k]})},json:async()=>body,nextUrl:new URL('https://test.invalid/api/pickup-notices?locationId=foreign'),headers:new Headers({'x-tenant-id':'foreign'})});return{ticket,api,request,queries,writes,locations,setSaved:v=>saved=v,deny:()=>approved=false,restrict:()=>restricted=true,unconfigure:()=>configured=false,contact:()=>called=true,send:()=>sent=true,nextCompletion:()=>ticket.pickupAt=new Date(+ticket.pickupAt+60000),signIn:role=>session={user:{role,id:'employee'}}};}
test('approved PIN-locked device receives only its assigned shop and never follows a caller-supplied tenant/location',async()=>{const f=fixture(),r=await f.api.GET(f.request());assert.equal(r.status,200);assert.equal(r.body.enabled,true);assert.equal(r.body.notices[0].pets,'Tabby');assert.equal(f.queries[0].where.tenantId,'tenant');assert.equal(f.queries[0].where.locationId,'shop');assert.equal(r.body.notices[0].scheduledFor,'2030-01-01T10:05:00.000Z');assert.equal('customer' in r.body.notices[0],false);});
test('unapproved, restricted, opted-out and unassigned multi-shop devices receive no ticket data',async()=>{for(const block of [f=>f.deny(),f=>f.restrict(),f=>f.setSaved({enabled:false,locationId:'shop'}),f=>f.locations.push({id:'two',name:'South'})]){const f=fixture();block(f);const r=await f.api.GET(f.request());assert.equal(f.queries.length,0);assert.ok(r.status===401||r.body.notices.length===0);}});
test('device preferences require a manager and a shop from the same tenant',async()=>{const f=fixture();assert.equal((await f.api.PUT(f.request({enabled:false,locationId:'shop'}))).status,401);f.signIn('EMPLOYEE');assert.equal((await f.api.PUT(f.request({enabled:false,locationId:'shop'}))).status,403);f.signIn('MANAGER');assert.equal((await f.api.PUT(f.request({enabled:false,locationId:'foreign'}))).status,400);assert.equal((await f.api.PUT(f.request({enabled:false,locationId:'shop'}))).status,200);assert.equal(f.writes[0].where.tenantId_settingKey.settingKey,'PICKUP_NOTICE_DEVICE:device');assert.equal((await f.api.GET(f.request())).body.notices.length,0);});
test('unconfigured texting never claims a pickup text is queued',async()=>{const f=fixture();f.unconfigure();assert.doesNotMatch((await f.api.GET(f.request())).body.notices[0].state,/is queued/);});

test('dismissal is shared by devices at the shop, retains ticket data and resets for a new completion',async()=>{
 const f=fixture(),body={ticketId:'t',locationId:'shop',readyAt:'2030-01-01T10:00:00.000Z'};
 assert.equal((await f.api.POST(f.request(body))).status,401);f.signIn('EMPLOYEE');
 // A customer's incoming call can justify dismissal without a recorded outgoing contact.
 assert.equal((await f.api.GET(f.request())).body.notices[0].contacted,false);
 assert.equal((await f.api.POST(f.request({...body,locationId:'foreign'}))).status,403);
 assert.equal((await f.api.POST(f.request({...body,readyAt:'old'}))).status,409);
 assert.equal((await f.api.POST(f.request(body))).status,200);
 assert.equal((await f.api.GET(f.request())).body.notices.length,0);
 f.nextCompletion();assert.equal((await f.api.GET(f.request())).body.notices.length,1);
 assert.ok(f.writes.every(q=>q.where.tenantId_settingKey.settingKey==='PICKUP_NOTICE_DISMISSED:t'));
});
test('a sent text allows dismissal without claiming a merely queued text was sent',async()=>{const f=fixture();f.signIn('EMPLOYEE');f.send();assert.equal((await f.api.POST(f.request({ticketId:'t',locationId:'shop',readyAt:'2030-01-01T10:00:00.000Z'}))).status,200)});

test('today follows the ready time in the shop timezone and all includes earlier days',async()=>{
 for (const todayOnly of [true,false]){
  const f=fixture(todayOnly);
  f.ticket.pickupAt=new Date(Date.now()-48*3600000);
  assert.equal((await f.api.GET(f.request())).body.notices.length,todayOnly?0:1);
  f.ticket.pickupAt=new Date();
  assert.equal((await f.api.GET(f.request())).body.notices.length,1);
 }
});

test('first sent ticket message stays the same after later texts or emails',()=>{
 const {firstTicketMessageAt}=require('../src/lib/pickup-call.ts');
 const early=new Date('2026-12-02T15:00Z'),later=new Date('2026-12-02T15:15Z');
 const messages=[{ticketId:'a',sentAt:later,channel:'SMS'},{ticketId:'b',sentAt:new Date(0),channel:'SMS'},{ticketId:'a',sentAt:null,channel:'SMS'},{ticketId:'a',sentAt:early,channel:'EMAIL'}];
 assert.equal(firstTicketMessageAt('a',messages),early);
 assert.equal(firstTicketMessageAt('c',messages),null);
});

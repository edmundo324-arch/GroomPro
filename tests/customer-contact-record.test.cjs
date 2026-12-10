require('./load-ts.cjs');
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
function fixture(){const ready=new Date(Date.now()-3600000);let signed=true,location='shop';const entries=[];const tx={$queryRaw:async()=>location==='shop'?[{status:'READY',pickupAt:ready,pickupCompletedAt:null,customerId:'c'}]:[],auditEntry:{findFirst:async q=>entries.find(e=>e.details.requestId===q.where.details?.equals)||null,create:async q=>{entries.push({...q.data,occurredAt:new Date()});return entries.at(-1)}}};tx.auditEntry.findFirst=async q=>entries.find(e=>e.details.requestId===q.where.details?.equals)||null;
const deps={'next/server':{NextResponse:{json:(body,o={})=>({body,status:o.status||200})}},'@/src/lib/db':{db:{$transaction:async f=>f(tx)}},'@/src/lib/platform-access':{platformSession:async()=>signed?{user:{tenantId:'tenant',id:'employee'}}:null},'@/src/lib/request-location':{requestLocation:async()=>location},'@/src/lib/request-policy':{withRequestPolicy:f=>f},'@/src/lib/pickup-call':require('../src/lib/pickup-call.ts')};const api={};new Function('require','exports',ts.transpileModule(fs.readFileSync('app/api/tickets/visit-history/route.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(id=>deps[id],api);const body={action:'CONTACT',ticketId:'t',readyAt:ready.toISOString(),method:'OTHER',contactedAt:new Date().toISOString(),note:'Customer called us',requestId:'request-1'};return {entries,body,logout:()=>signed=false,foreign:()=>location='other',save:patch=>api.PATCH({json:async()=>({...body,...patch}),headers:new Headers()})}}
test('contact records method and time without claiming outgoing communication, and retries do not duplicate',async()=>{const f=fixture();assert.equal((await f.save()).status,200);assert.equal(f.entries[0].action,'PICKUP_CONTACT_RECORDED');assert.equal(f.entries[0].details.note,'Customer called us');assert.equal((await f.save()).status,200);assert.equal(f.entries.length,1)});
test('contact requires employee and location and rejects stale completion or invalid method/time',async()=>{const f=fixture();assert.equal((await f.save({method:'FAX'})).status,400);assert.equal((await f.save({contactedAt:'2000-01-01'})).status,400);assert.equal((await f.save({readyAt:'old'})).status,409);f.foreign();assert.equal((await f.save()).status,404);f.logout();assert.equal((await f.save()).status,401);assert.equal(f.entries.length,0)});

test('same-minute contacts follow readiness and cannot modify an earlier reversed cycle',()=>{
 const {chronologicalVisitEntries}=require('../src/lib/pickup-call.ts');
 const readyAt='2026-12-09T18:15:00.000Z';
 const ready={action:'STATUS_CHANGE',details:{newStatus:'READY'},occurredAt:new Date(Date.parse(readyAt)+530)};
 const undo={action:'UNDO_READY',occurredAt:new Date(Date.parse(readyAt)+1000)};
 const contact={action:'PICKUP_CONTACT_RECORDED',details:{readyAt,contactedAt:readyAt},occurredAt:new Date(Date.parse(readyAt)+800)};
 const rows=chronologicalVisitEntries([undo,contact,ready]);
 assert.equal(rows[0].occurredAt.toISOString(),readyAt);
 assert.equal(rows[1],contact);
 assert.equal(rows[2],undo);
 assert.equal(chronologicalVisitEntries([contact,undo,ready])[0],ready);
 assert.equal(chronologicalVisitEntries([{...ready,details:{...ready.details,readyAt}}])[0].occurredAt.toISOString(),readyAt);
});

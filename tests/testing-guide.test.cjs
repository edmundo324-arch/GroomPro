require('./load-ts.cjs');
const guide=require('../src/lib/testing-guide.ts');
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),ts=require('typescript');
function fixture(){let actor={tenantId:'a',user:{id:'employee',firstName:'Test',lastName:'Maria',role:'FRONT'}},all=false;const rows=new Map(),writes=[],audits=[];const db={tenant:{findUnique:async()=>({id:actor.tenantId,name:'Paws A'}),findMany:async()=>[{id:'a',name:'Paws A'},{id:'b',name:'Paws B'}]},tenantSetting:{findMany:async({where})=>[...rows.values()].filter(r=>!where.tenantId||r.tenantId===where.tenantId),findUnique:async({where})=>rows.get(where.tenantId_settingKey.tenantId+':'+where.tenantId_settingKey.settingKey),upsert:async({where,create,update})=>{const key=where.tenantId_settingKey.tenantId+':'+where.tenantId_settingKey.settingKey;rows.set(key,rows.has(key)?{...rows.get(key),...update}:create);writes.push(create)}},auditEntry:{create:async x=>audits.push(x)},$queryRaw:async()=>[]};db.$transaction=fn=>fn(db);const deps={'next/server':{NextResponse:{json:(body,o={})=>({body,status:o.status||200})}},'@/src/lib/db':{db},'@/src/lib/request-policy':{withRequestPolicy:h=>h},'@/src/lib/platform-access':{platformSession:async()=>actor,isPlatformAdmin:()=>all},'@/src/lib/business-context':{businessId:()=>false},'@/src/lib/testing-guide':{guideItems:[{id:'1'}],guideStatuses:guide.guideStatuses}};const api={};new Function('require','exports',ts.transpileModule(fs.readFileSync('app/api/testing-guide/route.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(k=>deps[k],api);return{rows,writes,audits,owner:()=>all=true,logout:()=>actor=null,get:(query='')=>api.GET({nextUrl:new URL('https://test.invalid/'+query)}),put:(body)=>api.PUT({json:async()=>({testId:'1',status:'Passed',notes:'Works',revision:0,...body})})};}
test('testers can only read/write their business; platform owner can see both',async()=>{const f=fixture();f.rows.set('b:TEST_GUIDE_RESULT:1',{tenantId:'b',settingKey:'TEST_GUIDE_RESULT:1',value:{status:'Needs Attention',notes:'B notes'}});assert.equal((await f.get()).body.results.length,0);assert.equal((await f.get('?all=true')).status,403);assert.equal((await f.put({businessId:'b'})).status,200);assert.equal(f.writes[0].tenantId,'a');f.owner();assert.equal((await f.get('?all=true')).body.results.length,2);});
test('stale feedback cannot overwrite another saved result; invalid and signed-out writes rejected',async()=>{const f=fixture();await f.put({});assert.equal((await f.put({notes:'overwrite'})).status,409);assert.equal(f.writes.length,1);assert.equal((await f.put({revision:1,notes:'Reviewed'})).status,200);assert.equal((await f.put({testId:'unknown'})).status,400);f.logout();assert.equal((await f.get()).status,401);assert.equal((await f.put({})).status,401);});

test('partial checks remain distinct after reopening and can be completed later',async()=>{
 const f=fixture();
 const partial=await f.put({status:'Partially Tested',notes:'Second device pending'});
 assert.equal(partial.status,200);
 const original=(await f.get()).body.results[0];
 assert.equal(original.status,'Partially Tested');
 assert.equal(original.notes,'Second device pending');
 assert.equal((await f.put({status:'Passed',revision:original.revision})).status,200);
 assert.deepEqual((await f.get()).body.results.map(r=>r.status),['Passed']);
});

test('platform owner sees the actual shop name for legacy tenant IDs even when reviewing all businesses',async()=>{
 const f=fixture();
 f.owner();
 await f.put({});
 for(const query of ['', '?all=true']){
  const {body}=await f.get(query);
  assert.equal(body.businessId,'a');
  assert.equal(body.businessName,'Paws A');
  assert.equal(body.results[0].businessName,body.businessName);
 }
});

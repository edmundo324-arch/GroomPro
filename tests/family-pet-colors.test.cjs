const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');

test('one pet resolves against the whole family and a new sibling preserves earlier colors',async()=>{
 const pets=['gizmo','harley','honey','layla'].map(id=>({id})),owner={id:'family',pets};
 let saved,updates=0;
 const tx={$queryRaw:async()=>{},tenantSetting:{findUnique:async()=>saved,upsert:async({create})=>{saved=create;updates++}}};
 const db={customer:{findMany:async({where})=>{assert.equal(where.tenantId,'salon');return [owner]}},
  tenantSetting:{findMany:async()=>saved?[saved]:[]},$transaction:async fn=>fn(tx)};
 const deps={'next/server':{NextResponse:{json:Response.json}},'@/src/lib/db':{db},
  '@/src/lib/request-policy':{withRequestPolicy:fn=>fn},'@/src/lib/employee-session':{getActiveEmployeeSession:async()=>({})}};
 const route={};
 new Function('require','exports',ts.transpileModule(fs.readFileSync('app/api/pets/colors/route.ts','utf8'),
  {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(id=>deps[id],route);
 const request={headers:new Headers({'x-tenant-id':'salon'}),cookies:{get:()=>({value:'staff'})},nextUrl:new URL('https://example.test/api/pets/colors?id=honey')};
 const read=async()=>(await (await route.GET(request)).json()).colors;
 assert.deepEqual(await read(),{gizmo:0,harley:1,honey:2,layla:3});
 pets.unshift({id:'alfie'});
 assert.deepEqual(await read(),{alfie:0,gizmo:0,harley:1,honey:2,layla:3});
 await read();assert.equal(updates,2);
});

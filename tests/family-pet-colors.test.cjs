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

test('business settings save the palette and independent areas, including factory defaults for older businesses',async()=>{
 require('./load-ts.cjs');
 require.cache[require.resolve('../src/lib/db.ts')]={exports:{db:{}}};
 const {workflowDefaults,workflowSettings,validateWorkflow}=require('../src/lib/workflow-settings.ts');
 const {factoryPetAppearance}=require('../src/lib/family-pet-appearance.ts');
 const saved=validateWorkflow({...workflowDefaults,petAppearance:{colors:['#dae9fe'],areas:{history:false,items:true}}});
 const client={tenantSetting:{findUnique:async({where})=>where.tenantId_settingKey?.tenantId==='salon'?{value:saved}:{value:{}}}};
 const custom=(await workflowSettings('salon',client)).petAppearance;
 assert.deepEqual(custom.colors,['#dae9fe',...factoryPetAppearance.colors.slice(1)]);
 assert.equal(custom.areas.items,true);assert.equal(custom.areas.history,false);assert.equal(custom.areas.calendar,false);
 const original=(await workflowSettings('older-salon',client)).petAppearance;
 assert.deepEqual(original.areas,{tabs:true,notes:true,profiles:true,vip:true,history:true,calendar:false,items:false,other:true});
 assert.deepEqual(original.colors,factoryPetAppearance.colors);
});

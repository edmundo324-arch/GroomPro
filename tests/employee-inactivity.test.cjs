const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),ts=require('typescript');
function sessionFixture(age,method='GET',mode='INACTIVITY'){
 const now=Date.now(),updates=[],exports={};const session={id:'session',tenantId:'tenant',deviceId:'device',lastActiveAt:new Date(now-age),user:{id:'employee',active:true}};
 class Clock extends Date{constructor(...args){super(...(args.length?args:[now]))}static now(){return now}}
 const deps={'./request-authorization':{requestAuthorization:{getStore:()=>undefined}},'./action-context':{actionContext:{getStore:()=>null}},'next/headers':{headers:async()=>new Map([['x-groompro-method',method]])},'./workflow-settings':{workflowSettings:async()=>({inactivityMinutes:3,securityMode:mode})},'./db':{db:{employeeSession:{findFirst:async({where})=>where.tenantId==='tenant'?session:null,updateMany:async value=>{updates.push(value);return{count:1}}}}}};
 vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/lib/employee-session.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports,Date:Clock,require:id=>deps[id]||require(id)});return{exports,updates};
}
test('three-minute inactivity expires while session polling never renews it',async()=>{const active=sessionFixture(179999);assert.ok(await active.exports.getActiveEmployeeSession('tenant','session'));assert.equal(active.updates.length,0);const idle=sessionFixture(180001);assert.equal(await idle.exports.getActiveEmployeeSession('tenant','session'),null);assert.equal(await active.exports.getActiveEmployeeSession('other-tenant','session'),null)});
test('per-action protection still claims the grant on a protected write',async()=>{const f=sessionFixture(1000,'POST','PER_ACTION');assert.ok(await f.exports.getActiveEmployeeSession('tenant','session'));assert.equal(f.updates.length,1);assert.equal(f.updates[0].where.actionUsedAt,null);assert.ok(f.updates[0].data.actionUsedAt instanceof Date)});
test('only visible trusted interactions send activity; no polling or focus heartbeat',()=>{
 const listeners=new Map(),calls=[],exports={};const document={visibilityState:'visible',addEventListener:(name,fn)=>listeners.set(name,fn),removeEventListener:name=>listeners.delete(name)};
 vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/components/employee-activity.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,{exports,document,Date,AbortController,AbortSignal,navigator:{onLine:true},fetch:(...args)=>{calls.push(args);return Promise.resolve({status:204})},require:id=>id==='react'?{useEffect:fn=>fn(),useRef:value=>({current:value})}:require(id)});
 exports.EmployeeActivity({employee:{id:'employee',role:'GROOMER',firstName:'Test',lastName:'Staff'},scope:'tenant',onExpired:()=>{},onEmployeeChange:()=>{}});assert.equal(calls.length,0);assert.equal(listeners.has('focus'),false);listeners.get('pointerdown')({isTrusted:false});assert.equal(calls.length,0);document.visibilityState='hidden';listeners.get('keydown')({isTrusted:true});assert.equal(calls.length,0);document.visibilityState='visible';listeners.get('input')({isTrusted:true});assert.equal(calls.length,1);
});

test('returning to a tab checks identity without extending a shift or silently adopting another role',async()=>{
 const staff={id:'a',role:'BACK',firstName:'Test',lastName:'Staff'};
 for(const confirmed of [null,{...staff,id:'b',role:'ADMIN'},{...staff,role:'ADMIN'},{...staff,displayName:'Updated'}]){
  const listeners=new Map(),calls=[],exports={},changes=[];
  const document={visibilityState:'visible',addEventListener:(key,cb)=>listeners.set(key,cb),removeEventListener:key=>listeners.delete(key)};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/components/employee-activity.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports,document,Date,AbortController,AbortSignal,navigator:{onLine:true},fetch:async url=>{calls.push(url);return {ok:true,json:async()=>({employee:confirmed})}},require:()=>({useEffect:fn=>fn(),useRef:current=>({current})})});
  exports.EmployeeActivity({employee:staff,scope:'shop',onExpired:()=>changes.push('expired'),onEmployeeChange:e=>changes.push(e.displayName)});
  listeners.get('visibilitychange')();
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(calls,['/api/employee/session']);
  assert.deepEqual(changes,[confirmed?.displayName||'expired']);
 }
});

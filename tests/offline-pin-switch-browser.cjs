// One real Chrome profile, two employees, and a disconnected browser network adapter.
// The test shop's HTTP server uses the production grant issuer and replay verifier.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http');
const {spawn}=require('node:child_process'),ts=require('typescript'),assert=require('node:assert/strict');
const {NextRequest}=require('next/server');
const modules=new Map();
const aliases={react:'react/cjs/react.production.js','react/jsx-runtime':'react/cjs/react-jsx-runtime.production.js','react-dom':'react-dom/cjs/react-dom.production.js','react-dom/client':'react-dom/cjs/react-dom-client.production.js',scheduler:'scheduler/cjs/scheduler.production.js'};
function bundle(file){
 file=path.resolve(file);
 if(modules.has(file))return modules.get(file).id;
 const mod={id:modules.size,code:''};modules.set(file,mod);
 let code=fs.readFileSync(file,'utf8');
 if(/\.tsx?$/.test(file))code=ts.transpileModule(code,{compilerOptions:{esModuleInterop:true,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
 if(file.endsWith('.json'))code='module.exports='+code;
 if(file.endsWith('.css'))code='';
 mod.code=code.replace(/require\(['"]([^'"]+)['"]\)/g,(_,name)=>{
   let f=aliases[name]?path.resolve('node_modules',aliases[name]):path.resolve(path.dirname(file),name);
   if(!fs.existsSync(f))f=['.ts','.tsx','.js'].map(ext=>f+ext).find(fs.existsSync);
   return 'require('+bundle(f)+')';
 });
 return mod.id;
}
const ids={};
for(const [name,file] of Object.entries({react:'node_modules/'+aliases.react,dom:'node_modules/'+aliases['react-dom/client'],gate:'src/components/offline-shift-gate.tsx',pin:'src/components/action-pin.tsx',employee:'src/lib/employee-fetch.ts',device:'src/lib/offline-device.ts',auth:'src/lib/offline-pin-device.ts',store:'src/lib/offline-device-store.ts'}))ids[name]=bundle(file);
const users={Abby:{id:'Abby',role:'MANAGER',pinHash:'test-only-verified-hash-one'},'Zagla-M':{id:'Zagla-M',role:'BATHER',pinHash:'test-only-verified-hash-two'}};
const scope={tenantId:'shop',locationId:'front'};
const logged=[],saved=new Set(),checks=[],disabled=new Set();
require('./load-ts.cjs');
const deps={'./db':{db:{user:{findFirst:async({where})=>disabled.has(where.id)?null:users[where.id]}}},'./request-location':{requestLocation:async()=>scope.locationId},'./device-authorization':{deviceApprovalCookie:'groompro_device_approval',deviceApproved:async()=>true},'./roles':{isPlatformRole:()=>false},'./workflow-settings':{workflowSettings:async()=>({securityMode:'SESSION'})},'./platform-restrictions':{platformRestriction:async()=>false},'./offline-actions':require('../src/lib/offline-actions.ts'),'./offline-pin-proof':require('../src/lib/offline-pin-proof.ts')};
const verifier={};
new Function('require','exports',ts.transpileModule(fs.readFileSync('src/lib/offline-pin-server.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(n=>deps[n]||require(n),verifier);
const pinCrypto=require('../src/lib/pin.ts');
const manager={id:'manager',role:'MANAGER',pinPrefixHashes:null};
const staff={id:'staff',role:'FRONT',pinPrefixHashes:[]};
const mockDb={
 user:{findMany:async()=>[manager,staff],updateMany:async({where,data})=>{assert.equal(where.id,manager.id);Object.assign(manager,data)}},
 employeeSession:{findFirst:async()=>({userId:staff.id})},
 actionApproval:{create:async({data})=>{assert.equal(data.approverId,manager.id);assert.equal(data.requestHash,'a'.repeat(64));return {id:'verified-action'}}}
};
const sessionDeps={
 'next/server':require('next/server'),'node:crypto':require('node:crypto'),
 '@/src/lib/db':{db:mockDb},'@/src/lib/device-authorization':{deviceApprovalCookie:'groompro_device_approval',deviceApproved:async()=>true},
 '@/src/lib/roles':{isPlatformRole:()=>false},'@/src/lib/pin-vault':{pinVaultConfigured:()=>false},
 '@/src/lib/platform-restrictions':{platformRestriction:async()=>null},'@/src/lib/audit':{writeAudit:async()=>{}},
 '@/src/lib/pin':pinCrypto,'@/src/lib/employee-session':{createDeviceId:()=>'fixture'},
 '@/src/lib/pin-attempts':{allowPinAttempt:async()=>true},'@/src/lib/business-context':{businessId:()=>true},
 '@/src/lib/platform-business':{}
};
const sessionRoute={};
new Function('require','exports',ts.transpileModule(fs.readFileSync('app/api/employee/session/route.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(key=>sessionDeps[key],sessionRoute);
let cloudEmployee,documentOutage=false;const trace=[],approvalAttempts=[];
function app(){
 const {createElement:h,useState,useEffect}=m.react;
 function Workspace(){
   const [who,setWho]=useState('');
   useEffect(()=>{m.device.offlineBootstrap().then(s=>setWho(s?.employee.id||''))},[]);
   return h('div',{},h('output',{},who),h('button',{onClick:()=>m.employee.requestEmployeePin(who?'SWITCH':'SIGN_IN')},who||'PIN'),h(m.pin.ActionPin,{onSignedIn:e=>setWho(e.id)}));
 }
 m.dom.createRoot(document.getElementById('root')).render(h(m.gate.OfflineShiftGate,{},h(Workspace)));
 window.seed=async(name)=>{
   const scope={tenantId:'shop',locationId:'front',employeeId:name},now=Date.now();
   await m.store.saveDeviceSnapshot(scope,{scope,employee:{id:name,displayName:name,role:name==='Abby'?'MANAGER':'BATHER'},location:{id:'front',timezone:'America/Chicago'},start:new Date(now-86400000),through:new Date(now+86400000),fetchedAt:now,customers:[],tickets:[],drafts:[],notes:[],lookups:{}});
 };
 window.save=async(firstName)=>{
   const r=await m.device.deviceFetch('/api/customers',{method:'POST',body:JSON.stringify({firstName,lastName:'Outage',phone:firstName==='Tuesday Abby'?'5555550102':firstName==='Saved by Abby'?'5555550100':'5555550101'})});const data=await r.json();if(r.status!==202)throw Error(JSON.stringify(data));return [r.status,data];
 };
}
const html='<script id="groompro-install-capture"></script><main id="root"></main><script>const modules=['+[...modules.values()].map(x=>'(require,exports,module)=>{'+x.code+'}').join(',')+']; const cache={};function require(i){if(!cache[i]){const m=cache[i]={exports:{}};modules[i](require,m.exports,m)}return cache[i].exports}const m=Object.fromEntries(Object.entries('+JSON.stringify(ids)+').map(([k,id])=>[k,require(id)]));('+app.toString()+')();</script>';
const server=http.createServer(async(req,res)=>{
 try{
 const url=new URL(req.url,'http://localhost');let body='';for await(const c of req)body+=c;
 if(url.pathname==='/groompro-offline-worker.js'){res.setHeader('Content-Type','text/javascript');return res.end(fs.readFileSync('public/groompro-offline-worker.js'))}
 if(url.pathname==='/'&&documentOutage){res.writeHead(503);return res.end()}
 if(url.pathname==='/'){res.setHeader('Content-Type','text/html');res.setHeader('Set-Cookie','groompro_device=fixture; Path=/');return res.end(html)}
 trace.push([req.method,url.pathname]);
 const request=new NextRequest(url,{method:req.method,headers:{...req.headers,'x-tenant-id':'shop'},...(body?{body}:{})});
 const reply=(value,status=200)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(value))};
 if(url.pathname==='/api/employee/session' && req.method==='POST'){
   const b=JSON.parse(body);
   if(b.mode==='APPROVAL'){
     approvalAttempts.push(b.automatic);
     const result=await sessionRoute.POST(request);
     return reply(await result.json(),result.status);
   }
   if(b.mode==='CHECK_PREPARED_PIN'){checks.push(b.grant.employeeId);return reply({allowed:await verifier.checkPreparedPin(request,'shop',b.grant,b.proof)})}
   if(b.mode==='RESUME_OFFLINE'){cloudEmployee=await verifier.resumeShift(request,'shop',b.grant,b.key);return reply({employee:users[cloudEmployee]},cloudEmployee?200:403)}
   const name=b.pin==='51234'?'Abby':b.pin==='72345'?'Zagla-M':null;if(!name)return reply({error:'Wrong PIN'},401);
   cloudEmployee=name;const grant=await verifier.issueShiftGrant(request,'shop','fixture',users[name]);return reply({employee:{id:name,role:users[name].role},offlinePin:grant});
 }
 if(url.pathname==='/api/customers'&&req.method==='POST'){
   const actor=await verifier.replayShift(request,'shop');
   if(!actor)return reply({error:'Invalid author'},403);
   const meta=JSON.parse(decodeURIComponent(req.headers['x-groompro-offline']));
   if(!saved.has(meta.id)){logged.push([JSON.parse(body).firstName,actor.user.id]);saved.add(meta.id)}
   return reply({customer:{id:'offline-'+meta.id}});
 }
 if(url.pathname==='/api/device-authorization')return reply({approved:true});
 reply({});
 }catch(e){trace.push(String(e));res.statusCode=500;res.end(String(e))}
});
const delay=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 manager.pinHash=await pinCrypto.hashPin('51234');
 staff.pinHash=await pinCrypto.hashPin('123456');
 staff.pinPrefixHashes=await pinCrypto.hashPinPrefixes('123456');
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),'pmi-pin-switch-'));
 const proc=spawn(process.env.GROOMPRO_TEST_CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless','--disable-gpu','--no-first-run','--user-data-dir='+profile,'--remote-debugging-port=0','about:blank'],{stdio:'ignore',windowsHide:true});
 let socket;
 try{
  const portFile=path.join(profile,'DevToolsActivePort');for(let i=0;i<200&&!fs.existsSync(portFile);i++)await delay(50);
  const port=fs.readFileSync(portFile,'utf8').split('\n')[0],pages=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();
  socket=new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl);await new Promise(r=>socket.addEventListener('open',r,{once:true}));
  const pending=new Map();let id=0;
  socket.onmessage=e=>{const m=JSON.parse(e.data);if(m.method==='Runtime.exceptionThrown')console.error(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);pending.get(m.id)?.(m);pending.delete(m.id)};
  const call=(method,params={})=>new Promise((resolve,reject)=>{pending.set(++id,m=>m.error?reject(Error(m.error.message)):resolve(m.result));socket.send(JSON.stringify({id,method,params}))});
  const evaluate=async expression=>{const r=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value};
  const until=async(expr)=>{for(let i=0;i<120;i++){if(await evaluate(expr))return;await delay(80)}throw Error(expr+' timed out: '+await evaluate('document.body.innerText'))};
  const click=async name=>{const find='[...document.querySelectorAll("button")].find(b=>b.textContent==='+JSON.stringify(name)+')';await until('!!'+find);await evaluate(find+'.click()')};
  const pin=async(value)=>{await until('!!document.querySelector("input[type=password]")');await evaluate('document.querySelector("input[type=password]").focus()');await call('Input.insertText',{text:value});await evaluate('document.querySelector("input[type=password]")?.form?.requestSubmit()')};
  const offline=flag=>call('Network.emulateNetworkConditions',{offline:flag,latency:0,downloadThroughput:-1,uploadThroughput:-1});
  await call('Runtime.enable');await call('Network.enable');await call('Page.navigate',{url:origin});await until('typeof window.seed==="function"');
  const monday=Date.parse('2026-11-30T15:00:00-06:00'),tuesday=Date.parse('2026-12-01T08:00:00-06:00');
  const realNow=Date.now.bind(Date);let offset=monday-realNow();Date.now=()=>realNow()+offset;
  await evaluate('window.realNow=Date.now.bind(Date);window.clockOffset='+monday+'-realNow();Date.now=()=>realNow()+clockOffset');
  await evaluate('Promise.all([seed("Abby"),seed("Zagla-M")])');
  const atomic = await evaluate(`(async()=>{
    const scope={tenantId:'shop',locationId:'front',employeeId:'sync-test'};
    await seed(scope.employeeId);
    const {snapshot}=await m.store.readSnapshotAndOutbox(scope);
    const key=m.store.outboxKey(scope), receipt={command:{id:'accepted'},result:{}};
    await m.store.deviceUpdate(key,()=>({pending:[{id:'other-window'}],confirmed:[receipt]}));
    const refused=await m.store.saveDeviceSnapshot(scope,{...snapshot,fetchedAt:10},['accepted']);
    const afterRefusal=await m.store.readSnapshotAndOutbox(scope);
    await m.store.deviceUpdate(key,q=>({...q,pending:[]}));
    const stale=await m.store.saveDeviceSnapshot(scope,{...snapshot,fetchedAt:11},[]);
    const saved=await m.store.saveDeviceSnapshot(scope,{...snapshot,fetchedAt:12},['accepted']);
    const afterSave=await m.store.readSnapshotAndOutbox(scope);
    return [refused,afterRefusal.snapshot.fetchedAt===snapshot.fetchedAt,afterRefusal.queue.pending.length,stale,saved,afterSave.snapshot.fetchedAt,afterSave.queue.confirmed.length];
  })()`);
  assert.deepEqual(atomic,[false,true,1,false,true,12,0]);

  for(const [button,name,code] of [['PIN','Zagla-M','72345'],['Zagla-M','Abby','51234']]){await click(button);await pin(code);await until('document.querySelector("output")?.textContent==='+JSON.stringify(name))}
  // The full shop prepares active-employee during snapshot refresh. Activate the same saved scope here.
  await evaluate('m.device.activateLocalEmployee({...'+JSON.stringify(scope)+',employeeId:"Abby",idleMinutes:30,issuedAt:Date.now()})');
  await evaluate("void m.employee.requestEmployeePin('APPROVAL','a'.repeat(64)).then(result=>window.openedProtectedModule=result?.approval)");
  await until('!!document.querySelector("input[type=password]")');
  await call('Input.insertText',{text:'512'});
  await until("document.querySelector('[role=alert]')?.textContent.length>0");
  assert.equal(await evaluate('!!window.openedProtectedModule'),false);
  await call('Input.insertText',{text:'34'});
  await until("window.openedProtectedModule==='verified-action'");
  assert.deepEqual(approvalAttempts,[true,true]);
  assert.equal(manager.pinPrefixHashes.length,2);
  assert.equal(await evaluate("!!document.querySelector('input[type=password]')"),false);
  console.log('PASS: typing the final digits of an older manager PIN approved the requested module without a submit.');
  await evaluate('navigator.serviceWorker.register("/groompro-offline-worker.js").then(()=>navigator.serviceWorker.ready).then(w=>w.active.postMessage({type:"prepare-shell",assets:[]}))');
  await until('(async()=>!!(await caches.match("/__groompro_offline_shell")))()');
  documentOutage=true;
  await offline(true);
  assert.equal(await evaluate('navigator.onLine'),false);
  assert.equal(await evaluate('fetch("/api/employee/session").then(()=>false,()=>true)'),true);
  assert.equal((await evaluate('save("Saved by Abby")'))[0],202);
  await click('Abby');await click('Sign out');
  offset=tuesday-realNow();
  await call('Page.addScriptToEvaluateOnNewDocument',{source:'{const now=Date.now.bind(Date),offset='+tuesday+'-now();Date.now=()=>now()+offset}'});
  await call('Page.reload');await until('typeof window.seed==="function" && Date.now()>='+tuesday);
  assert.equal(await evaluate('navigator.onLine'),false);
  await click('Sign in with PIN');await pin('51234');
  await until('document.querySelector("output")?.textContent==="Abby"');
  assert.equal((await evaluate('save("Tuesday Abby")'))[0],202);
  await click('Abby');await click('Sign out');await click('Sign in with PIN');await pin('77777');
  await until('document.body.innerText.includes("PIN unavailable")');
  await evaluate('document.querySelector("input[type=password]").select()');await pin('72345');
  await until('document.querySelector("output")?.textContent==="Zagla-M"');
  assert.equal(await evaluate('(async()=>(await m.device.offlineStatus()).pending.length)()'),0);
  assert.equal((await evaluate('save("Saved by Zagla-M")'))[0],202);
  assert.deepEqual(logged,[]);
  documentOutage=false;await offline(false);
  for(let i=0;i<200 && (logged.length<3||cloudEmployee!=='Zagla-M');i++)await delay(100);
  assert.equal(cloudEmployee,'Zagla-M',JSON.stringify({trace,logged}));
  assert.deepEqual(logged.sort(),[['Saved by Abby','Abby'],['Saved by Zagla-M','Zagla-M'],['Tuesday Abby','Abby']]);
  assert.ok(checks.includes('Abby') && checks.includes('Zagla-M'));
  await until('typeof window.seed==="function" && !m.auth.localPinSession()');
  await offline(true);
  disabled.add('Abby');
  await offline(false);
  await until("(async()=>(await m.store.deviceRead('offline-pin-roster-v1'))?.some(row=>row.grant.employeeId==='Abby' && row.disabled))()");
  await offline(true);
  assert.equal(await evaluate("m.auth.unlockPin('51234').then(()=>true,()=>false)"),false);
  console.log('PASS: revoked access was checked automatically and denied on the next outage.');
  console.log('PASS: Monday 3 PM to Tuesday 8 AM, reopened offline, Abby and Zagla-M signed in and all three edits synced under their original names.');
 }finally{socket?.close();proc.kill();server.closeAllConnections();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

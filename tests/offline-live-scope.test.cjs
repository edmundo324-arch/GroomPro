require('./load-ts.cjs');
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),vm=require('node:vm');
for(const pending of [false,true])test(pending?'old employee queue stays intact while the current employee saves online':'new online edit recovers from a stale offline identity',async()=>{
 const scope={tenantId:'tenant',locationId:'shop',employeeId:'old'},store=new Map([['active-employee',{scope,validUntil:Date.now()+100000}],['snapshot',{tickets:[]}],['queue',{pending:pending?[{id:'old-command',employeeId:'old'}]:[],confirmed:[],archived:[]}]]),calls=[];
 const actions=require('../src/lib/offline-actions.ts');const deps={'./offline-pin-device':{localPinSession:()=>false,lockedForPin:()=>false,signChange:async()=>undefined},'./offline-actions':actions,'./offline-device-store':{snapshotKey:()=> 'snapshot',outboxKey:()=> 'queue',emptyOutbox:()=>({pending:[],confirmed:[],archived:[]}),readSnapshotAndOutbox:async()=>structuredClone({snapshot:store.get("snapshot"),queue:store.get("queue")}),deviceRead:async k=>structuredClone(store.get(k)),deviceUpdate:async(k,fn)=>{const v=fn(structuredClone(store.get(k)));store.set(k,v);return v}},'./offline-records':{findRecord:()=>({id:'t',updatedAt:'2026-11-22T00:00:00Z'}),projectOffline:()=>({ticket:{id:'t',status:'CHECKED_IN'}})}};
 const context={exports:{},require:k=>deps[k]||{},window:Object.assign(new EventTarget(),{location:{origin:'https://test.invalid'}}),navigator:{onLine:true},location:{origin:'https://test.invalid'},Headers,Response,URL,URLSearchParams,Event,CustomEvent,crypto,Date,Map,Set,fetch:async(url,init)=>{calls.push({url:String(url),init});if(pending&&String(url)==='/api/employee/session')return Response.json({employee:{id:'current'}});return !pending&&calls.length===1?Response.json({code:'OFFLINE_SCOPE_MISMATCH',error:'Old employee'},{status:403}):Response.json({ticket:{id:'t',status:'CHECKED_IN',arrivalPriority:4}})}};
 vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/lib/offline-device.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,context);
 const response=await context.exports.deviceFetch('/api/pos-operation',{method:'POST',body:JSON.stringify({kind:'STATUS',ticketId:'t',details:{status:'CHECKED_IN'}})});
 assert.equal(response.status,200);assert.equal(calls.length,2);assert.equal(new Headers(calls[0].init.headers).has('x-groompro-offline'),!pending);assert.equal(new Headers(calls[1].init.headers).has('x-groompro-offline'),false);assert.equal(store.get('queue').pending.length,pending?1:0);if(pending)assert.equal(store.get('queue').pending[0].id,'old-command');assert.equal(store.get('active-employee'),undefined);
});

for(const scenario of ['online','offline','related edit'])test('an older ticket outside the device copy: '+scenario,async()=>{
 const scope={tenantId:'tenant',locationId:'shop',employeeId:'employee'};
 const prior={id:'existing',url:'/api/pos-operation',method:'POST',body:JSON.stringify({kind:'STATUS',ticketId:scenario==='related edit'?'old':'another'})};
 const queue={pending:[prior],confirmed:[],archived:[]};
 const snapshot={tickets:[]};
 const active={scope,validUntil:Date.now()+60000};
 const deps={
  './offline-actions':require('../src/lib/offline-actions.ts'),
  './offline-pin-device':{localPinSession:()=>false,lockedForPin:()=>false},
  './offline-device-store':{outboxKey:()=> 'queue',snapshotKey:()=> 'snapshot',readSnapshotAndOutbox:async()=>({queue,snapshot}),deviceRead:async key=>({queue,snapshot,'active-employee':active})[key]},
  './offline-records':{findRecord:()=>undefined,projectOffline:()=>{throw Error('Missing ticket')}}
 };
 const calls=[];
 const context={exports:{},require:key=>deps[key]||{},window:Object.assign(new EventTarget(),{location:{origin:'https://test.invalid'}}),navigator:{onLine:scenario!=='offline'},location:{origin:'https://test.invalid'},Headers,Response,URL,Event,CustomEvent,crypto,Date,fetch:async(url,init)=>{
  if(String(url)==='/api/employee/session')return Response.json({employee:{id:'employee'}});
  calls.push(JSON.parse(init.body));return Response.json({ok:true});
 }};
 vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/lib/offline-device.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,context);
 const intent={kind:'STATUS',ticketId:'old',details:{status:'READY'},requestKey:'original'};
 const response=await context.exports.deviceFetch('/api/pos-operation',{method:'POST',body:JSON.stringify(intent)});
 assert.equal(response.status,scenario==='online'?200:409);
 assert.deepEqual(calls,scenario==='online'?[intent]:[]);
 assert.deepEqual(queue.pending,[prior]);
});

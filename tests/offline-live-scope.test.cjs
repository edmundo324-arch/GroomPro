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

for(const subject of ['ticket','PET','CUSTOMER'])for(const scenario of ['online','offline','related edit',...(subject==='ticket'?['synced rebook','unknown rebook','pending rebook']:[])])test(subject+' outside the device copy: '+scenario,async()=>{
 const scope={tenantId:'tenant',locationId:'shop',employeeId:'employee'};
 const prior={id:'existing',url:'/api/pos-operation',method:'POST',body:JSON.stringify({kind:'STATUS',ticketId:scenario==='related edit'?'old':'another'})};
 if(subject!=='ticket'&&scenario==='related edit')Object.assign(prior,{url:'/api/grooming-notes',method:'PATCH',body:JSON.stringify({permanent:subject,entityId:'old',value:'first'})});
 if(scenario==='pending rebook')prior.id='rebook';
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
  if(String(url)==='/api/tickets/offline-rebook')return Response.json({ticket:{id:scenario==='synced rebook'?'offline-rebook':'different'}});
  calls.push(JSON.parse(init.body));return Response.json({ok:true});
 }};
 vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/lib/offline-device.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,context);
 const intent=subject!=='ticket'?{permanent:subject,entityId:'old',previous:'test',value:''}:{kind:'STATUS',ticketId:scenario.endsWith('rebook')?'offline-rebook':'old',details:{status:'READY'},requestKey:'original'};
 const response=await context.exports.deviceFetch(subject==='ticket'?'/api/pos-operation':'/api/grooming-notes',{method:subject==='ticket'?'POST':'PATCH',body:JSON.stringify(intent)});
 assert.equal(response.status,['online','synced rebook'].includes(scenario)?200:409);
 assert.deepEqual(calls,['online','synced rebook'].includes(scenario)?[intent]:[]);
 assert.deepEqual(queue.pending,[prior]);
});

for(const endpoint of ['/api/employee-schedules','/api/schedule-overrides?start=2026-12-10&end=2026-12-10','/api/staff-tasks','/api/tickets/checkout?ticketId=visit','/api/grooming-notes?customerId=family&ticketId=visit','/api/catalog','/api/catalog?offerHistory=1','/api/customers/search?q=BellaQA','/api/customers/search?q=John&purpose=prepaid-gift','/api/customers/list','/api/customers/list?purpose=messaging','/api/pets?q=BellaQA','/api/customers/account?customerId=owner'])
test('an unrelated pending ticket does not hide current directory matches or access denial '+endpoint,async()=>{
 const scope={tenantId:'tenant',locationId:'shop',employeeId:'employee'};
 const prior={...scope,id:'prior',method:'POST',url:'/api/pos-operation',body:'{}',issue:'Employee review required'};
 const queue={pending:[prior],confirmed:[],archived:[]},snapshot={customers:[],tickets:[]};
 const active={scope,validUntil:Date.now()+60000};
 const deps={
  './offline-actions':require('../src/lib/offline-actions.ts'),
  './offline-pin-device':{localPinSession:()=>false,lockedForPin:()=>false},
  './offline-device-store':{outboxKey:()=> 'queue',snapshotKey:()=> 'snapshot',readSnapshotAndOutbox:async()=>({queue,snapshot}),deviceRead:async key=>({queue,snapshot,'active-employee':active})[key]},
  './shop-link':{peerEdits:()=>[]},
  './offline-records':{offlineReadRecords:()=>({source:'device'}),projectOffline:()=>({})}
 };
 let status=200,calls=0;
 const context={exports:{},require:k=>deps[k]||{},window:Object.assign(new EventTarget(),{location:{origin:'https://test.invalid'}}),navigator:{onLine:true},location:{origin:'https://test.invalid'},Headers,Response,URL,URLSearchParams,Event,CustomEvent,crypto,Date,structuredClone,fetch:async(url,init)=>{
  calls++;assert.equal(init.cache,'no-store');return Response.json({source:'server'},{status});
 }};
 vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/lib/offline-device.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,context);
 const read=()=>context.exports.deviceFetch(endpoint);
 assert.equal((await (await read()).json()).source,'server');
 status=403;assert.equal((await read()).status,403);
 assert.deepEqual(queue.pending,[prior]);
 const gift=endpoint.includes('purpose=prepaid-gift');
 const scheduleRead=endpoint.startsWith('/api/employee-schedules')||endpoint.startsWith('/api/schedule-overrides');
 const needsLiveRead=!endpoint.startsWith('/api/catalog')&&!scheduleRead;
 queue.pending.push({...prior,id:'related-edit',url:scheduleRead?'/api/schedule-overrides':endpoint.startsWith('/api/catalog')?'/api/catalog':'/api/customers/owner',method:'PATCH'});
 assert.equal((await (await read()).json()).source,needsLiveRead?'server':'device');
 if(endpoint==='/api/pets?q=BellaQA'||endpoint==='/api/customers/search?q=BellaQA'){
   const pets=endpoint.startsWith('/api/pets'),key=pets?'pets':'customers';
   const row=(id,label)=>({id,firstName:label,lastName:label,name:label,customerId:id==='local'?'owner':id,pets:[],active:true});
   Object.assign(snapshot,{scope,customers:[row('owner','BellaQA edited'),row('stale','BellaQA stale')]});
   snapshot.customers[0].pets=[row('local','BellaQA pet')];
   deps['./offline-records'].offlineReadRecords=()=>({[key]:pets?snapshot.customers[0].pets:snapshot.customers});
   context.fetch=async()=>Response.json({[key]:[row('new','BellaQA online'),row(pets?'local':'owner','BellaQA old')]});
   const merged=await (await read()).json();
   assert.deepEqual(merged[key].map(r=>r.name).sort(),[pets?'BellaQA pet':'BellaQA edited','BellaQA online'].sort());
   deps['./offline-records'].offlineReadRecords=()=>({source:'device'});
 }
 queue.pending.pop();
 context.navigator.onLine=false;
 if(gift)assert.equal((await read()).status,503);
 else assert.equal((await (await read()).json()).source,'device');
 if(endpoint==='/api/staff-tasks'||endpoint.startsWith('/api/tickets/checkout')){
   context.navigator.onLine=true;
   queue.pending.push({...prior,id:'pending-local',url:endpoint==='/api/staff-tasks'?endpoint:'/api/pos-operation',body:JSON.stringify({ticketId:'visit'})});
   assert.equal((await (await read()).json()).source,'device');
   queue.pending.pop();
 }
 assert.equal(calls,needsLiveRead?3:2);
 assert.deepEqual(queue.pending,[prior]);
});

test('a blocked check-in permits independent staff tasks in order only for the same signed-in scope',()=>{
 const scope={tenantId:'tenant',employeeId:'owner',locationId:'shop'};
 const ctx={exports:{},require:k=>k==='./offline-actions'?require('../src/lib/offline-actions.ts'):{},window:new EventTarget(),location:{origin:'https://test.invalid'},URL,Date,Event,CustomEvent};
 const source=fs.readFileSync('src/lib/offline-device.ts','utf8')+'\nexports.nextTask=independentTask;';
 vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,ctx);
 const blocked={...scope,id:'conflict',issue:'review',url:'/api/pos-operation',method:'POST',body:JSON.stringify({kind:'STATUS',ticketId:'ticket',details:{status:'CHECKED_IN'}})};
 const task={...scope,id:'task',url:'/api/staff-tasks',method:'POST',body:JSON.stringify({action:'SAVE',id:'qa'})};
 const next=(...pending)=>ctx.exports.nextTask(pending,scope);
 assert.equal(next(blocked,task),task);
 for(const patch of [{issue:'review'},{employeeId:'other'},{locationId:'other'},{tenantId:'other'},{follows:'conflict'},{url:'/api/communications'},{method:'DELETE'}]){
  assert.equal(next(blocked,{...task,...patch},{...task,id:'later'}),undefined);
 }
 assert.equal(next({...blocked,issue:undefined},task),undefined);
});

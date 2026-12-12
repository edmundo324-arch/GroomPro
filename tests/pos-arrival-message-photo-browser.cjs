// Actual POS arrival, message, and pet-photo controls against an isolated fake API.
// Nothing in this fixture connects to a business, sends a message, or changes hosted records.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),ts=require('typescript'),{spawn}=require('node:child_process'),{createServer}=require('node:http');
const root=path.resolve(__dirname,'..'),modules=new Map(),styles=new Set();
const aliases={react:'node_modules/react/cjs/react.production.js','react/jsx-runtime':'node_modules/react/cjs/react-jsx-runtime.production.js','react-dom':'node_modules/react-dom/cjs/react-dom.production.js','react-dom/client':'node_modules/react-dom/cjs/react-dom-client.production.js',scheduler:'node_modules/scheduler/cjs/scheduler.production.js'};
const stubs={
 'floating-editor-window.tsx':`const React=require('react');exports.usePreferenceScope=()=>'fixture-business:fixture-shop:anton';exports.FloatingEditorWindow=({title,children,onClose,style})=>React.createElement('section',{role:'dialog','aria-label':title,className:'fixture-dialog',style},React.createElement('header',{},title,React.createElement('button',{'aria-label':'Close '+title,onClick:onClose},'×')),children);`,
 'pos-window-frame.tsx':`const React=require('react');exports.PosWindowFrame=({children,className,style})=>React.createElement('section',{className,style},children);exports.PosFullSizeButton=()=>null;`,
 'pos-layout-controls.tsx':`const React=require('react');exports.usePhoneTicket=()=>false;exports.TicketTabs=()=>null;exports.TicketTopLayout=({controls})=>React.createElement('div',{className:'fixture-details'},Object.keys(controls).map(key=>React.createElement('div',{key},controls[key])));exports.TicketBottomLayout=()=>null;`,
 'pos-items.tsx':`const React=require('react');exports.PosItemFinder=()=>null;exports.PosItems=({lines})=>React.createElement('section',{'aria-label':'Ticket Items'},lines.map(line=>React.createElement('p',{key:line.id},line.description)));`,
 'business-library.tsx':'exports.BusinessLibrary=()=>null;',
};
for(const [file,names] of Object.entries({
 'pickup-call.tsx':['PickupCall'],'ticket-follow-ups.tsx':['TicketFollowUps'],'customer-deposit.tsx':['CustomerDeposit','ApplyCustomerCredit'],'ticket-void.tsx':['TicketVoid'],'ticket-refunds.tsx':['TicketRefunds'],'ticket-referral-rewards.tsx':['TicketReferralRewards'],'ticket-promotions.tsx':['TicketPromotions'],'grooming-progress.tsx':['GroomingProgress'],'visit-history.tsx':['VisitHistory'],'appointment-history.tsx':['AppointmentHistory'],'grooming-notes.tsx':['GroomingNotes'],'customer-identification.tsx':['CustomerIdentification'],'report-card.tsx':['ReportCard'],'ticket-prepaid.tsx':['TicketPrepaid'],'ticket-gift-cards.tsx':['TicketGiftCards'],'customer-profile.tsx':['CustomerProfile'],'catalog-workspace.tsx':['MembershipEnrollment'],'ticket-tips.tsx':['TicketTips'],'help-popup.tsx':['HelpPopup']
}))stubs[file]=names.map(name=>'exports.'+name+'=()=>null;').join('');
if(process.argv.includes('--phone-header')||process.argv.includes('--confirmation'))delete stubs['pos-layout-controls.tsx'];
if(process.argv.includes('--line-colors'))delete stubs['pos-items.tsx'];
function bundle(file){
 file=path.resolve(root,file);if(modules.has(file))return file;
 if(file.endsWith('.css')){styles.add(file);modules.set(file,'');return file;}
 if(file.endsWith('.json')){modules.set(file,'module.exports='+fs.readFileSync(file,'utf8')+';');return file;}
 let code=stubs[path.basename(file)]??fs.readFileSync(file,'utf8');
 if(/\.tsx?$/.test(file))code=ts.transpileModule(code,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
 modules.set(file,'');code=code.replace(/require\(['"]([^'"]+)['"]\)/g,(_,id)=>{let dependency=aliases[id];if(!dependency){dependency=path.resolve(path.dirname(file),id);if(!fs.existsSync(dependency))dependency=['.ts','.tsx','.js'].map(ext=>dependency+ext).find(p=>fs.existsSync(p));}if(!dependency)throw Error('Unresolved '+id+' from '+file);return `require(${JSON.stringify(bundle(dependency))})`;});modules.set(file,code);return file;
}
const react=bundle(aliases.react),client=bundle(aliases['react-dom/client']),pos=bundle('src/components/pos-ticket-record.tsx'),device=bundle('src/lib/offline-device.ts'),deviceStore=bundle('src/lib/offline-device-store.ts');
const syncFixture=process.argv.includes('--export-shop-fixture');
if(syncFixture){
 stubs['module-view.tsx']='exports.useModuleRefresh=()=>({visible:true,revision:0});exports.useModuleVisible=()=>true;';
 stubs['calendar-map.tsx']='exports.CalendarMap=()=>null;';
 stubs['calendar-coverage.tsx']='exports.CalendarCoverage=()=>null;';
 stubs['calendar-sidebar.tsx']='exports.CalendarSidebar=()=>null;';
 stubs['portal-requests.tsx']='exports.PortalRequests=()=>null;';
}
const calendar=syncFixture?bundle('src/components/calendar-workspace.tsx'):'';
const indicator=syncFixture?bundle('src/components/offline-indicator.tsx'):'';
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'groompro-pos-arrival-')),fixture=path.join(temp,'fixture.html'),profile=path.join(temp,'chrome');fs.mkdirSync(profile);
const script=`const modules={${[...modules].map(([key,code])=>`${JSON.stringify(key)}:(require,module,exports)=>{${code}}`).join(',')}};const cache={};function require(id){if(!cache[id]){const m=cache[id]={exports:{}};modules[id](require,m,m.exports)}return cache[id].exports}
const React=require(${JSON.stringify(react)}),{createRoot}=require(${JSON.stringify(client)}),{PosTicketRecord}=require(${JSON.stringify(pos)}),h=React.createElement;
if(${syncFixture})window.__openCalendar=()=>{
 const el=document.createElement('div');el.id='sync-calendar';document.body.appendChild(el);
 createRoot(el).render(h(require(${JSON.stringify(calendar)}).CalendarWorkspace,{requestedDate:'2026-11-27',onOpenTicket:()=>{},onNewTicket:()=>{}}));
};
if(${syncFixture})window.__openConnection=()=>{
 const el=document.createElement('div');document.body.appendChild(el);
 createRoot(el).render(h(require(${JSON.stringify(indicator)}).OfflineIndicator,{scope:'fixture-business:fixture-shop',employeeId:'anton'}));
};
window.__device=require(${JSON.stringify(device)});window.__deviceStore=require(${JSON.stringify(deviceStore)});window.__online=true;Object.defineProperty(navigator,'onLine',{get:()=>window.__online});
const pet={id:'gizmo',customerId:'maria',name:'Gizmo',breed:'Beagle',weightLbs:24,active:true,notes:'Be gentle',careFlags:{},pictureUrl:null};
const twoDogs=${process.argv.includes('--two-dog-photos')||process.argv.includes('--line-colors')};const family=twoDogs?[{...pet,name:'Guillermo124'},{...pet,id:'bentley',name:'Bentley124'}]:[pet];window.__profiles={};
const baseTicket={isNewCustomer:false,id:'fixture-ticket',orderNumber:575,status:'CHECKED_IN',locationId:'fixture-shop',location:{id:'fixture-shop',timezone:'America/Chicago'},customerId:'maria',customer:{id:'maria',firstName:'Maria',lastName:'Test',email:'maria@example.invalid',phones:[{id:'phone',number:'+15555550123',isPrimary:true}],pets:family},pets:family.map(pet=>({pet,petId:pet.id})),scheduledStart:'2026-11-27T15:00:00Z',checkedInAt:'2026-11-27T15:05:00Z',arrivalPriority:7,timingMode:'CONCURRENT',durationMin:30,notes:'',assignments:[],plannedAssignments:[],scheduleHistory:[],lines:[{id:'wash',packageId:null,petId:'gizmo',pet,serviceId:'wash',description:'Full Wash',role:'BATH',lineType:'SERVICE',quantity:1,durationMin:30,unitPriceCents:6100,totalCents:6100}]};
window.__requests=[];window.__unknown=[];window.__saved=[];window.__ticket=structuredClone(baseTicket);window.__holdTicketReads=false;window.__heldReads=[];window.__photos=[];window.__photoData={};window.__petPicture=null;
const checkout={subtotalCents:6100,tipCents:0,salesTaxCents:0,totalCents:6100,paidCents:0,dueCents:6100};
Object.assign(baseTicket.customer,{balanceCents:0,creditCents:0,loyaltyPoints:0});Object.assign(window.__ticket.customer,{balanceCents:0,creditCents:0,loyaltyPoints:0});
Object.assign(baseTicket,{tipCents:0,salesTaxCents:0,totalCents:6100,payments:[]});Object.assign(window.__ticket,{tipCents:0,salesTaxCents:0,totalCents:6100,payments:[]});
const response=data=>new Response(JSON.stringify(data),{status:200,headers:{'Content-Type':'application/json'}});
window.fetch=async(url,options={})=>{const parsed=new URL(url,'https://fixture.invalid'),pathname=parsed.pathname,method=options.method||'GET',body=options.body?JSON.parse(options.body):null;window.__requests.push({url:parsed.pathname+parsed.search,method,body});
 if(pathname==='/api/tickets/status'&&body?.action==='REPAIR_ARRIVAL'){if(window.__backfill)window.__ticket.arrivalPriority=5;return response({ticket:window.__ticket});}
  if(pathname==='/api/tickets/fixture-ticket'){if(window.__holdTicketReads)await new Promise(resolve=>window.__heldReads.push(resolve));return response({ticket:structuredClone(window.__ticket),account:{balanceCents:0,creditCents:0,loyaltyPoints:0},rewards:[],paymentMethods:[]});}
 if(pathname==='/api/tickets/checkout')return response(checkout);
 if(pathname==='/api/tickets/confirmation-request'){
  if(method==='POST'){window.__sentHistory=[{id:'two',channel:'SMS',sentAt:'2026-11-27T19:00:00Z'},{id:'one',channel:'EMAIL',sentAt:'2026-11-27T18:00:00Z'}];return response({message:'Fixture confirmation recorded.'});}
  if(window.__failNotice){return new Response(JSON.stringify({error:'Reconnect to check this appointment.'}),{status:400});}
  const canRequest=window.__ticket.status==='OPEN';return response({canRequest,sentHistory:window.__sentHistory||[],scheduledStart:window.__ticket.scheduledStart,reason:canRequest?'':'The dogs are already here for this visit.'});
 }
 if(pathname==='/api/pos-drafts')return response({draft:null});
 if(pathname==='/api/catalog')return response({services:[{id:'wash',name:'Full Wash',priceCents:6100,active:true}],products:[],packages:[{id:'fw',name:'Full Wash Package',active:true,priceCents:6100,services:[]}],plans:[],breeds:[]});
 if(pathname==='/api/employees')return response({employees:[{id:'anton',firstName:'Anton',lastName:'Johnson',role:'BACK',active:true}]});
 if(pathname==='/api/employee-schedules')return response({schedules:[]});
 if(pathname==='/api/schedule-overrides')return response({overrides:[]});
 if(pathname==='/api/operating-hours')return response({timezone:'America/Chicago'});
 if(pathname==='/api/workflow-settings')return response({settings:{timingMode:'CONCURRENT',posLayout:{automaticNewTicketTax:false}}});
 if(pathname==='/api/grooming-notes')return response({customer:{notes:'Permanent customer notes.'},pets:[pet],records:[],defaults:{}});
 if(pathname==='/api/whiteboard'&&method==='PATCH'){window.__ticket.arrivalPriority=body.value;return response({ticket:window.__ticket});}
 if(pathname==='/api/tickets'&&method==='PATCH')return new Response(JSON.stringify({error:'Fixture conflict on a different appointment.'}),{status:409});
 if(pathname==='/api/pos-operation'&&method==='POST'){if(body.kind!=='STATUS')throw Error('Unexpected POS operation '+body.kind);window.__ticket.status=body.details.status;if(body.details.status==='CHECKED_IN'){const encoded=new Headers(options.headers).get('x-groompro-offline'),metadata=encoded?JSON.parse(decodeURIComponent(encoded)):{};window.__ticket.checkedInAt||=metadata.createdAt&&!metadata.live?new Date(metadata.createdAt).toISOString():'2026-11-27T15:05:00Z';window.__ticket.arrivalPriority=5;}if(body.details.status==='READY')window.__ticket.pickupAt='2026-11-27T16:30:00Z';return response({ticket:structuredClone(window.__ticket)});}
 if(pathname==='/api/offline/snapshot')return new Response('{}',{status:503});
 if(pathname==='/api/tickets/pickup-message'){if(method==='POST')return response({message:'Fixture message recorded.',sent:true});return response({customerId:'maria',pets:'Gizmo',readyAt:window.__ticket.pickupAt||null,body:parsed.searchParams.get('purpose')==='CUSTOMER'?'':'Hi Maria! Gizmo is ready for pickup.',mode:'COMPOSE',phones:baseTicket.customer.phones});}
 if(pathname==='/api/message-templates')return response({templates:[],appointments:[]});
 if(pathname==='/api/pets/photos'){
  if(method==='GET'&&parsed.searchParams.has('id'))return new Response(Uint8Array.from(atob(window.__photoData[parsed.searchParams.get('id')]),c=>c.charCodeAt(0)),{headers:{'Content-Type':'image/png'}});
  if(method==='GET'){const id=parsed.searchParams.get('profilePetId')||parsed.searchParams.get('petId');return response({photos:window.__photos.filter(photo=>photo.petId===id),pet:{id,pictureUrl:window.__profiles[id]||null}});}
  if(method==='POST'){const {data,...photo}=body;photo.createdAt='2026-11-27T17:00:00Z';window.__photos.push(photo);window.__photoData[photo.id]=data;if(body.useAsProfile){window.__profiles[body.petId]='/api/pets/photos?id='+photo.id;if(!twoDogs){window.__petPicture=window.__profiles[body.petId];window.__ticket.customer.pets[0].pictureUrl=window.__petPicture;window.__ticket.pets[0].pet.pictureUrl=window.__petPicture;}}return response({photo:{...photo,pet:{id:body.petId,pictureUrl:window.__profiles[body.petId]}}});}
 }
 window.__unknown.push({url,method,body});return new Response(JSON.stringify({error:'Unexpected fixture request'}),{status:500});};
const app=createRoot(document.getElementById('app'));let fixtureKey=0;
if(${process.argv.includes('--line-colors')})baseTicket.lines=family.flatMap(pet=>[0,1,2].map(n=>({...baseTicket.lines[0],id:pet.id+'-'+n,petId:pet.id,pet,description:'Service '+n})));
window.__mount=(patch={})=>{window.__ticket={...structuredClone(baseTicket),...patch};window.__ticket.customer.pets[0].pictureUrl=window.__petPicture;window.__ticket.pets[0].pet.pictureUrl=window.__petPicture;++fixtureKey;window.__show=active=>app.render(h('div',{'data-fixture-key':fixtureKey,'data-active':String(active)},h(PosTicketRecord,{key:fixtureKey,active,ticketId:'fixture-ticket',onClose:()=>{},onSaved:id=>window.__saved.push(id)})));window.__show(true);return fixtureKey;};window.__mount();
window.__prepareDevice=async()=>{const scope={tenantId:'fixture-business',locationId:'fixture-shop',employeeId:'anton'},s=window.__deviceStore;window.__scope=scope;await s.deviceUpdate('active-employee',()=>({scope,validUntil:Date.now()+3600000}));await s.deviceUpdate(s.outboxKey(scope),()=>s.emptyOutbox());await s.deviceUpdate(s.snapshotKey(scope),()=>({scope,employee:{id:'anton',role:'ADMIN'},location:window.__ticket.location,customers:[window.__ticket.customer],tickets:[structuredClone(window.__ticket)],drafts:[],notes:[],lookups:{}}));};`;
const css=['app/globals.css','app/ui-refinements.css','app/ticket-workspace.css',...styles].map(file=>fs.readFileSync(path.resolve(root,file),'utf8')).join('\n');
fs.writeFileSync(fixture,`<!doctype html><html><head><meta charset="utf-8"><style>${css}\n:root{--gp-primary:#17324d;--gp-text:#172b3a}body{padding:24px;background:#edf2f5}.gp-pos-desktop{background:white;border:1px solid #94a9b9;border-radius:10px;overflow:hidden}.gp-floating-head{padding:12px;background:#e8edb2}.fixture-details{display:flex;flex-wrap:wrap;gap:14px;padding:14px}.fixture-dialog{position:fixed;left:25%;top:15%;width:600px;max-height:70vh;overflow:auto;padding:16px;border:1px solid #9cb3c5;border-radius:10px;background:white;box-shadow:0 10px 30px #0003;z-index:3000}.fixture-dialog>header{display:flex;justify-content:space-between;font-size:22px;font-weight:bold;background:#e7eef3;padding:16px;margin:-16px -16px 16px}.fixture-dialog label{display:block;margin:10px 0}.fixture-dialog textarea{box-sizing:border-box}.fixture-dialog button{margin:6px}.fixture-dialog input{max-width:95%}</style></head><body><div id="app"></div><script>${script.replace(/<\/script/gi,'<\\/script')}</script></body></html>`);
if(process.argv.includes('--export-shop-fixture')){console.log(fixture);process.exit(0);}
const chrome=spawn(process.env.GROOMPRO_TEST_CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless','--disable-gpu','--no-first-run','--disable-popup-blocking','--disable-background-networking','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore',windowsHide:true});
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));let socket;const fixtureServer=createServer((req,res)=>{res.setHeader('Content-Type','text/html');res.end(fs.readFileSync(fixture));});
async function main(){
 const sameTicketConflict=process.argv.includes('--same-ticket-conflict');
 const earlyConflict=sameTicketConflict||process.argv.includes('--prior-conflict');
 await new Promise(resolve=>fixtureServer.listen(0,'127.0.0.1',resolve));
 let port;for(let i=0;i<100;i++){try{port=fs.readFileSync(path.join(profile,'DevToolsActivePort'),'utf8').split('\n')[0];break}catch{await pause(100)}}if(!port)throw Error('Browser did not start');
 const target=await(await fetch('http://127.0.0.1:'+port+'/json/new?about:blank',{method:'PUT'})).json();socket=new WebSocket(target.webSocketDebuggerUrl);await new Promise(resolve=>socket.addEventListener('open',resolve,{once:true}));
 let id=0;const pending=new Map(),errors=[];const send=(method,params={})=>new Promise((resolve,reject)=>{const requestId=++id;pending.set(requestId,{resolve,reject});socket.send(JSON.stringify({id:requestId,method,params}))});
 socket.addEventListener('message',event=>{const r=JSON.parse(event.data);if(r.method==='Runtime.exceptionThrown')errors.push(r.params.exceptionDetails);const cb=pending.get(r.id);if(cb){pending.delete(r.id);r.error?cb.reject(Error(r.error.message)):cb.resolve(r.result)}});
 const evaluate=async expression=>{const result=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(result.exceptionDetails)throw Error(JSON.stringify(result.exceptionDetails));return result.result.value};
 const wait=async expression=>{for(let i=0;i<100;i++){if(await evaluate(expression))return;await pause(50)}throw Error('Timed out: '+expression+'; browser errors: '+JSON.stringify(errors)+'; state: '+JSON.stringify(await evaluate(`({dialogs:[...document.querySelectorAll('[role="dialog"]')].map(x=>x.getAttribute('aria-label')),unknown:window.__unknown,requests:window.__requests.slice(-4),focus:document.activeElement?.outerHTML?.slice(0,250)})`)))};
 const click=async(selector,button='left')=>{const r=await evaluate(`(()=>{const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);await send('Input.dispatchMouseEvent',{type:'mousePressed',...r,button,clickCount:1});await send('Input.dispatchMouseEvent',{type:'mouseReleased',...r,button,clickCount:1});};
 const output=path.join(root,'test-results','pos-arrival-message-photo');fs.mkdirSync(output,{recursive:true});const screenshot=async name=>fs.writeFileSync(path.join(output,name+'.png'),Buffer.from((await send('Page.captureScreenshot',{format:'png'})).data,'base64'));
 const remount=async (patch,expectedPriority=patch.arrivalPriority)=>{const key=await evaluate(`window.__mount(${JSON.stringify(patch)})`);await wait(`document.querySelector('[data-fixture-key]')?.dataset.fixtureKey===${JSON.stringify(String(key))} && (${patch.status==='READY'} ? !document.querySelector('[aria-label="Arrival priority"]') : document.querySelector('[aria-label="Arrival priority"]')?.value===${JSON.stringify(String(expectedPriority??''))}) && document.querySelector('[data-customer-id]')?.dataset.customerId==='maria'`)};
 await send('Runtime.enable');await send('Page.enable');await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});await send('Page.navigate',{url:'http://127.0.0.1:'+fixtureServer.address().port});await wait(`document.querySelector('[aria-label="Arrival priority"]')?.value==='7'`);
 const readCounts=()=>evaluate("window.__requests.filter(r=>['/api/tickets/fixture-ticket','/api/tickets/checkout','/api/catalog','/api/workflow-settings','/api/employee-schedules'].includes(r.url.split('?')[0])).map(r=>r.url)");
 const beforeSwitch=await readCounts();
 for(const active of [false,true]){
  await evaluate('window.__show('+active+')');
  await wait("!!document.querySelector('[data-active="+active+"]')");
  await evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))');
 }
 assert.deepEqual(await readCounts(),beforeSwitch,'POS keeps the open record and reference data on a module switch');
 if(process.argv.includes('--phone-header')){
  await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});
  await wait("!!document.querySelector('.gp-pos-phone .gp-pos-visit-stamps .gp-pos-arrival')");
  assert.equal(await evaluate("document.querySelector('.gp-pos-arrival').innerText.trim()"),'');
  assert.equal(await evaluate(`document.querySelector('[aria-label="Arrival priority"]').value`),'7');
  assert.equal(await evaluate("document.querySelector('.gp-ticket-titlebar').innerText.includes('#575')"),false);
  await remount({arrivalPriority:7,firstMessageSentAt:'2026-11-27T15:01:00Z',pickupTextedAt:'2026-11-27T16:15:00Z'});
  for(const width of [320,390]){
   await send('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:false});
   const layout=await evaluate(`(()=>{
    const rect=sel=>document.querySelector(sel).getBoundingClientRect();
    const arrival=rect('.gp-pos-arrival'),checked=rect('[aria-label="Checked in"]'),completed=rect('[aria-label="Completed"]');
    const sameRow=Math.min(arrival.bottom,checked.bottom,completed.bottom)>Math.max(arrival.top,checked.top,completed.top);
    return {inOrder:checked.left<arrival.left&&arrival.left<completed.left,sameRow,stamp:document.querySelector('[aria-label="Texted"] time')?.dateTime};
   })()`);
   assert.deepEqual(layout,{inOrder:true,sameRow:true,stamp:'2026-11-27T15:01:00Z'},'Phone layout at '+width);
  }
  await screenshot('phone-header-first-message');
  await click('[aria-label="Other ticket actions"]');
  await wait("document.querySelector('.gp-phone-actions-open .gp-pos-footer-general')?.innerText.includes('#575')");
  await click('[aria-label="Other ticket actions"]');
  await click('[aria-label="Ticket actions"]');await wait("document.querySelector('.gp-menu-ticket-number')?.innerText.includes('#575')");
  const rows=await evaluate("Array.from(document.querySelectorAll('.gp-pos-stamp-action'),b=>{const r=b.getBoundingClientRect();return {top:r.top,bottom:r.bottom}})");
  assert.equal(rows.length,4);assert.ok(Math.max(...rows.map(r=>r.top))<Math.min(...rows.map(r=>r.bottom)));
  console.log('PASS: phone arrival number, ticket actions menu and single-row visit controls.');return;
 }
 if(process.argv.includes('--line-colors')){
  await wait(`document.querySelectorAll('tbody[data-dog-items] tr[data-line-band]').length===6`);
  const bands=await evaluate(`Array.from(document.querySelectorAll('tbody[data-dog-items]'),group=>Array.from(group.querySelectorAll('[data-line-band]'),row=>[row.dataset.lineBand,getComputedStyle(row.cells[0]).backgroundColor]))`);
  assert.deepEqual(bands.map(group=>group.map(([band])=>band)),[['0','1','0'],['0','1','0']]);
  assert.deepEqual(bands[0],bands[1]);assert.notEqual(bands[0][0][1],bands[0][1][1]);
  console.log('PASS: pastel service lines alternate and restart for each dog.');return;
 }
 if(process.argv.includes('--pet-actions')){
  await evaluate(`[...document.querySelectorAll('button')].find(b=>b.textContent==='Offer Today').click()`);
  await wait(`document.activeElement?.getAttribute('aria-label')==='Search Offer Today'`);
  await send('Input.insertText',{text:'nail'});
  assert.equal(await evaluate(`document.activeElement.value`),'nail');
  console.log('PASS: Offer Today opens with its search ready to type.');return;
 }
 if(process.argv.includes('--confirmation')){
  const area='.gp-ticket-confirmation-request';
  await wait(`document.querySelector('.gp-pos-compact-header .gp-ticket-confirmation-request')?.previousElementSibling?.querySelector('[data-pos-control=date]')!=null`);
  await wait(`document.querySelector('${area}')?.textContent.includes('already here')`);
  await evaluate('window.__failNotice=true');
  await remount({status:'OPEN',checkedInAt:null,arrivalPriority:null});
  await wait(`document.querySelector('${area}')?.textContent.includes('Try Again')`);
  await evaluate(`window.__failNotice=false;[...document.querySelectorAll('${area} button')].find(b=>b.textContent==='Try Again').click()`);
  await wait(`document.querySelector('${area} button')?.disabled===false`);
  await click(area+' button');
  await wait(`document.querySelector('${area}')?.textContent.includes('Fixture confirmation recorded.')`);
  assert.equal(await evaluate(`window.__requests.filter(r=>r.url==='/api/tickets/confirmation-request'&&r.method==='POST').length`),1);
  await wait(`document.querySelector('.gp-ticket-confirmation-request time')?.textContent.includes('1:00 PM')`);
  await remount({status:'OPEN',checkedInAt:null,arrivalPriority:null});
  await wait(`document.querySelectorAll('.gp-ticket-confirmation-request time').length===2`);
  console.log('PASS: confirmation submission and shop-local sent history after reopening.');return;
 }
 if(process.argv.includes('--backfill')){
  await evaluate("window.addEventListener('groompro:arrival-repaired',e=>window.__calendarRepair=e.detail,{once:true});window.__backfill=true;window.__mount({status:'READY',arrivalPriority:null})");
  await wait(`document.querySelector('[aria-label="Arrival priority"]')?.value==='5'`);
  assert.equal(await evaluate('window.__ticket.status'),'READY');
  assert.equal(await evaluate('window.__calendarRepair.arrivalPriority'),5);
  console.log('PASS: reopening a ready ticket fills its missing order automatically.');return;
 }
 if(process.argv.includes('--two-dog-photos')){
  for(const name of ['Guillermo124','Bentley124']){
   await click('[aria-label="Edit Photos for '+name+'"]');
   await wait('!!document.querySelector(\'[aria-label="Pet Photos"] input[type="file"]\')');
   await evaluate(`(()=>{const canvas=document.createElement('canvas');canvas.width=16;canvas.height=16;const ctx=canvas.getContext('2d');ctx.fillStyle=${JSON.stringify(name==='Bentley124'?'blue':'red')};ctx.fillRect(0,0,16,16);const data=Uint8Array.from(atob(canvas.toDataURL().split(',')[1]),c=>c.charCodeAt(0));const dt=new DataTransfer();dt.items.add(new File([data],'dog.png',{type:'image/png'}));const input=document.querySelector('input[type=file]');input.files=dt.files;input.dispatchEvent(new Event('change',{bubbles:true}));})()`);
   await evaluate(`[...document.querySelectorAll('button')].find(b=>b.textContent==='Save Photo').click()`);
   await wait(`document.querySelector('[aria-label="Edit Photos for ${name}"] img')?.naturalWidth>0`);
   await click('[aria-label="Close '+name+' — Photos"]');
  }
  await remount({arrivalPriority:7});
  for(const name of ['Guillermo124','Bentley124'])await wait(`document.querySelector('[aria-label="Edit Photos for ${name}"] img')?.naturalWidth>0`);
  assert.equal(await evaluate('new Set(Object.values(window.__profiles)).size'),2);
  console.log('PASS: both saved profile photos display after reopening a two-dog ticket with stale pet snapshots.');return;
 }
 await click('[aria-label="Arrival priority"]');await click('.gp-floating-title');await pause(120);assert.equal(await evaluate(`window.__requests.filter(r=>r.body?.action==='PRIORITY').length`),0,'Untouched arrival blur must not overwrite the saved order');
 await click('[aria-label="Arrival priority"]');await send('Input.dispatchKeyEvent',{type:'keyDown',key:'a',code:'KeyA',modifiers:2,windowsVirtualKeyCode:65});await send('Input.insertText',{text:'9'});await click('.gp-floating-title');await wait(`window.__requests.some(r=>r.body?.action==='PRIORITY'&&r.body.value===9)`);assert.equal(await evaluate(`window.__requests.filter(r=>r.body?.action==='PRIORITY').length`),1,'An actual correction saves once');
 await evaluate('window.__backfill=true');
 await remount({arrivalPriority:null},5);
 await wait(`document.querySelector('[aria-label="Arrival priority"]')?.value==='5'`);
 assert.equal(await evaluate(`window.__requests.filter(r=>r.body?.action==='REPAIR_ARRIVAL').length`),1,'Opening an older checked-in ticket repairs its order once');
 assert.equal(await evaluate(`document.querySelector('[aria-label="Checked in"]').disabled`),false,'Staff can still undo check-in');
 assert.equal(await evaluate(`window.__requests.filter(r=>r.body?.action==='PRIORITY').length`),1,'Repair must not blur-save an empty arrival value');
 await screenshot('arrival-repaired');
 await click('[aria-label="Texted"]');await wait(`!!document.querySelector('[role="dialog"] textarea:not(:disabled)')`);
 assert.match(await evaluate(`document.querySelector('[role="dialog"]').getAttribute('aria-label')`),/Customer Text Message/,'Before READY, text opens ordinary customer compose');
 assert.match(await evaluate(`window.__requests.filter(r=>r.url.startsWith('/api/tickets/pickup-message')).at(-1).url`),/purpose=CUSTOMER/);assert.equal(await evaluate(`document.querySelector('[aria-label="Customer Message"]').value`),'');await click('[aria-label="Customer Message"]');await send('Input.insertText',{text:'Hi Maria! Gizmo is enjoying his bath. We will let you know when he is ready.'});await screenshot('customer-text');
 await evaluate(`[...document.querySelectorAll('[role="dialog"] button')].find(b=>b.textContent==='Send Text').click()`);await wait(`window.__requests.some(r=>r.method==='POST'&&r.body?.purpose==='CUSTOMER')`);const customerSend=await evaluate(`window.__requests.find(r=>r.method==='POST'&&r.body?.purpose==='CUSTOMER').body`);assert.equal(customerSend.action,'SEND');assert.ok(customerSend.requestKey);assert.equal(customerSend.readyAt,null);assert.equal(await evaluate('window.__ticket.status'),'CHECKED_IN','Ordinary text does not complete the appointment');await click('[aria-label="Close Customer Text Message"]');await wait(`!document.querySelector('[role="dialog"]')`);
 await remount({status:'READY',arrivalPriority:5,pickupAt:'2026-11-27T16:30:00Z'});await click('[aria-label="Texted"]');await wait(`!!document.querySelector('[role="dialog"] textarea:not(:disabled)')`);assert.equal(await evaluate(`document.querySelector('[role="dialog"]').getAttribute('aria-label')`),'Pickup Text Message');assert.match(await evaluate(`window.__requests.filter(r=>r.url.startsWith('/api/tickets/pickup-message')).at(-1).url`),/purpose=PICKUP/);await click('[aria-label="Close Pickup Text Message"]');await wait(`!document.querySelector('[role="dialog"]')`);
 await remount({arrivalPriority:5});await click('.gp-pos-pet-chip > button','right');await wait(`!!document.querySelector('[role="dialog"][aria-label="Gizmo — Photos"]')`);assert.equal(await evaluate(`!!document.querySelector('[role="dialog"][aria-label="Choose a Package for Gizmo"]')`),false,'Right-click photo editing does not run package selection');assert.equal(await evaluate(`document.querySelector('[aria-label="Pet Photos"] input[type="checkbox"]').checked`),true,'Photo editor starts with profile picture selected');
 await evaluate(`(()=>{const canvas=document.createElement('canvas');canvas.width=80;canvas.height=80;const c=canvas.getContext('2d');c.fillStyle='#e8bd7d';c.fillRect(0,0,80,80);c.fillStyle='#825524';c.beginPath();c.ellipse(17,31,10,22,0,0,Math.PI*2);c.ellipse(63,31,10,22,0,0,Math.PI*2);c.fill();c.fillStyle='#f3dba9';c.beginPath();c.ellipse(40,40,23,27,0,0,Math.PI*2);c.fill();c.fillStyle='#172b3a';c.beginPath();c.arc(31,32,3,0,Math.PI*2);c.arc(49,32,3,0,Math.PI*2);c.arc(40,47,5,0,Math.PI*2);c.fill();const bytes=Uint8Array.from(atob(canvas.toDataURL('image/png').split(',')[1]),c=>c.charCodeAt(0));const file=new File([bytes],'gizmo-fixture.png',{type:'image/png'}),transfer=new DataTransfer();transfer.items.add(file);const input=document.querySelector('[aria-label="Pet Photos"] input[type="file"]');input.files=transfer.files;input.dispatchEvent(new Event('change',{bubbles:true}));})()`);
 await evaluate(`[...document.querySelectorAll('[aria-label="Pet Photos"] button')].find(b=>b.textContent==='Save Photo').click()`);await wait(`document.querySelector('[aria-label="Edit Photos for Gizmo"] img')?.naturalWidth>0`);assert.equal(await evaluate(`window.__requests.filter(r=>r.method==='POST'&&r.url==='/api/pets/photos').length`),1);const photoUpload=await evaluate(`(()=>{const r=window.__requests.find(r=>r.method==='POST'&&r.url==='/api/pets/photos').body;return {petId:r.petId,useAsProfile:r.useAsProfile,stage:r.stage,name:r.name}})()`);assert.deepEqual(photoUpload,{petId:'gizmo',useAsProfile:true,stage:'OTHER',name:'gizmo-fixture.png'});await screenshot('photo-saved');await click('[aria-label="Close Gizmo — Photos"]');
 await click('.gp-pos-pet-chip > button');await wait(`!!document.querySelector('[role="dialog"][aria-label="Choose a Package for Gizmo"]')`);assert.equal(await evaluate(`!!document.querySelector('[role="dialog"][aria-label="Gizmo — Photos"]')`),false,'Left-click retains the package chooser');await click('[aria-label="Close Choose a Package for Gizmo"]');
 await remount({arrivalPriority:5});await wait(`document.querySelector('[aria-label="Edit Photos for Gizmo"] img')?.naturalWidth>0`);await click('[aria-label="Edit Photos for Gizmo"]');await wait(`!!document.querySelector('[aria-label="Pet Photos"] figure img')`);assert.equal(await evaluate(`document.querySelector('[aria-label="Pet Photos"] figure button').textContent`),'Current Pet Picture','Saved profile photo survives reopening the appointment');await screenshot('photo-reopened');
 await click('[aria-label="Close Gizmo — Photos"]');await remount({arrivalPriority:null,status:'CONFIRMED',checkedInAt:null});await evaluate('window.__prepareDevice()');await evaluate('window.__online=false');await click('[aria-label="Checked in"]');await wait(`document.querySelector('[aria-label="Arrival priority"]')?.value==='1'`);
 assert.equal(await evaluate(`document.querySelector('[aria-label="Arrival priority"]').value`),'1','A pending arrival displays its local number');
 const offlineCheckIn=await evaluate(`window.__deviceStore.deviceRead(window.__deviceStore.outboxKey(window.__scope)).then(q=>new Date(q.pending.find(c=>c.url==='/api/pos-operation').createdAt).toISOString())`);
 const offlineTotals=await evaluate(`window.__device.deviceFetch('/api/tickets/checkout?ticketId=fixture-ticket').then(r=>r.json())`);assert.equal(offlineTotals.tipCents,0);assert.equal(offlineTotals.salesTaxCents,0);assert.ok(Number.isFinite(offlineTotals.totalCents-offlineTotals.tipCents-offlineTotals.salesTaxCents),'Pending ticket totals include tax/tip fields used by POS');
 await evaluate('window.__online=true;window.__device.syncOffline()');await wait(`document.querySelector('[aria-label="Arrival priority"]')?.value==='5'`);
 assert.equal(await evaluate(`!!document.querySelector('.gp-pos-arrival [role="status"]')`),false,'Cloud confirmation replaces the pending arrival without reopening POS');assert.equal(await evaluate(`window.__ticket.checkedInAt` ),offlineCheckIn,'Sync preserves the offline check-in time');assert.equal(await evaluate(`window.__ticket.scheduledStart`),'2026-11-27T15:00:00Z','Repair preserves the drop-off time');await screenshot('offline-arrival-synced');
 await evaluate(`window.__peer=window.open(location.href,'groompro-fixture-second-window');true`);await wait(`window.__peer?.document.querySelector('[aria-label="Arrival priority"]')?.value==='7'`);
 await remount({arrivalPriority:7});
 const beforeBilling=await evaluate(`window.__requests.filter(r=>r.url.includes('/api/tickets/checkout')).length`);
 await evaluate(`window.__ticket.lines.push({...window.__ticket.lines[0],id:'expression',description:'Anal Expression G · Not needed',role:'ADD_ON',unitPriceCents:0,totalCents:0});window.dispatchEvent(new CustomEvent('groompro:ticket-changed',{detail:{ticketId:'fixture-ticket',whiteboard:true,billingChanged:true}}))`);
 await wait(`document.body.innerText.includes('Anal Expression G')`);
 assert.ok(await evaluate(`window.__requests.filter(r=>r.url.includes('/api/tickets/checkout')).length`)>beforeBilling,'Whiteboard charge changes refresh checkout');
 assert.equal(await evaluate(`document.querySelector('[aria-label="Arrival priority"]').value`),'7','Billing refresh keeps arrival order');
 await remount({arrivalPriority:null,status:'CONFIRMED',checkedInAt:null});await evaluate(`window.__prepareDevice().then(()=>{window.__peer.__mount({arrivalPriority:null});window.__peer.__online=true})`);await wait(`window.__peer.document.querySelector('[aria-label="Arrival priority"]')?.value===''`);
 await evaluate('window.__online=false');await click('[aria-label="Checked in"]');await wait(`document.querySelector('[aria-label="Arrival priority"]')?.value==='1'`);
 const capturedCheckIn=await evaluate(`window.__device.offlineStatus().then(s=>new Date(s.pending[0].createdAt).toISOString())`);await screenshot('offline-arrival-pending');
 await evaluate(`window.__deviceStore.deviceUpdate(window.__deviceStore.outboxKey(window.__scope),q=>({...q,pending:[...(${earlyConflict}?[]:q.pending),{...window.__scope,id:crypto.randomUUID(),url:'/api/tickets',method:'PATCH',body:JSON.stringify({ticketId:${JSON.stringify(sameTicketConflict?'fixture-ticket':'another-ticket')},notes:'Unrelated edit'}),createdAt:Date.now()},...(${earlyConflict}?q.pending:[])]})).then(()=>{window.__peer.__ticket.arrivalPriority=5;window.__online=true;return window.__device.syncOffline()})`);
 if(sameTicketConflict){
  const queued=await evaluate('window.__device.offlineStatus().then(s=>s.pending)');
  assert.equal(queued.length,2);assert.ok(queued[0].issue);
  assert.equal(await evaluate(`document.querySelector('[aria-label="Arrival priority"]').value`),'1');
  await evaluate(`window.addEventListener('groompro:review-offline',()=>window.__reviewOpened=true,{once:true});document.querySelector('[aria-label="Review Pending Check-In"]').click()`);
  assert.equal(await evaluate('window.__reviewOpened'),true);
  await evaluate('window.__peer.close()');
  console.log('PASS: a same-ticket conflict stays available for review from the arrival field.');return;
 }
 await wait(`document.querySelector('[aria-label="Arrival priority"]')?.value==='5'`);await wait(`window.__peer.document.querySelector('[aria-label="Arrival priority"]')?.value==='5'`);
 assert.equal(await evaluate('window.__ticket.checkedInAt'),capturedCheckIn,'A delayed first check-in carries its original device timestamp');
 assert.equal(await evaluate(`window.__device.offlineStatus().then(s=>s.pending[0].issue)`),'Fixture conflict on a different appointment.','A later conflict stays unresolved while this ticket receives its confirmed order');
 await click('[aria-label="Arrival priority"]');await send('Input.dispatchKeyEvent',{type:'keyDown',key:'a',code:'KeyA',modifiers:2,windowsVirtualKeyCode:65});await send('Input.insertText',{text:'12'});
 await evaluate(`window.dispatchEvent(new CustomEvent('groompro:ticket-changed',{detail:{...window.__scope,ticketId:'fixture-ticket',offlineSync:true}}))`);await pause(150);assert.equal(await evaluate(`document.querySelector('[aria-label="Arrival priority"]').value`),'12','A background confirmation preserves an unsaved manual order');
 const readsBeforeWrongShop=await evaluate(`window.__requests.filter(r=>r.url==='/api/tickets/fixture-ticket').length`);await evaluate(`window.dispatchEvent(new CustomEvent('groompro:ticket-changed',{detail:{...window.__scope,locationId:'different-shop',ticketId:'fixture-ticket',offlineSync:true}}))`);await pause(100);assert.equal(await evaluate(`window.__requests.filter(r=>r.url==='/api/tickets/fixture-ticket').length`),readsBeforeWrongShop,'A different shop cannot trigger this ticket refresh');
 await evaluate('window.__peer.close()');
 assert.deepEqual(await evaluate('window.__unknown'),[],'Fixture must handle every request explicitly');assert.equal(errors.length,0,JSON.stringify(errors));
 console.log('PASS: arrival repair, actual device queue→POS sync across two windows despite a later unresolved conflict, pending/totals display, manual order protection, shop isolation, customer/pickup text and photo save/reopen.');
}
main().catch(error=>{console.error(error);process.exitCode=1}).finally(()=>{socket?.close();chrome.kill();fixtureServer.close()});

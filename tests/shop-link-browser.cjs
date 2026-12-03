// Two separate Chrome processes, each with its own profile and IndexedDB.
const fs=require('node:fs'), os=require('node:os'), path=require('node:path'), http=require('node:http');
const {spawn,execFileSync}=require('node:child_process');
const ts=require('typescript'), {NextRequest}=require('next/server');
const fixture=execFileSync(process.execPath,[path.join(__dirname,'pos-arrival-message-photo-browser.cjs'),'--export-shop-fixture'],{encoding:'utf8'}).trim();
const html=fs.readFileSync(fixture,'utf8');
let hostDevice=null;
const deps={
 'next/server':require('next/server'),
 '@/src/lib/request-location':{requestLocation:async()=>'fixture-shop'},
 '@/src/lib/employee-session':{getActiveEmployeeSession:async(t,sid)=>({deviceId:sid,user:{role:'ADMIN'}})},
 '@/src/lib/request-policy':{withRequestPolicy:fn=>fn},
 '@/src/lib/db':{db:{user:{findFirst:async()=>({locationId:'fixture-shop'})},tenantSetting:{findUnique:async()=>({value:hostDevice}),upsert:async({update})=>{hostDevice=update.value;}}}}
};
const route={};
new Function('require','exports',ts.transpileModule(fs.readFileSync(path.join(__dirname,'../app/api/offline/shop-link/route.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(key=>deps[key],route);
async function client(){
 const native=window.fetch.bind(window);
 const wire=window.fixtureTransport;
 const role=location.pathname.slice(1);
 if(!navigator.maxTouchPoints)throw Error('Touch device emulation is required');
 const sleep=ms=>new Promise(r=>setTimeout(r,ms));
 async function wait(check,label){
   for(let n=0;n<400;n++){if(await check())return;await sleep(100);}
   throw Error(role+' timed out: '+label+' connection '+(document.querySelector('.gp-offline-review')?.innerText||document.querySelector('fieldset')?.innerText||'')+' screen '+document.body.innerText.slice(0,250));
 }
 const priority=()=>document.querySelector('[aria-label="Arrival priority"]')?.value;
 const stage=async name=>(await wire('/test/'+name)).text();
 await wait(()=>priority()==='7','open POS');
 await window.__prepareDevice();
 // The cloud response cannot resolve until after the cached ticket is visible.
 window.__holdTicketReads=true;window.__mount({arrivalPriority:9});
 await wait(()=>priority()==='7'&&window.__heldReads.length,'prepared ticket before cloud reply');
 window.__holdTicketReads=false;window.__heldReads.splice(0).forEach(f=>f());
 await wait(()=>priority()==='9','cloud revalidation');
 window.fetch=async(url,init)=>{
   if(String(url).includes('/shop-link')){
     if(!window.__online)throw Error('Cloud disconnected');
     return wire(url,init);
   }
   if(new URL(url,location.origin).pathname==='/api/whiteboard'&&init?.method==='PATCH'&&window.__online){
     await stage('order/'+JSON.parse(init.body).value);
   }
   if(String(url)==='/api/tickets/fixture-ticket'&&window.__online){
     const n=Number(await stage('order'));if(n)window.__ticket.arrivalPriority=n;
   }
   return native(url,init);
 };
 // Calendar paints the local appointment while its API response is held.
 const orig=window.fetch;let releaseCalendar;const held=new Promise(r=>releaseCalendar=r);
 await window.__deviceStore.deviceUpdate(window.__deviceStore.snapshotKey(window.__scope),s=>({...s,
   fetchedAt:Date.now(),start:'2026-11-26T00:00:00Z',through:'2026-11-29T00:00:00Z',lookups:{...s.lookups,'/api/calendar':{employees:[],blocks:[],assets:[]}}}));
 window.fetch=async(url,init)=>{
   const path=new URL(url,location.origin).pathname;
   if(path==='/api/calendar'){
     await held;
     const n=Number(await stage('order'));
     const ticket=structuredClone(window.__ticket);
     ticket.pets[0].pet.name=n===12?'Cloud Gizmo':'Gizmo';
     return Response.json({employees:[],assets:[],blocks:[],tickets:[ticket]});
   }
   if(path==='/api/pets/colors')return Response.json({colors:{}});
   return orig(url,init);
 };
 if(role==='peer'){
   const edit={...window.__scope,id:'local-review',createdAt:Date.now(),method:'PATCH',url:'/api/tickets/presentation',
     body:JSON.stringify({ticketId:'fixture-ticket',serviceType:'FW'}),issue:'Review needed'};
   await window.__deviceStore.deviceUpdate(window.__deviceStore.outboxKey(window.__scope),q=>({...q,pending:[edit]}));
 }
 window.__openCalendar();
 const calendarText=()=>document.querySelector('.gp-day-appointment')?.textContent||'';
 await wait(()=>calendarText().includes('Gizmo'),'local Calendar before cloud reply');
 releaseCalendar();
 if(role==='host'){
   const saved=await window.__device.deviceFetch('/api/whiteboard',{method:'PATCH',body:JSON.stringify({action:'PRIORITY',ticketId:'fixture-ticket',value:12})});
   if(!saved.ok)throw Error('Online ticket update failed');
 }
 await wait(()=>calendarText().includes('Cloud Gizmo'),'automatic Calendar refresh');
 await wait(()=>priority()==='12','automatic POS update');
 if(role==='peer'){
   const upstream=window.fetch;
   window.fetch=async(input,init)=>new URL(input,location.origin).pathname==='/api/whiteboard' && !init?.method
     ? Response.json({employees:[],tickets:[{...window.__ticket,status:'CHECKED_IN',checkedInAt:'2026-11-27T15:00:00Z',arrivalPriority:12}]})
     : upstream(input,init);
   const board=await (await window.__device.deviceFetch('/api/whiteboard?date=2026-11-27')).json();
   if(board.tickets[0].arrivalPriority!==12 || !board.tickets[0].checkedInAt || board.tickets[0].status!=='CHECKED_IN')throw Error('Local edit masked remote Whiteboard check-in');
   window.fetch=upstream;
 }
 window.__openConnection();
 await wait(()=>!!document.querySelector('.gp-offline-indicator button'),'device connection control');
 document.querySelector('.gp-offline-indicator button').click();
 await wait(()=>!!document.querySelector('fieldset input[type=checkbox]')&&document.body.innerText.includes('Enable Shop Device Sharing'),'device role controls');
 const field=[...document.querySelectorAll('fieldset')].find(f=>f.querySelector('legend')?.textContent==='Shop Device Connection');
 field.querySelector('input').click();
 if(role==='host'){
   await wait(()=>!field.querySelector('button')?.disabled,'host selection enabled');
   field.querySelector('button').click();
 }
 const expected=role==='host'?'Shop Host · 1 Connected':'Connected to Shop Host';
 await wait(()=>field.innerText.includes(expected),'establish direct shop connection: '+expected);
 await window.__deviceStore.deviceUpdate(window.__deviceStore.outboxKey(window.__scope),()=>({pending:[],confirmed:[]}));
 await window.__deviceStore.deviceUpdate(window.__deviceStore.snapshotKey(window.__scope),saved=>{
   saved.tickets[0].status='ACCEPTED';saved.tickets[0].checkedInAt=null;return saved;
 });
 window.__online=false;
 await stage('ready/'+role);
 await wait(async()=>(await stage('ready'))==='2','both offline');
 // Drop real cloud HTTP connections while the existing encrypted peer channel remains open.
 let cloudResponded = false;
 try { await wire('/api/offline/shop-link', {method:'POST', body:'{}'}); cloudResponded = true; } catch {}
 if(cloudResponded) throw Error('Cloud HTTP connection unexpectedly survived the outage');
 if(role==='host'){
   const check=await window.__device.deviceFetch('/api/pos-operation',{method:'POST',body:JSON.stringify({kind:'STATUS',ticketId:'fixture-ticket',details:{status:'CHECKED_IN'}})});
   if(check.status!==202)throw Error('Front desk check-in failed');
   const r=await window.__device.deviceFetch('/api/whiteboard',{method:'PATCH',body:JSON.stringify({action:'PRIORITY',ticketId:'fixture-ticket',value:19})});
   if(r.status!==202)throw Error('Offline edit failed: '+await r.text());
 }else{
   await wait(()=>priority()==='19','connected device renders host change during outage');
   const visit=(await window.__device.preparedTicket('fixture-business:fixture-shop:anton','fixture-ticket')).ticket;
   if(visit.status!=='CHECKED_IN'||!visit.checkedInAt)throw Error('Bather did not receive check-in during outage');
   if((await window.__device.offlineStatus()).pending.length)throw Error('Peer took ownership of a different employee’s write');
   await stage('seen');
 }
 await wait(async()=>(await stage('observed'))==='yes','peer confirmed');
 // Now send an edit from a connected device back through the host.
 if(role==='peer'){
   const r=await window.__device.deviceFetch('/api/pos-operation',{method:'POST',body:JSON.stringify({kind:'STATUS',ticketId:'fixture-ticket',details:{status:'READY'}})});
   if(r.status!==202)throw Error('Peer status change was not queued');
 }else{
   await wait(async()=>(await window.__device.preparedTicket('fixture-business:fixture-shop:anton','fixture-ticket'))?.ticket.status==='READY','host receives connected device status');
   await stage('reverse');
 }
 await wait(async()=>(await stage('reversed'))==='yes','reverse delivery');
 window.__online=true;window.dispatchEvent(new Event('online'));
 await wait(async()=>(await window.__device.offlineStatus()).pending.length===0,'original device uploads its queue');
 await wire('/result',{method:'POST',body:'pass '+role});
}
const ready=new Set(),children=[],passes=new Set();let order=0,seen=false,reverse=false,finish,fail;
const done=new Promise((res,rej)=>{finish=res;fail=rej;});
const server=http.createServer(async(req,res)=>{
 try{
 const parts=[];for await(const c of req)parts.push(c);const body=Buffer.concat(parts).toString();
 const url=new URL(req.url,'http://localhost');
 if(['/host','/peer'].includes(url.pathname)){
   res.setHeader('Set-Cookie','groompro_session='+url.pathname.slice(1)+'; Path=/');res.setHeader('Content-Type','text/html');
   res.end(html.replace('<head>','<head><script>window.fixtureTransport=fetch.bind(window)</script>').replace(/<\/body><\/html>$/,()=>'<script>('+client.toString()+')().catch(e=>fixtureTransport("/result",{method:"POST",body:String(e.stack)}))</script></body></html>'));return;
 }
 if(url.pathname==='/api/offline/shop-link'){
   if(ready.size===2 && !reverse){req.socket.destroy();return;}
   const r=await route.POST(new NextRequest(url,{method:'POST',headers:{cookie:req.headers.cookie||'','x-tenant-id':'fixture-business'},body}));res.writeHead(r.status);res.end(await r.text());return;
 }
 if(url.pathname==='/result'){
   if(!body.startsWith('pass '))fail(Error(body));else passes.add(body);
   if(passes.size===2)finish();res.end();return;
 }
 const [,test,action,value]=url.pathname.split('/');
 if(test==='test'){
   if(action==='order'){if(value)order=Number(value);res.end(String(order));return;}
   if(action==='ready'){if(value)ready.add(value);res.end(String(ready.size));return;}
   if(action==='reverse')reverse=true;
   if(action==='reversed'){res.end(reverse?'yes':'no');return;}
   if(action==='seen')seen=true;
   res.end(seen?'yes':'no');return;
 }
 res.writeHead(404);res.end();
 }catch(e){res.writeHead(500);res.end(String(e));fail(e);}
});
async function startTouchDevice(profile,role){
 const portFile=path.join(profile,'DevToolsActivePort');
 for(let i=0;i<200&&!fs.existsSync(portFile);i++)await new Promise(r=>setTimeout(r,50));
 const port=fs.readFileSync(portFile,'utf8').split('\n')[0];
 const pages=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
 const socket=new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl);
 await new Promise(r=>socket.addEventListener('open',r,{once:true}));
 let id=0;const waiting=new Map();
 socket.addEventListener('message',e=>{const msg=JSON.parse(e.data);waiting.get(msg.id)?.(msg);waiting.delete(msg.id);});
 const call=(method,params)=>new Promise((resolve,reject)=>{waiting.set(++id,m=>m.error?reject(Error(m.error.message)):resolve());socket.send(JSON.stringify({id,method,params}));});
 await call('Emulation.setDeviceMetricsOverride',{width:role==='host'?390:820,height:role==='host'?844:1180,mobile:true,deviceScaleFactor:2});
 await call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
 await call('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/'+role});
 // Keep emulation attached through the full test.
 done.finally(()=>socket.close()).catch(()=>{});
}
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 for(const role of ['host','peer']){
  const profile=fs.mkdtempSync(path.join(os.tmpdir(),'groompro-shop-'+role+'-'));
  const child=spawn(process.env.GROOMPRO_TEST_CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless','--disable-gpu','--no-first-run','--disable-background-networking','--user-data-dir='+profile,'--remote-debugging-port=0','about:blank'],{stdio:'ignore',windowsHide:true});
  children.push(child);child.once('error',fail);
  await startTouchDevice(profile,role);

 }
 const timer=setTimeout(()=>fail(Error('Two-device test timed out')),100000);
 try{await done;console.log('PASS: two independent Chrome profiles rendered local POS and Calendar before cloud, refreshed both automatically, shared offline edits in both directions and drained both original queues after reconnecting.');}
 finally{clearTimeout(timer);children.forEach(c=>c.kill());server.closeAllConnections();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

// Real appointment views and shared preview in an isolated browser; all API data is fictional.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),ts=require('typescript'),{spawn}=require('node:child_process');
const root=path.resolve(__dirname,'..'),modules=new Map(),styles=new Set();
const aliases={react:'node_modules/react/cjs/react.production.js','react/jsx-runtime':'node_modules/react/cjs/react-jsx-runtime.production.js','react-dom':'node_modules/react-dom/cjs/react-dom.production.js','react-dom/client':'node_modules/react-dom/cjs/react-dom-client.production.js',scheduler:'node_modules/scheduler/cjs/scheduler.production.js'};
const stubs={'offline-device.ts':'exports.preparedCalendar=async()=>undefined;exports.deviceFetch=(url,options)=>window.fetch(url,options);','employee-fetch.ts':'exports.employeeFetch=(url,options)=>window.fetch(url,options);','visual-layout-studio.tsx':'exports.useVisualRoot=()=>{};','floating-editor-window.tsx':'exports.usePreferenceScope=()=>"isolated";','use-calendar-width.ts':'exports.useCalendarWidth=()=>require("react").useState("fit");','calendar-sidebar.tsx':'exports.CalendarSidebar=()=>null;','calendar-coverage.tsx':'exports.CalendarCoverage=()=>null;','install-groompro.tsx':'exports.InstallGroomPro=()=>null;','calendar-map.tsx':'exports.CalendarMap=()=>null;','portal-requests.tsx':'exports.PortalRequests=()=>null;'};
function bundle(file){
 file=path.resolve(root,file);if(modules.has(file))return file;
 if(file.endsWith('.css')){styles.add(file);modules.set(file,'');return file;}
 let code=stubs[path.basename(file)]??fs.readFileSync(file,'utf8');if(/\.tsx?$/.test(file))code=ts.transpileModule(code,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
 modules.set(file,'');code=code.replace(/require\(['"]([^'"]+)['"]\)/g,(_,id)=>{let dependency=aliases[id];if(!dependency){dependency=path.resolve(path.dirname(file),id);if(!fs.existsSync(dependency))dependency=['.ts','.tsx','.js'].map(ext=>dependency+ext).find(p=>fs.existsSync(p));}if(!dependency)throw Error('Unresolved '+id+' from '+file);return `require(${JSON.stringify(bundle(dependency))})`;});modules.set(file,code);return file;
}
const moduleView=bundle('src/components/module-view.tsx');
const react=bundle(aliases.react),client=bundle(aliases['react-dom/client']),calendar=bundle('src/components/calendar-workspace.tsx'),tickets=bundle('src/components/tickets-workspace.tsx'),details=bundle('src/lib/calendar-hover-details.ts');
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'groompro-appointment-views-')),fixture=path.join(temp,'fixture.html'),profile=path.join(temp,'chrome');fs.mkdirSync(profile);
const family=bundle('src/components/family-pet-color.tsx'),items=bundle('src/components/pos-items.tsx'),preferences=bundle('src/components/pet-appearance-settings.tsx'),summary=bundle('src/components/appointment-summary.tsx');
const script=`const modules={${[...modules].map(([key,code])=>`${JSON.stringify(key)}:(require,module,exports)=>{${code}}`).join(',')}};const cache={};function require(id){if(!cache[id]){const m=cache[id]={exports:{}};modules[id](require,m,m.exports)}return cache[id].exports}
const React=require(${JSON.stringify(react)}),{createRoot}=require(${JSON.stringify(client)}),{CalendarWorkspace}=require(${JSON.stringify(calendar)}),{TicketsWorkspace}=require(${JSON.stringify(tickets)}),{buildHoverDetails}=require(${JSON.stringify(details)}),h=React.createElement;
const date=new Date();date.setHours(9,0,0,0);const day=date.toISOString().slice(0,10),pet={id:'gizmo',name:'Gizmo',breed:'Poodle',weightLbs:14,notes:'Gentle handling',vaccinations:[]};
const ticket={id:'family',orderNumber:590,status:'CHECKED_IN',arrivalPriority:2,checkedInAt:new Date(+date-60000).toISOString(),scheduledStart:date.toISOString(),appointmentTimezone:'UTC',durationMin:90,customer:{firstName:'Maria',lastName:'Tester',phones:[]},pets:[{pet}],lines:[{id:'groom',petId:'gizmo',lineType:'SERVICE',role:'GROOM',assignedUserId:'groomer',description:'Grooming',packageName:'Small Groom',totalCents:8000,quantity:1,durationMin:90}],assignments:[{role:'GROOMER',user:{id:'groomer',firstName:'Kandance',lastName:'Tester'}}],payments:[]};
window.__ticket=ticket;window.__opened=[];window.__calls=[];window.__settings={hoverFields:['time','ticket.arrivalPriority','customer','pet.name','pet.breed','package','todayNotes','customer.email'],hoverArrivalPosition:'TIME',statusStyles:{'CHECKED_IN|GR':{color:'#B7E4C7',textColor:'#10291B',border:'#336633',borderWidth:3,gradient:false}},appointmentDisplay:{fields:[{key:'pet.name',row:0,bold:true},{key:'customer',row:1,bold:false},{key:'time',row:2,bold:true},{key:'ticket.arrivalPriority',row:2,bold:true},{key:'ticket.orderNumber',row:2,bold:false},{key:'package',row:3,bold:false}]} };
window.fetch=async (input,options={})=>{const url=new URL(String(input),'https://fixture.invalid'),p=url.pathname;window.__calls.push(p);if(p==='/api/tickets/status'&&window.__repairFixture&&JSON.parse(options.body).action==='REPAIR_ARRIVAL'){ticket.arrivalPriority=4;return Response.json({ticket});}if(options.method&&options.method!=='GET')throw Error('Unexpected write');
 if(p==='/api/workflow-settings')return Response.json({settings:window.__settings,businessSettings:{petAppearance:window.__appearance}});
 if(p==='/api/pets/colors')return Response.json({colors:{gizmo:0,bella:1}});
 if(p==='/api/operating-hours')return Response.json({timezone:'UTC'});
 if(p==='/api/calendar')return Response.json({employees:[{id:'groomer',firstName:'Kandance',lastName:'Tester',active:true}],tickets:[ticket],assets:[],blocks:[],scheduleOverrides:[],assetSchedules:[],employeeSchedules:Array.from({length:7},(_,dayOfWeek)=>({userId:'groomer',dayOfWeek,startTime:'08:00',endTime:'18:00'}))});
 if(p==='/api/tickets/list')return Response.json({tickets:[ticket]});
 if(p==='/api/calendar/details'){const hydrated={...ticket,customer:{...ticket.customer,email:'preview@example.invalid'},pets:ticket.pets.map(p=>({...p,pet:{...p.pet,todaysGroomingNotes:'Recorded grooming instructions'}}))};return Response.json({ticket:hydrated,details:buildHoverDetails(hydrated,window.__settings.hoverFields)});}
 throw Error('Unmocked API '+p);
};
const {FamilyPetColors,PetSurface}=require(${JSON.stringify(family)}),{PetAppearanceSettings}=require(${JSON.stringify(preferences)}),{PosItems}=require(${JSON.stringify(items)}),{AppointmentSummary}=require(${JSON.stringify(summary)});
function ColorsFixture(){
 const [value,setValue]=React.useState(null);
 function update(next){setValue(next);window.__appearance=next;window.dispatchEvent(new Event('groompro:appearance-changed'))}
 return h(FamilyPetColors,{scope:'test'},h(PetAppearanceSettings,{value,onChange:update}),
 ...['tabs','profiles','notes','vip'].map(area=>h(PetSurface,{id:'gizmo',area,key:area},h('div',{'data-surface':area},'Gizmo'))),
 ...['history','calendar'].map(area=>h('div',{key:area,'data-test-view':area},h(AppointmentSummary,{area,ticket}))),
 h('div',{className:'gp-pos-body gp-pos-desktop'},h(PosItems,{showFinder:false,lines:[{id:'line',lineType:'SERVICE',role:'PREP',quantity:1,description:'Prep',petId:'gizmo'}],pets:[pet],selectedPet:'gizmo',employees:[],catalog:{services:[]},disabled:true})));
}
const {ModuleView}=require(${JSON.stringify(moduleView)});
function Fixture(){const [view,setView]=React.useState('calendar');window.__navigate=setView;return h(React.Fragment,{},h('nav',{className:'fixture-nav'},h('strong',{},'GroomPro — Appointment Display Test'),h('button',{onClick:()=>setView('calendar')},'Calendar Workspace'),h('button',{onClick:()=>setView('tickets')},'Tickets Workspace')),view==='colors'?h(ColorsFixture):h(React.Fragment,{},h(ModuleView,{active:view==='calendar',name:'Calendar'},h(CalendarWorkspace,{employeeRole:'ADMIN',requestedDate:day,onOpenTicket:id=>window.__opened.push(id),onNewTicket:()=>{},onSlot:()=>false})),h(ModuleView,{active:view==='tickets',name:'Tickets'},h(TicketsWorkspace,{date,onOpenTicket:id=>window.__opened.push(id),onNewTicket:()=>{}}))));}createRoot(document.getElementById('app')).render(h(Fixture));`;
const css=[...new Set(['app/globals.css','app/ui-refinements.css','app/ticket-workspace.css','app/calendar-search.css',...styles].map(f=>path.resolve(root,f)))].map(file=>fs.readFileSync(file,'utf8')).join('\n');
fs.writeFileSync(fixture,`<!doctype html><html><head><meta charset="utf-8"><style>${css}\nbody{background:#eef2f5;padding:16px}.fixture-nav{display:flex;align-items:center;gap:12px;margin-bottom:14px;padding:12px;background:#17324d;color:white}.fixture-nav button{padding:8px}.gp-calendar{background:white}.gp-adaptive-calendar{grid-template-columns:1fr!important}.gp-calendar-primary{min-width:0}</style></head><body><div id="app"></div><script>${script.replace(/<\/script/gi,'<\\/script')}</script></body></html>`);
const chrome=spawn(process.env.GROOMPRO_TEST_CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless','--disable-gpu','--no-first-run','--disable-background-networking','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore',windowsHide:true});
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));let socket;
async function main(){
 let port;for(let i=0;i<100;i++){try{port=fs.readFileSync(path.join(profile,'DevToolsActivePort'),'utf8').split('\n')[0];break}catch{await pause(100)}}if(!port)throw Error('Browser did not start');
 const target=await(await fetch('http://127.0.0.1:'+port+'/json/new?about:blank',{method:'PUT'})).json();socket=new WebSocket(target.webSocketDebuggerUrl);await new Promise(resolve=>socket.addEventListener('open',resolve,{once:true}));
 let id=0;const pending=new Map(),errors=[];const send=(method,params={})=>new Promise((resolve,reject)=>{const requestId=++id;pending.set(requestId,{resolve,reject});socket.send(JSON.stringify({id:requestId,method,params}))});
 socket.addEventListener('message',event=>{const r=JSON.parse(event.data);if(r.method==='Runtime.exceptionThrown')errors.push(r.params.exceptionDetails);const cb=pending.get(r.id);if(cb){pending.delete(r.id);r.error?cb.reject(Error(r.error.message)):cb.resolve(r.result)}});
 const evaluate=async expression=>{const result=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(result.exceptionDetails)throw Error(JSON.stringify(result.exceptionDetails));return result.result.value};
 const wait=async expression=>{for(let i=0;i<160;i++){if(await evaluate(expression))return;await pause(50)}throw Error('Timed out: '+expression+'\n'+JSON.stringify(errors)+'\n'+await evaluate('document.body.innerText.slice(0,2000)'))};
 const clickText=async label=>{await evaluate(`(()=>{const b=[...document.querySelectorAll('button')].find(el=>el.textContent.trim()===${JSON.stringify(label)});if(!b)throw Error('Missing '+${JSON.stringify(label)});b.click()})()`);await pause(70)};
 const state=selector=>evaluate(`(()=>{const button=document.querySelector(${JSON.stringify(selector)}),style=getComputedStyle(button);return {fields:[...button.querySelectorAll('[data-appointment-field]')].map(e=>[e.dataset.appointmentField,e.textContent,getComputedStyle(e).fontWeight,getComputedStyle(e).fontSize,getComputedStyle(e).lineHeight,getComputedStyle(e).color]),color:style.color,background:style.background,border:style.border,radius:style.borderRadius,rows:[...button.querySelectorAll(".gp-appointment-summary-row")].map(row=>{const r=row.getBoundingClientRect(),first=button.querySelector(".gp-appointment-summary-row").getBoundingClientRect();return [Number((r.top-first.top).toFixed(2)),Number(r.height.toFixed(2)),getComputedStyle(row).marginTop]})}})()`);
 const hover=async selector=>{await evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});el.scrollIntoView({block:'center'});el.dispatchEvent(new PointerEvent('pointerover',{bubbles:true,pointerType:'mouse'}));el.dispatchEvent(new MouseEvent('mouseover',{bubbles:true}));})()`);await wait(`!!document.querySelector('.gp-appointment-hover')`);await pause(80);return evaluate(`document.querySelector('.gp-appointment-hover').innerText`)};
 const hoverStyle=selector=>evaluate(`(()=>{const s=getComputedStyle(document.querySelector(${JSON.stringify(selector)}));return {outline:s.outline,offset:s.outlineOffset,radius:s.borderRadius}})()`);
 const closeHover=()=>evaluate(`window.dispatchEvent(new CustomEvent('groompro:ticket-window-active',{detail:{active:true}}));window.dispatchEvent(new CustomEvent('groompro:ticket-window-active',{detail:{active:false}}));`);
 const output=path.join(root,'test-results','appointment-views');fs.mkdirSync(output,{recursive:true});const screenshot=async name=>fs.writeFileSync(path.join(output,name+'.png'),Buffer.from((await send('Page.captureScreenshot',{format:'png'})).data,'base64'));
 await send('Runtime.enable');await send('Page.enable');await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});await send('Emulation.setTimezoneOverride',{timezoneId:'UTC'});await send('Page.navigate',{url:require('node:url').pathToFileURL(fixture).href});await wait(`!!document.querySelector('.gp-day-appointment .gp-appointment-summary')`);
 await evaluate("document.querySelector('.gp-day-appointment').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:240,clientY:240}))");
 const closeMenu=`document.querySelector('button[aria-label="Close Calendar menu"]')`;
 await wait("!!"+closeMenu);await evaluate(closeMenu+".click()");await wait("!document.querySelector('.gp-calendar-context-menu')");
 if(process.argv.includes('--close-calendar-menu')){assert.equal(errors.length,0);console.log('PASS: Calendar appointment menu closes with the upper-right button.');return}
 if(process.argv.includes('--repair-order')){
  await evaluate('window.__repairFixture=true;window.__ticket.arrivalPriority=null');
  await hover('.gp-day-appointment');
  await wait("document.querySelector('.gp-appointment-hover')?.textContent.includes('Order 4')");
  console.log('PASS: missing arrival order repaired on hover and displayed beside the scheduled time.');return;
 }
 const day=await state('.gp-day-appointment'),dayPopup=await hover('.gp-day-appointment');assert.match(dayPopup,/Order 2/);assert.match(dayPopup,/Gizmo/);const dayHover=await hoverStyle('.gp-day-appointment');await screenshot('calendar-day');await closeHover();
 await evaluate(`window.dispatchEvent(new CustomEvent('groompro:module-appearance-preview',{detail:{module:'Calendar',appearance:{appointmentDisplay:{fields:[{key:'customer',row:0,bold:true}]}}}}))`);
 await wait(`!document.querySelector('.gp-day-appointment [data-appointment-field="pet.name"]')`);
 await evaluate(`window.dispatchEvent(new Event('focus'));window.dispatchEvent(new Event('groompro:appearance-changed'))`);
 await evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))');
 assert.equal(await evaluate(`document.querySelector('.gp-day-appointment [data-appointment-field]')?.dataset.appointmentField`),'customer');
 await evaluate(`window.dispatchEvent(new CustomEvent('groompro:module-appearance-preview',{detail:{module:'Calendar',clear:true}}))`);
 await wait(`!!document.querySelector('.gp-day-appointment [data-appointment-field="pet.name"]')`);
 assert.deepEqual(await state('.gp-day-appointment'),day,'Clearing preview restores the saved layout');
 await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});
 await wait(`!!document.querySelector('.gp-day-appointment .pmi-mobile-card')&&!document.querySelector('.gp-day-appointment [data-appointment-field="customer"]')`);
 const compact=await evaluate(`document.querySelector('.gp-day-appointment .gp-appointment-summary').textContent`);
 assert.doesNotMatch(compact,/·\s*·|^\s*·|Order /,'Mobile header fields are removed before summary separators are joined');
 await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
 await wait(`!!document.querySelector('.gp-day-appointment [data-appointment-field="customer"]')`);
 assert.deepEqual(await state('.gp-day-appointment'),day,'Desktop layout returns after phone view');
 await clickText('List');await wait(`!!document.querySelector('.gp-agenda-card .gp-appointment-summary')`);assert.deepEqual(await state('.gp-agenda-card'),day,'List retains appointment details, emphasis, colors and border');assert.equal(await hover('.gp-agenda-card'),dayPopup,'List uses the same appointment popup');assert.deepEqual(await hoverStyle('.gp-agenda-card'),dayHover,'List has the same hovered outline and shape');await screenshot('calendar-list');await closeHover();
 await clickText('Calendar');await clickText('Week');await wait(`!!document.querySelector('.gp-week-day .gp-appointment-summary,.gp-week-calendar .gp-appointment-summary')||!!document.querySelector('.gp-week-column .gp-appointment-summary')`);
 const weekSelector=await evaluate(`(()=>{const summary=document.querySelector('.gp-appointment-summary');const b=summary.closest('button');b.id='fixture-week-appointment';return '#fixture-week-appointment'})()`);assert.deepEqual(await state(weekSelector),day,'Week retains the appointment details and colors');assert.equal(await hover(weekSelector),dayPopup);assert.deepEqual(await hoverStyle(weekSelector),dayHover,'Week has the same hovered outline and shape');await closeHover();
 await clickText('Tickets Workspace');await wait(`!!document.querySelector('.gp-customer-result .gp-appointment-summary')`);assert.deepEqual(await state('.gp-customer-result'),day,'Tickets retains the appointment details and colors');assert.equal(await hover('.gp-customer-result'),dayPopup,'Tickets uses the same full popup');assert.deepEqual(await hoverStyle('.gp-customer-result'),dayHover,'Tickets has the same hovered outline and shape');await screenshot('tickets');
 const previewCalls=await evaluate("window.__calls.filter(p=>p==='/api/calendar/details').length");
 await evaluate("document.querySelector('.gp-customer-result').focus()");await pause(80);
 const sameAppointmentPopup=await evaluate("document.querySelector('.gp-appointment-hover').innerText");
 assert.equal(sameAppointmentPopup,dayPopup,'Focusing the same appointment preserves hydrated ticket data and selected details');assert.match(sameAppointmentPopup,/Recorded grooming instructions/);assert.match(sameAppointmentPopup,/preview@example.invalid/);assert.equal(await evaluate("window.__calls.filter(p=>p==='/api/calendar/details').length"),previewCalls,'Same appointment focus does not refetch or clear the popup');await closeHover();
 await evaluate(`window.__settings.appointmentDisplay.fields=window.__settings.appointmentDisplay.fields.filter(f=>f.key!=='customer');window.__settings.statusStyles['CHECKED_IN|GR'].color='#FFF2B2';window.dispatchEvent(new Event('groompro:appearance-changed'));`);await wait(`!document.querySelector('[data-appointment-field="customer"]')`);const changed=await state('.gp-customer-result');assert.notEqual(changed.background,day.background);await evaluate(`document.querySelector('.gp-customer-result').click()`);await wait(`window.__opened.length===1`);assert.equal(await evaluate('window.__opened[0]'),'family');
 const countLists=()=>evaluate("window.__calls.filter(p=>['/api/calendar','/api/tickets/list'].includes(p)).length");
 const readsBeforeReturn=await countLists();
 await clickText('Calendar Workspace');
 await wait("!!document.querySelector('[data-module-name=Calendar]:not([hidden]) .gp-appointment-summary')");
 await pause(150);
 assert.equal(await countLists(),readsBeforeReturn,'Returning to Calendar keeps the week without another query');
 await clickText('Day');await wait(`!!document.querySelector('.gp-day-appointment .gp-appointment-summary')`);assert.deepEqual(await state('.gp-day-appointment'),changed,'Saved appearance applies when returning to Calendar');
 await evaluate(`window.__ticket.pets.push({pet:{id:'bella',name:'Bella',breed:'Beagle',weightLbs:22,vaccinations:[]}});window.__ticket.lines.push({id:'bath',petId:'bella',lineType:'SERVICE',role:'BATH',description:'Full Wash',packageName:'Full Wash',totalCents:6100,quantity:1,durationMin:60});window.dispatchEvent(new CustomEvent('groompro:ticket-changed',{detail:{ticketId:'family'}}));`);await wait(`document.querySelectorAll('.gp-day-appointment').length===2`);const family=await hover('.gp-day-appointment');assert.match(family,/Gizmo/);assert.match(family,/Bella/);await closeHover();
 await evaluate("window.__navigate('colors')");
 await wait("!!document.querySelector('[data-test-view=history] .gp-family-pet-tint')");
 const colored=area=>evaluate("!!document.querySelector('[data-test-view="+area+"] .gp-family-pet-tint')");
 assert.equal(await colored('calendar'),false);
 assert.equal(await evaluate("Array.from(document.querySelectorAll('[data-surface]')).every(e=>getComputedStyle(e).backgroundColor==='rgb(232, 244, 233)')"),true);
 const row='.gp-flat-items .gp-pos-component-row';
 await wait("!!document.querySelector('.gp-flat-item-workspace')?.style.getPropertyValue('--gp-paper-row')");
 assert.equal(await evaluate(`getComputedStyle(document.querySelector('${row} td')).backgroundColor`),'rgb(245, 248, 252)');
 assert.equal(await evaluate(`parseFloat(getComputedStyle(document.querySelector('.gp-flat-item-workspace'),'::after').getPropertyValue('--row'))===document.querySelector('${row}').getBoundingClientRect().height`),true);
 const toggle=label=>evaluate(`Array.from(document.querySelectorAll('.gp-pet-area-options label')).find(el=>el.textContent.trim()===${JSON.stringify(label)}).querySelector('input').click()`);
 await toggle('Calendar appointment blocks');await wait("!!document.querySelector('[data-test-view=calendar] .gp-family-pet-tint')");
 await toggle('Purchase and appointment history');await wait("!document.querySelector('[data-test-view=history] .gp-family-pet-tint')");
 await toggle('POS line items');await wait(`getComputedStyle(document.querySelector('${row} td')).backgroundColor==='rgb(232, 244, 233)'`);
 await clickText('Restore factory pet colors and choices');
 await wait("!document.querySelector('[data-test-view=calendar] .gp-family-pet-tint') && !!document.querySelector('[data-test-view=history] .gp-family-pet-tint')");
 assert.equal(await evaluate(`getComputedStyle(document.querySelector('${row} td')).backgroundColor`),'rgb(245, 248, 252)');
 assert.equal(errors.length,0,JSON.stringify(errors));console.log('PASS: family pet colors, tenant toggles, restored defaults, compact POS ruling; actual Calendar Day/List/Week and Tickets share fields, emphasis, colors, borders, and hover; appearance refresh, ticket opening, per-dog Calendar blocks and family hover preserved.');
}
main().catch(error=>{console.error(error);process.exitCode=1}).finally(()=>{socket?.close();chrome.kill()});

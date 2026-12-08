require('./load-ts.cjs');
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
require.extensions['.tsx']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,f);
const {CalendarHover}=require('../src/components/calendar-hover.tsx');const {calendarPopupSample:sample}=require('../src/lib/calendar-popup-sample.ts');
const {buildHoverDetails}=require('../src/lib/calendar-hover-details.ts');const {popupFields,additionalPopupFields,movePopupField}=require('../src/lib/calendar-popup-layout.ts');const {hoverChoiceSelected,updateHoverChoice}=require('../src/lib/calendar-hover-fields.ts');const {petVipStatus}=require('../src/lib/pet-vip-status.ts');const {popupPetMemberships}=require('../src/lib/popup-pet-memberships.ts');
const render=(fields,ticket=sample,labels=false,arrivalPosition)=>renderToStaticMarkup(React.createElement(CalendarHover,{hover:{ticket,x:0,y:0,width:320},fields,labels,arrivalPosition,details:buildHoverDetails(ticket,fields)}));
const firstPet=html=>html.slice(html.indexOf('<section'),html.indexOf('</section>'));
function inOrder(html,values){let previous=-1;for(const value of values){const index=html.indexOf(value);assert.ok(index>previous,'Expected '+value+' after preceding field');previous=index;}}
test('identity and grooming blocks stay in the specified order regardless of selection order',()=>{const fields=['pet.notes','pet.color','todayNotes','package','pet.vipEligible','pet.breed','pet.weightLbs','pet.name'];for(const labels of [true,false]){const html=firstPet(render(fields,sample,labels));inOrder(html,['Bella','10 lb','Morkie','VIP eligible','Medium Groom','#5 Body','Permanent: handle gently','Tan and silver']);}});
test('legacy pet choice keeps breed while individual field deselection stays respected',()=>{assert.deepEqual(popupFields(['pet']),['pet.name','pet.breed']);assert.equal(hoverChoiceSelected(['pet'],'pet.breed'),true);const fields=updateHoverChoice(['pet'],'pet.breed',false);assert.deepEqual(fields,['pet.name']);assert.doesNotMatch(render(fields),/Morkie|Goldendoodle|10 lb|VIP eligible/);assert.match(render(['pet']),/Morkie/);assert.doesNotMatch(render(['pet.weightLbs']),/>Bella</);});
test('legacy customer VIP selection displays self-contained pet statuses in each identity row',()=>{const html=render(['pet','customer.vipStatus']);assert.match(html,/VIP eligible/);assert.match(html,/VIP member/);assert.doesNotMatch(html,/>ACTIVE</);assert.equal(petVipStatus({vipEligible:false}).label,'Assess for VIP');assert.equal(petVipStatus({vipDoNotOffer:true}).label,'Do not offer VIP');assert.equal(petVipStatus({vipEligible:true,vipMember:true}).label,'VIP member');});
test('additional detail ordering changes only its own section and retains core fields',()=>{const fields=['pet.name','pet.weightLbs','pet.color','customer.email','pet.medicalNotes','pet.notes'];const moved=movePopupField(fields,'pet.medicalNotes','pet.color');assert.deepEqual(additionalPopupFields(moved,'pet'),['pet.medicalNotes','pet.color']);assert.ok(moved.includes('pet.name')&&moved.includes('pet.weightLbs')&&moved.includes('pet.notes'));assert.deepEqual(movePopupField(fields,'pet.name','pet.color'),fields);assert.deepEqual(movePopupField(fields,'pet.color','customer.email'),fields);const html=firstPet(render(moved));inOrder(html,['Bella','10 lb','Permanent: handle gently','Sensitive skin','Tan and silver']);});
test('usual notes remain reorderable extras after the fixed permanent-notes block',()=>{const fields=['notes','pet.notes','pet.color'];assert.deepEqual(additionalPopupFields(fields,'pet'),['notes','pet.color']);inOrder(firstPet(render(fields)),['Permanent: handle gently','Usual haircut','Tan and silver']);});
test('membership lookup is tenant/customer scoped and marks only the enrolled pet',async()=>{let scope;const client={$queryRaw:async(strings,...values)=>{scope=values;return[{petId:'max'},{petId:'unrelated'}]}};const result=await popupPetMemberships(client,'tenant',sample);assert.deepEqual(scope,['tenant',sample.customer.id]);assert.equal(result.pets[0].pet.vipMember,false);assert.equal(result.pets[1].pet.vipMember,true);assert.equal(sample.pets[1].pet.vipMember,true);});

test('arrival order shares the bold scheduled-time row without duplicating ticket details',()=>{
 const fields=['ticket.arrivalPriority','customer','ticket.daycareStatus','time'];
 const html=render(fields),row=html.match(/<div class="gp-hover-time-row">(.*?)<\/div>/)[1];
 assert.match(row,/<strong class="gp-hover-time">[^<]+<\/strong><strong class="gp-hover-time">Order 3<\/strong>/);
 assert.equal((html.match(/Order 3/g)||[]).length,1);
 assert.doesNotMatch(html,/>3<\/span>/);
 assert.match(render(fields,sample,false,'DETAILS'),/>3<\/span>/);
 assert.doesNotMatch(render(fields,sample,false,'DETAILS'),/Order 3/);
 assert.doesNotMatch(render(['time']),/Order 3/);
 assert.doesNotMatch(render(fields,{...sample,arrivalPriority:null}),/Order /);
 assert.match(render(['ticket.arrivalPriority']),/Order 3/);
});
test('arrival display fixture uses the actual popup component and CSS',()=>{
 if(!process.env.GROOMPRO_ARRIVAL_PREVIEW)return;
 const css=['app/globals.css','app/calendar-search.css'].map(f=>fs.readFileSync(f,'utf8')).join('\n');
 const html=render(['time','ticket.arrivalPriority','customer','pet.name','pet.weightLbs','pet.breed','package']);
 fs.writeFileSync(process.env.GROOMPRO_ARRIVAL_PREVIEW,'<!doctype html><html><meta charset="utf-8"><style>'+css+'body{font-family:Arial;background:#eef3f7;padding:32px}.gp-appointment-hover{position:relative!important;left:auto!important;top:auto!important}</style><body><h2>Calendar Appointment Preview</h2>'+html+'</body></html>');
});

test('identical earlier and current notes appear once per dog while a distinct earlier cut stays visible',()=>{
 const ticket=structuredClone(sample);
 for(const {pet} of ticket.pets){pet.todaysGroomingNotes='Trim ears';pet.groomingNotes='Trim ears'}
 ticket.pets[1].pet.groomingNotes='Leave ears long';
 const html=render(['pet.name','todayNotes','notes'],ticket);
 assert.equal(html.split('Trim ears').length-1,2);
 assert.match(html,/Leave ears long/);
});

test('Rebook history preview opens immediately with an incomplete cached ticket',()=>{
 const html=renderToStaticMarkup(React.createElement(CalendarHover,{hover:{ticket:{id:'cached',scheduledStart:'2026-12-05T15:00:00Z',pets:[{pet:null},{pet:{id:'dog',name:'Buddy'}}]},x:0,y:0,width:320},fields:['customer','time','pet.name','package'],details:[]}));
 assert.match(html,/Buddy/);
 assert.match(html,/gp-hover-time/);
});

test('both editors accept the shared catalog and keep five ticket fields, order and bold through a settings round trip',()=>{
 const {calendarHoverChoices,informationGroups,canonicalChoice,selectedInformation}=require('../src/lib/calendar-hover-fields.ts');
 const {appointmentDisplay,appointmentDisplayFields}=require('../src/lib/appointment-display.ts');
 const {validateWorkflow}=require('../src/lib/workflow-settings.ts');
 const {PopupDetailOrder}=require('../src/components/popup-detail-order.tsx');
 const choices=calendarHoverChoices.map(canonicalChoice);
 for(const key of choices)assert.ok(Object.hasOwn(appointmentDisplayFields,key),key);
 const ticket=['payments','time','line.packageName','package','assignments'];
 const popup=[...ticket,'customer','customer.loyaltyPoints','pet.name','pet.breed'];
 const card=[...popup].reverse().map((key,index)=>({key,row:0,bold:index===0}));
 const saved=validateWorkflow(JSON.parse(JSON.stringify(validateWorkflow({...require('../src/lib/workflow-defaults.ts').workflowDefaults,appointmentDisplay:{fields:card},hoverFields:popup,hoverBold:['payments']}))));
 assert.deepEqual(appointmentDisplay(saved).fields,card);
 assert.deepEqual(saved.hoverFields,popup);
 assert.deepEqual(saved.hoverBold,['payments']);
 assert.deepEqual(informationGroups.map(group=>selectedInformation(saved.hoverFields,group).length),[5,2,2]);
 const order=renderToStaticMarkup(React.createElement(PopupDetailOrder,{fields:popup,bold:saved.hoverBold,onChange:()=>{},onBold:()=>{}}));
 assert.equal((order.match(/<li /g)||[]).length,popup.length);
 const data={...sample,payments:[{paymentType:'Cash',amount:10}],lines:[{...sample.lines[0],packageName:'Sample package'}]};
 const html=renderToStaticMarkup(React.createElement(CalendarHover,{hover:{ticket:data,x:0,y:0,width:320},fields:popup,bold:saved.hoverBold,details:buildHoverDetails(data,popup)}));
 inOrder(html,ticket.map(key=>'data-popup-field="'+key+'"'));
 assert.match(html,/data-popup-field="payments" style="font-weight:700"/);
});

test('a saved customer-first arrangement renders before the time and each dog',()=>{
 const fields=['customer','time','pet.name'];
 const html=renderToStaticMarkup(React.createElement(CalendarHover,{hover:{ticket:sample,x:0,y:0,width:320},fields,bold:['customer'],details:buildHoverDetails(sample,fields)}));
 inOrder(html,['data-popup-field="customer"','data-popup-field="time"','data-popup-field="pet.name"']);
});

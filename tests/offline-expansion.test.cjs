const test=require('node:test'),assert=require('node:assert/strict');require('./load-ts.cjs');
const {projectOffline,offlineReadRecords}=require('../src/lib/offline-records.ts');const {offlineAction,offlineRecordVersion}=require('../src/lib/offline-actions.ts');const {emptyClock}=require('../src/lib/time-clock.ts');
const scope={tenantId:'tenant',locationId:'shop',employeeId:'employee'};
function state(){return {scope,location:{id:'shop',timezone:'America/Chicago'},employee:{id:'employee',role:'ADMIN'},customers:[],tickets:[],notes:[],drafts:[],lookups:{'/api/catalog':{services:[],packages:[],products:[]},'/api/time-clock':{employeeId:'employee',schedule:[{locationId:'shop',dayOfWeek:3,startTime:'02:00',endTime:'12:00'}],canManage:true,clocks:{employee:emptyClock()}}}};}
function command(id,url,method,body){return {...scope,id,url,method,body:JSON.stringify(body),createdAt:Date.parse('2026-11-18T08:00:00Z')}}
test('offline services and packages use the same catalog validation and preserve their link',()=>{
 const s=state();const service=projectOffline(s,command('s','/api/catalog','POST',{kind:'services',name:'Groom',priceCents:5000,durationMin:60,active:true,workflowRole:'GROOM'})).item;
 const pkg=projectOffline(s,command('p','/api/catalog','POST',{kind:'packages',name:'Full groom',priceCents:4500,active:true,items:[{serviceId:service.id,quantity:1}]})).item;
 assert.equal(pkg.id,'offline-p');assert.equal(pkg.items[0].serviceId,'offline-s');assert.equal(pkg.items[0].role,'GROOM');assert.equal(pkg.basePriceCents,4500);
 assert.equal(offlineReadRecords(s,new URL('https://test/api/catalog')).packages[0].name,'Full groom');
 assert.throws(()=>projectOffline(s,command('bad','/api/catalog','POST',{kind:'services',name:'Bad',priceCents:-1,durationMin:60,active:true})),/Price/);
});
test('offline catalog edits preserve the cloud revision until sync and reject unprepared items',()=>{
 const s=state();s.lookups['/api/catalog'].packages.push({id:'p',name:'Original',_offlineVersion:'cloud-version',items:[]});s.lookups['/api/catalog'].services.push({id:'s',workflowRole:'GROOM'});
 const result=projectOffline(s,command('edit','/api/catalog','PATCH',{id:'p',kind:'packages',name:'Updated',priceCents:500,active:true,items:[{serviceId:'s',quantity:1}]}));assert.equal(offlineRecordVersion(result.item),'cloud-version');
 assert.throws(()=>projectOffline(s,command('edit','/api/catalog','PATCH',{id:'missing',kind:'services',name:'Name',priceCents:500,durationMin:30,active:true})),/not available/);
});
test('offline time entries advance the saved revision and keep corrections permission checked',()=>{
 const off=state();off.lookups['/api/time-clock'].schedule.push({date:'2026-11-18',dayOff:true,locationId:'shop'});
 assert.throws(()=>projectOffline(off,command('in','/api/time-clock?locationId=shop','POST',{action:'IN',revision:0,at:'2026-11-18T08:00:00Z'})),/not scheduled/);
 const s=state(),r=projectOffline(s,command('in','/api/time-clock?locationId=shop','POST',{action:'IN',revision:0,at:'2026-11-18T08:00:00Z'}));assert.equal(r.clock.shifts.length,1);assert.equal(r.clock.revision,1);
 const out=projectOffline(s,command('out','/api/time-clock?locationId=shop','POST',{action:'OUT',revision:1,at:'2026-11-18T12:00:00Z'}));assert.equal(out.clock.shifts[0].end,'2026-11-18T12:00:00Z');
 s.lookups['/api/time-clock'].canManage=false;assert.throws(()=>projectOffline(s,command('fix','/api/time-clock?locationId=shop','POST',{action:'CORRECT',revision:2,userId:'employee'})),/manager/);
});
test('offline expansion does not enable payment or external messaging replay',()=>{
 for(const url of ['/api/tickets/payment','/api/messages','/api/catalog'])assert.equal(offlineAction(new URL('https://test'+url),'POST',{kind:'products',action:'SEND'}),null);
});

test('offline schedules edit recurring shifts and date overrides without losing the cloud revision',()=>{
 const s=state();s.lookups['/api/offline/schedules']={_offlineVersion:'original',locations:[{id:'shop'}],employeeLocations:{},schedules:[],assetSchedules:[],overrides:[]};
 projectOffline(s,command('shift','/api/employee-schedules','PUT',{userId:'employee',dayOfWeek:3,startTime:'08:00',endTime:'17:00'}));
 assert.equal(offlineReadRecords(s,new URL('https://test/api/employee-schedules')).schedules[0].id,'offline-shift');
 projectOffline(s,command('off','/api/schedule-overrides','PUT',{resourceKind:'employee',resourceId:'employee',date:'2026-11-18',dayOff:true,absence:'SICK'}));
 assert.equal(offlineReadRecords(s,new URL('https://test/api/schedule-overrides?start=2026-11-18&end=2026-11-18')).overrides[0].dayOff,true);
 projectOffline(s,command('reset','/api/schedule-overrides','DELETE',{resourceKind:'employee',resourceId:'employee',date:'2026-11-18'}));assert.equal(s.lookups['/api/offline/schedules'].overrides.length,0);
 assert.equal(s.lookups['/api/offline/schedules']._offlineVersion,'original');
 s.employee.role='FRONT';assert.throws(()=>projectOffline(s,command('no','/api/employee-schedules','DELETE',{userId:'employee',dayOfWeek:3})),/manager/);
});
test('saved reports never substitute another location, date range or comparison choice',()=>{
 const s=state(),query='/api/reports?locationId=shop&from=2026-11-01&through=2026-11-18&compare=false';s.lookups[query]={appointments:4,offlineSavedAt:'2026-11-18T08:00:00Z'};
 assert.equal(offlineReadRecords(s,new URL('https://test'+query)).offlineReport,true);
 assert.throws(()=>offlineReadRecords(s,new URL('https://test'+query.replace('shop','other'))),/not been saved/);
 assert.throws(()=>offlineReadRecords(s,new URL('https://test'+query.replace('false','true'))),/not been saved/);
});

test('offline customer creation rejects an existing normalized phone without making another record',()=>{
 const s=state();s.customers=[{id:'existing',phones:[{number:'(555) 555-0100'}],pets:[]}];
 assert.throws(()=>projectOffline(s,command('duplicate','/api/customers','POST',{firstName:'Different',lastName:'Spelling',phone:'5555550100'})),/already belongs/);assert.equal(s.customers.length,1);
});

test('offline calendar reflects edited schedules only for its visible resources',()=>{
 const s=state();s.since='2026-01-01T00:00:00Z';s.through='2027-01-01T00:00:00Z';s.lookups['/api/calendar']={employees:[{id:'employee'}],assets:[]};s.lookups['/api/offline/schedules']={schedules:[{userId:'employee',dayOfWeek:3,startTime:'09:00',endTime:'15:00',active:true},{userId:'outside',active:true}],assetSchedules:[],overrides:[]};
 const result=offlineReadRecords(s,new URL('https://test/api/calendar?start=2026-11-18T00:00:00Z&end=2026-11-19T00:00:00Z'));assert.equal(result.employeeSchedules.length,1);assert.equal(result.employeeSchedules[0].startTime,'09:00');
});
test('offline customer tag filters use saved assignments before the display limit',()=>{const s=state();s.customers=[{id:'a',active:true,firstName:'First',lastName:'A',phones:[],pets:[],tagIds:[]},{id:'b',active:true,firstName:'Second',lastName:'B',phones:[],pets:[],tagIds:['weekly','vip']}];const results=offlineReadRecords(s,new URL('https://test/api/customers/search?tag=weekly&tag=vip&tagMatch=ALL&limit=1'));assert.deepEqual(results.customers.map(c=>c.id),['b']);delete s.customers[0].tagIds;assert.throws(()=>offlineReadRecords(s,new URL('https://test/api/customers/search?tag=weekly')),/Reconnect once/);assert.equal(offlineReadRecords(s,new URL('https://test/api/customers/search')).customers.length,2);});

test('offline Customer Contacted preserves method without falsely recording an outgoing call',()=>{const s=state();s.tickets.push({id:'t',tenantId:'tenant',locationId:'shop',status:'READY',pickupAt:'2026-11-18T07:00:00.000Z',lines:[],payments:[]});const c=command('contact','/api/tickets/visit-history','PATCH',{ticketId:'t',action:'CONTACT',readyAt:'2026-11-18T07:00:00.000Z',method:'OTHER',contactedAt:'2026-11-18T08:00:00.000Z',note:'Customer called us'});const r=projectOffline(s,c);assert.equal(r.contact.method,'OTHER');assert.equal(s.tickets[0].readyContacted,true);assert.equal(s.tickets[0].pickupCalledAt,undefined)});

test('prepared Whiteboard keeps the pushed visit first and shows local check-in order and employee',()=>{
 const s=state(), url=new URL('https://test/api/whiteboard?date=2026-11-18');
 s.start='2026-11-17T00:00:00Z';s.through='2026-11-20T00:00:00Z';
 s.customers=[{id:'customer'}];
 const ticket={id:'later',customerId:'customer',locationId:'shop',scheduledStart:'2026-11-18T17:00:00Z',status:'CHECKED_IN',localArrivalOrder:2,lines:[{assignedUserId:'staff'}]};
 s.tickets=[{...ticket,id:'earlier',scheduledStart:'2026-11-18T16:00:00Z'},ticket,{...ticket,id:'other shop',locationId:'elsewhere'}];
 assert.throws(()=>offlineReadRecords(s,url),/Open this Whiteboard/);
 s.lookups['/api/whiteboard?date=2026-11-18']={pushedIds:['later'],employees:[{id:'staff',displayName:'Abby'}]};
 const board=offlineReadRecords(s,url);
 assert.deepEqual(board.tickets.map(t=>t.id),['later','earlier']);
 assert.equal(board.tickets[0].arrivalPriority,2);
 assert.equal(board.tickets[0].lines[0].assignedUser.displayName,'Abby');
});
test('offline message history uses only the prepared messaging view and filters by customer and campaign',()=>{
 const s=state(),url=new URL('https://test/api/communications?customerId=mine&campaigns=1');
 assert.throws(()=>offlineReadRecords(s,url),/not been prepared/);
 s.lookups['/api/communications']={communications:[{id:'one',customerId:'mine',isCampaign:true},{id:'two',customerId:'mine'},{id:'three',customerId:'other',isCampaign:true}]};
 assert.deepEqual(offlineReadRecords(s,url).communications.map(row=>row.id),['one']);
 const queued=projectOffline(s,command('message','/api/communications','POST',{channel:'SMS',customerId:'mine',body:'See you soon'}));
 assert.match(queued.message,/Queued/);
 assert.equal(offlineReadRecords(s,url).communications.length,1);
});

test('prepared Rebook history includes the owner for past and future visits at this shop',()=>{
 const s=state();s.customers=[{id:'owner',firstName:'Philip',lastName:'Test'}];
 const row={customerId:'owner',locationId:'shop',scheduledStart:'2020-01-01T12:00:00Z'};
 s.tickets=[{...row,id:'past'},{...row,id:'future',scheduledStart:'2090-01-01T12:00:00Z'},{...row,id:'elsewhere',locationId:'other'}];
 const {tickets}=offlineReadRecords(s,new URL('https://test/api/tickets/upcoming?customerId=owner'));
 assert.deepEqual(tickets.map(t=>t.id),['past','future']);
 assert.deepEqual(tickets[0].customer,{firstName:'Philip',lastName:'Test'});
});

test('saving Daisy’s VIP assessment updates the device profile and preserves her other details',()=>{
 const s=state();
 s.customers.push({id:'owner',pets:[{id:'daisy',customerId:'owner',name:'Daisy',careFlags:{gentle:true}}]});
 const edit=vipAssessment=>projectOffline(s,command('assessment','/api/pets','PATCH',{id:'daisy',customerId:'owner',vipAssessmentOnly:true,vipAssessment}));
 edit('ELIGIBLE');
 const pet=offlineReadRecords(s,new URL('https://test/api/customers/owner')).customer.pets[0];
 assert.equal(pet.vipEligible,true);
 assert.equal(pet.name,'Daisy');
 assert.deepEqual(pet.careFlags,{gentle:true,vipDoNotOffer:false});
 assert.throws(()=>edit('DO_NOT_OFFER'),/reason/);
 assert.equal(s.customers[0].pets[0].vipEligible,true);
});

test('Tickets keeps new server visits and drafts while a different visit awaits sync',()=>{
 const {mergeTicketRows}=require('../src/lib/live-ticket-rows.ts');
 const live=[{id:'1096'},{id:'1097'},{id:'draft',status:'DRAFT'},{id:'edited',order:9},{id:'moved'}];
 const pending=[{id:'edited',notes:'local'},{id:'moved',scheduledStart:'tomorrow'},{id:'new'}];
 const bases=new Map([['edited',{id:'edited'}],['moved',{scheduledStart:'today'}]]);
 const rows=mergeTicketRows(live,[pending[0],pending[2],{id:'stale'}],pending,bases,row=>row.id==='edited'?{...row,notes:'local'}:row);
 assert.deepEqual(rows,[...live.slice(0,3),{id:'edited',order:9,notes:'local'},{id:'new'}]);
});

test('legacy saved report restricts both comparison periods after staff login',()=>{
 const s=state(),url=new URL('https://example.test/api/reports?compare=true');
 const commissions=[{id:'employee',amountCents:100},{id:'other',amountCents:200}];
 s.lookups[url.pathname+url.search]={commissions,previous:{commissions}};
 s.employee.role='BACK';
 const result=offlineReadRecords(s,url);
 assert.deepEqual(result.commissions,[commissions[0]]);
 assert.deepEqual(result.previous.commissions,[commissions[0]]);
 s.employee.role='MANAGER';
 assert.equal(offlineReadRecords(s,url).commissions.length,2);
});

test('offline checkout recomputes stale ticket totals and respects discounts, credit and prior balance once',()=>{
 const s=state();
 s.customers=[{id:'family',balanceCents:0,pets:[]}];
 const ticket={id:'visit',customerId:'family',totalCents:1809,salesTaxCents:809,lines:[{quantity:2,unitPriceCents:4900,discountCents:0,totalCents:9800}]};
 s.tickets=[ticket];
 const read=()=>offlineReadRecords(s,new URL('https://test/api/tickets/checkout?ticketId=visit'));
 assert.equal(read().dueCents,10609);
 ticket.lines[0].discountCents=500;
 ticket.tipCents=300;ticket.accountCreditCents=400;ticket.payments=[{amount:10}];
 s.customers[0].balanceCents=600;
 assert.equal(read().dueCents,9609);
 ticket.lines.push({description:'Customer Account Balance',totalCents:600});
 assert.equal(read().dueCents,9609);
 assert.equal(ticket.totalCents,1809);
});

test('two-dog checkout ignores stale header before and after a repeat-visit discount and package restoration',()=>{
 const s=state();
 s.customers=[{id:'family',balanceCents:0,pets:[]}];
 const lines=[3066,3066,3068,0,2666,2666,2668].map((unitPriceCents,i)=>({
   petId:i<4?'first':'second',quantity:1,unitPriceCents,discountCents:0,totalCents:unitPriceCents
 }));
 const ticket={id:'multi',customerId:'family',status:'CHECKED_IN',totalCents:3419,salesTaxCents:1419,lines};
 s.tickets=[ticket];
 const read=()=>offlineReadRecords(s,new URL('https://test/api/tickets/checkout?ticketId=multi'));
 assert.equal(read().dueCents,18619);
 [533,533,534].forEach((discountCents,i)=>{
   lines[i+4].discountCents=discountCents;
   lines[i+4].totalCents-=discountCents;
 });
 ticket.totalCents=3287;
 ticket.salesTaxCents=1287;
 assert.equal(read().subtotalCents,15600);
 assert.equal(read().dueCents,16887);
 ticket.lines=lines.slice(0,4);
 ticket.salesTaxCents=759;
 assert.equal(read().dueCents,9959);
 ticket.lines=lines;
 ticket.salesTaxCents=1287;
 assert.equal(read().dueCents,16887);
});

test('offline usual haircut records the first selection time and only copies this dog’s history',()=>{
 const s=state(),note={id:'current',petId:'a',revision:1,usual:false,usualAt:null,instructions:{body:'Short'}};
 s.notes.push(note,{id:'other',petId:'b',instructions:{body:'Other'}},{id:'past',petId:'a',instructions:{body:'Long'}});
 const edit=(data,offset=0)=>{const c=command('edit','/api/grooming-notes','PATCH',{id:note.id,instructions:note.instructions,...data});c.createdAt+=offset;return projectOffline(s,c)};
 assert.throws(()=>edit({sourceId:'other'}),/this dog/);
 assert.throws(()=>edit({sourceId:'missing'}),/this dog/);
 assert.equal(note.revision,1);
 edit({usual:true,sourceId:'past'});
 assert.equal(note.instructions.body,'Long');
 assert.equal(note.usualAt,'2026-11-18T08:00:00.000Z');
 edit({usual:true},1000);
 assert.equal(note.usualAt,'2026-11-18T08:00:00.000Z');
 edit({usual:false},2000);
 assert.equal(note.usualAt,null);
 edit({usual:true},3000);
 assert.equal(note.usualAt,'2026-11-18T08:00:03.000Z');
});

test('booking defaults prefer the usual haircut per dog, otherwise the last eligible visit',()=>{
 const s=state();
 s.customers.push({id:'owner',pets:[{id:'a'},{id:'b'}]});
 for(const [i,status] of ['CLOSED','CLOSED','CANCELLED','NO_SHOW','CONFIRMED'].entries()){
   const ticketId='t'+i,appointmentAt=i===4?'2099-01-01T12:00:00Z':'2020-01-0'+(i+1)+'T12:00:00Z';
   s.tickets.push({id:ticketId,status,customerId:'owner',scheduledStart:appointmentAt});
   for(const petId of ['a','b'])s.notes.push({id:petId+i,ticketId,appointmentAt,customerId:'owner',petId,
     instructions:{body:petId+i},usual:i>=2||(petId==='a'&&i===0),usualAt:appointmentAt});
 }
 const defaults=offlineReadRecords(s,new URL('https://test/api/grooming-notes?customerId=owner')).defaults;
 assert.equal(defaults.a.body,'a0');
 assert.equal(defaults.b.body,'b1');
 defaults.b.body='edited';
 assert.equal(s.notes.find(n=>n.id==='b1').instructions.body,'b1');
});

require('./load-ts.cjs');
const test=require('node:test'),assert=require('node:assert/strict');
const {ticketListRows,ticketSearchText}=require('../src/lib/ticket-list.ts');
const {appointmentDetailValue}=require('../src/lib/appointment-display.ts');
const {appointmentStyle}=require('../src/lib/calendar-presentation.ts');
test('Tickets displays unfinished drafts alongside saved appointments and searches both pet formats',()=>{
 const rows=ticketListRows([{id:'unfinished',orderNumber:612,status:'DRAFT'},{id:'older',orderNumber:619,pets:[{name:'Oreo'},null],lines:[null]},{id:'saved',orderNumber:620,customer:{firstName:'Ethan'},pets:[{pet:{name:'Astro'}}],lines:[{description:'Full Wash'}]}]);
 assert.deepEqual(rows.map(ticketSearchText),['612','619 oreo','620 ethan astro full wash']);
 assert.deepEqual(rows.map(t=>appointmentDetailValue(t,'pet.name')),['Appointment','Oreo','Astro']);
 for(const row of rows)assert.ok(appointmentStyle(row));
});

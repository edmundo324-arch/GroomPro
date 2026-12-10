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
test('draft restoration retires late ticket and checkout responses and clears earlier errors',()=>{
 const source=require('node:fs').readFileSync('src/components/pos-ticket-record.tsx','utf8');
 const start=source.indexOf('if(row){',source.indexOf('/api/pos-drafts?id='));
 const restore=source.slice(start,source.indexOf('draftRef.current=row;',start));
 assert.ok(start>0);
 for(const sequence of ['loadSequence','checkoutSequence'])assert.ok(restore.includes('++'+sequence+'.current'));
 assert.ok(restore.includes("setReadError('')")&&restore.includes("setBillingStatus('')"));
 assert.match(source,/if\(\[401,403,404\].*sequence===loadSequence.current/);
});

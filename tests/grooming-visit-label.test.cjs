require('./load-ts.cjs');
const test=require('node:test'),assert=require('node:assert/strict');
const {visitLabel}=require('../src/lib/grooming-visit-label.ts');
test('same-day visits use shop time even across UTC midnight',()=>{
 const label=appointmentAt=>visitLabel({appointmentAt,visitZone:'America/Chicago'});
 assert.match(label('2026-12-09T15:00:00Z'),/12.9.2026.*9:00 AM/);
 assert.match(label('2026-12-10T01:00:00Z'),/12.9.2026.*7:00 PM/);
});
test('preserve imported dates without inventing appointment times',()=>{
 assert.equal(visitLabel({imported:true,sourceDate:'Sep 16, 2026'}),'Sep 16, 2026');
 assert.equal(visitLabel({}),'Unscheduled');
 assert.doesNotThrow(()=>visitLabel({appointmentAt:'2026-12-10T01:00:00Z',visitZone:'Invalid'}));
});

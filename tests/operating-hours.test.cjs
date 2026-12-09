const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),vm=require('node:vm');const exp={};vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/lib/operating-hours.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{exports:exp,Date,Intl});const{hoursError,defaultHours,localToInstant,parseHours}=exp;
test('Chicago hours accept starts before closing even if the visit runs later',()=>{const h=defaultHours(),at=v=>localToInstant('2026-09-17T'+v,'America/Chicago'),check=(v,n)=>hoursError(at(v),n,h,'America/Chicago');assert.equal(check('08:30',30),null);assert.equal(check('16:30',30),null);assert.match(check('03:00',30),/08:30/);assert.ok(check('08:29',30));assert.equal(check('16:31',30),null);assert.ok(check('17:00',30));h[4].closed=true;assert.match(check('09:00',30),/closed/)});
test('time conversion uses location timezone across daylight saving and rejects nonexistent times',()=>{assert.equal(localToInstant('2026-09-17T08:30','America/Chicago').toISOString(),'2026-09-17T13:30:00.000Z');assert.equal(localToInstant('2026-12-17T08:30','America/Chicago').toISOString(),'2026-12-17T14:30:00.000Z');assert.throws(()=>localToInstant('2026-03-08T02:30','America/Chicago'),/does not exist/)});
test('invalid hours cannot silently disable the guard',()=>{assert.throws(()=>parseHours([]));const h=defaultHours();h[0].close='08:00';assert.throws(()=>parseHours(h));});


test('contact in the ready minute keeps seconds without rounding a previous minute forward',()=>{
 const contact=value=>exp.pickupContactInstant('2026-12-09T'+value,'America/Chicago','2026-12-09T14:37:42.513Z').toISOString();
 assert.equal(contact('08:37'),'2026-12-09T14:37:42.513Z');
 assert.equal(contact('08:36'),'2026-12-09T14:36:00.000Z');
 assert.equal(contact('08:38'),'2026-12-09T14:38:00.000Z');
});

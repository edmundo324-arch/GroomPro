const test=require('node:test'),assert=require('node:assert/strict');require('./load-ts.cjs');
const {emptyClock,applyClock,clockTotals}=require('../src/lib/time-clock.ts');
const at=h=>'2026-11-18T'+h+':00.000Z';
const action=(state,type,time,id='shift')=>applyClock(state,{action:type,revision:state.revision},at(time),id,'shop');
test('clock-in, breaks and clock-out record elapsed time without inventing pay rules',()=>{
 let s=action(emptyClock(),'IN','08:00');s=action(s,'BREAK_START','10:00');s=action(s,'BREAK_END','10:15');s=action(s,'OUT','12:00');
 assert.deepEqual(clockTotals(s.shifts[0]),{elapsedMinutes:240,breakMinutes:15,minutesExcludingBreaks:225});assert.equal(s.revision,4);
});
test('duplicate clock-in and stale device revisions cannot add another shift',()=>{
 const s=action(emptyClock(),'IN','08:00');assert.throws(()=>action(s,'IN','08:01'),/already clocked/);
 assert.throws(()=>applyClock(s,{action:'IN',revision:0},at('08:00'),'another','shop'),/record changed/);assert.equal(s.shifts.length,1);
});
test('clocking out during a break closes the break and records offline involvement',()=>{
 let s=action(emptyClock(),'IN','08:00');s=action(s,'BREAK_START','10:00');s=applyClock(s,{action:'OUT',revision:s.revision},at('10:30'),'id','shop',true);
 assert.equal(s.shifts[0].breaks[0].end,at('10:30'));assert.equal(s.shifts[0].recordedOffline,true);assert.equal(clockTotals(s.shifts[0]).breakMinutes,30);
});
test('corrections require a reason and cannot overlap shifts or move work into the future',()=>{
 let s=action(emptyClock(),'IN','08:00');s=action(s,'OUT','09:00');s=action(s,'IN','10:00','second');s=action(s,'OUT','11:00');
 const correction={action:'CORRECT',revision:s.revision,shiftId:'shift',start:at('08:00'),end:at('10:30'),breaks:[],reason:'Correct entry'};
 assert.throws(()=>applyClock(s,correction,at('12:00'),'id','shop'),/overlaps/);
 assert.throws(()=>applyClock(s,{...correction,end:at('09:30'),reason:''},at('12:00'),'id','shop'),/reason/);
 assert.throws(()=>applyClock(s,{...correction,start:at('13:00'),end:at('14:00')},at('12:00'),'id','shop'),/future/);
 const fixed=applyClock(s,{...correction,end:at('09:30')},at('12:00'),'id','shop');assert.equal(fixed.shifts[0].end,at('09:30'));assert.equal(s.shifts[0].end,at('09:00'));
});
test('break boundaries remain inside the recorded shift',()=>{
 let s=action(emptyClock(),'IN','08:00');s=action(s,'OUT','10:00');
 assert.throws(()=>applyClock(s,{action:'CORRECT',revision:s.revision,shiftId:'shift',start:at('08:00'),end:at('10:00'),breaks:[{start:at('09:30'),end:at('10:30')}],reason:'Check'},at('12:00'),'id','shop'),/beyond/);
});

test('date shortcuts use shop dates and Monday to Sunday across year boundaries',()=>{
 const {dateRangeShortcut}=require('../src/lib/date-range-shortcuts.ts');
 assert.deepEqual(dateRangeShortcut('Last Week','2026-01-04'),{from:'2025-12-22',through:'2025-12-28'});
 assert.deepEqual(dateRangeShortcut('Yesterday','2026-01-01'),{from:'2025-12-31',through:'2025-12-31'});
 assert.deepEqual(dateRangeShortcut('Tomorrow','2026-01-31'),{from:'2026-02-01',through:'2026-02-01'});
});

test('short breaks retain seconds and net time across multiple punches',()=>{
 const {clockDuration}=require('../src/lib/time-clock.ts');
 const iso=s=>'2026-12-09T'+s+'Z';
 const t=clockTotals({start:iso('10:14:43'),end:iso('10:19:33'),breaks:[{start:iso('10:18:04'),end:iso('10:19:14')}]});
 assert.equal(clockDuration(t.elapsedMinutes),'4 min 50 sec');
 assert.equal(clockDuration(t.breakMinutes),'1 min 10 sec');
 assert.equal(clockDuration(t.minutesExcludingBreaks),'3 min 40 sec');
 assert.equal(clockDuration(59.9999),'1 hr');
 assert.equal(clockDuration(0),'0 sec');
});

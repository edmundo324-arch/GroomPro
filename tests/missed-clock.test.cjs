require('./load-ts.cjs');
const test=require('node:test'),assert=require('node:assert/strict');
const {endForDay}=require('../src/lib/shift-end.ts');
const {closeForgotten,shiftNeedsReview,missedWarning,clockTotals}=require('../src/lib/time-clock.ts');
const zone='America/Chicago',at=t=>'2026-12-09T'+t+':00-06:00';
const card=()=>({id:'shift',locationId:'shop',start:at('08:30'),scheduledEnd:at('17:00'),breaks:[{start:at('12:00'),end:at('12:30')}]});
test('actual clock-out up to and including ten hours wins, then scheduled end is provisional',()=>{
 const s=card();
 assert.equal(closeForgotten(s,at('18:30')),false);
 assert.equal(shiftNeedsReview({...s,end:at('18:30')},zone),false);
 assert.equal(closeForgotten(s,at('19:00')),true);
 assert.equal(s.end,at('17:00'));
 assert.equal(clockTotals(s).minutesExcludingBreaks,480);
 assert.equal(shiftNeedsReview(s,zone),true);
 assert.match(missedWarning(s,zone),/Wednesday, December 9, 2026.*5:00 PM/);
 assert.equal(closeForgotten(s,at('20:00')),false);
});
test('a later scheduled end protects a shift longer than ten hours',()=>{
 const s={...card(),scheduledEnd:at('20:00')};
 assert.equal(closeForgotten(s,at('19:00')),false);
 assert.equal(closeForgotten(s,at('20:01')),true);
 assert.equal(s.end,at('20:00'));
});
test('shop date exceptions supersede weekly hours and a day off is not a scheduled shift',()=>{
 const weekly=[{startTime:'08:30',endTime:'17:00'}];
 assert.equal(endForDay(at('08:30'),zone,weekly),'2026-12-09T23:00:00.000Z');
 assert.equal(endForDay(at('08:30'),zone,weekly,{startTime:'08:30',endTime:'16:00'}),'2026-12-09T22:00:00.000Z');
 assert.equal(endForDay(at('08:30'),zone,weekly,{dayOff:true}),undefined);
});
test('an open break is capped and out-of-shift breaks do not produce negative hours',()=>{
 const s=card();s.breaks.push({start:at('16:55')});
 closeForgotten(s,at('19:00'));assert.equal(clockTotals(s).breakMinutes,35);
});

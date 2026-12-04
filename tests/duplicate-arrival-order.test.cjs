require('./load-ts.cjs');
const test=require('node:test'),assert=require('node:assert/strict');
const {repeatedArrivals,arrivalDay,arrivalScope}=require('../src/lib/arrival-order.ts');
test('separate tickets keep unique arrival numbers even when two older pairs collide',()=>{
 const tickets=[1,2,3,2,4,3].map((arrivalPriority,i)=>({id:String(i),orderNumber:200+i,arrivalPriority,checkedInAt:new Date(1000*i)}));
 const fixes=repeatedArrivals([...tickets].reverse());
 assert.deepEqual(fixes,[{id:'3',arrivalPriority:5},{id:'5',arrivalPriority:6}]);
 for(const fix of fixes)Object.assign(tickets.find(t=>t.id===fix.id),fix);
 assert.deepEqual(repeatedArrivals(tickets),[]);
});
test('walk-in arrivals and booked arrivals use the same shop day across daylight saving',()=>{
 const day=arrivalDay(new Date('2026-11-01T17:00:00Z'),'America/Chicago');
 assert.equal(day.lt-day.gte,25*3600000);
 assert.deepEqual(arrivalScope('shop','branch',day),{tenantId:'shop',locationId:'branch',OR:[{scheduledStart:day},{scheduledStart:null,checkedInAt:day}]});
});

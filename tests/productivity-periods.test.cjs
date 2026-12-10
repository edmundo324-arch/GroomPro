require('./load-ts.cjs');const test=require('node:test'),assert=require('node:assert/strict');const {productivityPeriods,productivityScheduledMinutes}=require('../src/lib/productivity-periods.ts');
const zone='America/Chicago';
test('mixed dates split at shop midnight, including all of today in planned hours',()=>{const start=new Date('2026-11-19T06:00:00Z'),end=new Date('2026-11-22T06:00:00Z'),asOf=new Date('2026-11-20T22:00:00Z'),p=productivityPeriods(start,end,asOf,zone);assert.equal(p.past.end.toISOString(),'2026-11-20T06:00:00.000Z');assert.equal(p.planned.start.toISOString(),'2026-11-20T06:00:00.000Z');assert.equal(productivityPeriods(start,new Date('2026-11-20T06:00:00Z'),asOf,zone).planned,null);assert.equal(productivityPeriods(new Date('2026-11-21T06:00:00Z'),end,asOf,zone).past,null);});
test('scheduled hours union overlapping shifts and respect shop/day overrides',()=>{const employee=[{id:'a'}],shift={userId:'a',locationId:'shop',dayOfWeek:5,startTime:'08:00',endTime:'16:00'},start=new Date('2026-11-20T06:00:00Z'),end=new Date('2026-11-21T06:00:00Z');const calc=(shifts,overrides=[])=>productivityScheduledMinutes(employee,shifts,overrides,'shop',start,end,zone)[0];assert.equal(calc([shift,{...shift,startTime:'12:00',endTime:'17:00'}]).minutes,540);assert.equal(calc([shift],[{resourceKind:'employee',resourceId:'a',date:'2026-11-20',dayOff:true,locationId:'shop'}]).minutes,0);assert.equal(calc([shift],[{resourceKind:'employee',resourceId:'a',date:'2026-11-20',dayOff:false,locationId:'other',startTime:'09:00',endTime:'10:00'}]).minutes,0);assert.equal(calc([{...shift,locationId:null}]).unassignedShopShifts,1);});
test('schedule duration uses actual timezone elapsed time and reports nonexistent clock times',()=>{const shift={userId:'a',locationId:'shop',dayOfWeek:0,startTime:'01:00',endTime:'04:00'},start=new Date('2026-03-08T06:00:00Z'),end=new Date('2026-03-09T05:00:00Z');const r=productivityScheduledMinutes([{id:'a'}],[shift,{...shift,startTime:'02:30',endTime:'03:30'}],[],'shop',start,end,zone)[0];assert.equal(r.minutes,120);assert.equal(r.invalidShifts,1);});

test('Dec 9 active schedule excludes inactive recurring hours and overrides without removing historical staff',()=>{
 const staff=Array.from({length:9},(_,i)=>({id:String(i),active:i<5}));
 const shifts=staff.map(e=>({userId:e.id,locationId:'shop',dayOfWeek:3,startTime:'08:30',endTime:'17:00',active:true}));
 const overrides=[{resourceKind:'employee',resourceId:'8',date:'2026-12-09',dayOff:false,locationId:'shop',startTime:'08:30',endTime:'17:00'}];
 const rows=productivityScheduledMinutes(staff,shifts,overrides,'shop',new Date('2026-12-09T06:00Z'),new Date('2026-12-10T06:00Z'),zone);
 assert.deepEqual(rows.map(r=>r.userId),['0','1','2','3','4']);
 assert.equal(rows.reduce((sum,r)=>sum+r.minutes,0),42.5*60);
 assert.equal(staff.length,9);
});

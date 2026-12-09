require('./load-ts.cjs');
const test=require('node:test'),assert=require('node:assert/strict');
const {scheduledCards,seedScheduledTimecards}=require('../scripts/report-sample-timecards.ts');
const {clockTotals}=require('../src/lib/time-clock.ts');
const shop={id:'shop',timezone:'America/Chicago'};
const weekly=Array.from({length:7},(_,dayOfWeek)=>({id:'w'+dayOfWeek,userId:'a',dayOfWeek,startTime:'08:30',endTime:'17:00'}));
const run=(existing=[],changes=[],hours=weekly)=>scheduledCards('a',existing,hours,changes,()=>shop);
test('inclusive shop days, DST, one half-hour lunch and no duplicate punches',()=>{
 const {added}=run();
 assert.equal(added.length,84);
 assert.equal(added[0].start,'2026-09-16T13:30:00.000Z');
 assert.equal(added.at(-1).end,'2026-12-08T23:00:00.000Z');
 assert.equal(added.at(-1).breaks[0].start,'2026-12-08T18:30:00.000Z');
 assert.ok(added.every(s=>s.reportTest&&clockTotals(s).minutesExcludingBreaks===480&&clockTotals(s).breakMinutes===30));
 assert.equal(run(added).added.length,0);
});
test('date overrides, days off, open and overnight punches, split shifts',()=>{
 const existing=[{start:'2026-09-16T04:00Z',end:'2026-09-16T06:00Z'},{start:'2026-09-19T22:00Z'}];
 const changes=[{date:'2026-09-17',dayOff:true},{date:'2026-09-18',startTime:'10:00',endTime:'14:00'}];
 const result=run(existing,changes,[]);
 assert.equal(result.added.length,1);
 assert.equal(clockTotals(result.added[0]).minutesExcludingBreaks,210);
 assert.equal(run(existing,changes).added.length,1);
 const split=run([],[],[{...weekly[0],endTime:'11:30'},{...weekly[0],startTime:'12:30'}]);
 assert.equal(split.added.length,24);
 assert.equal(split.added.flatMap(s=>s.breaks).length,12);
});
test('worker preserves existing time, increments revision once, skips unscheduled employees and restarts',async()=>{
 const punch={id:'original',start:'2026-09-16T14:00Z',end:'2026-09-16T16:00Z',breaks:[],locationId:'shop'};
 const records=new Map([['TIME_CLOCK:a',{revision:9,shifts:[punch]}]]);
 const tx={$queryRaw:async()=>weekly,location:{findMany:async()=>[shop]},user:{findMany:async()=>[{id:'a'},{id:'b'}]},scheduleOverride:{findMany:async()=>[]},
 tenantSetting:{findMany:async()=>[],findUnique:async({where})=>{const value=records.get(where.tenantId_settingKey.settingKey);return value?{value}:null},
 upsert:async({create})=>records.set(create.settingKey,create.value),create:async({data})=>records.set(data.settingKey,data.value)}};
 const db={$transaction:fn=>fn(tx)};
 assert.equal((await seedScheduledTimecards(db,'fixture')).shifts,83);
 assert.equal(await seedScheduledTimecards(db,'fixture'),undefined);
 assert.equal(records.get('TIME_CLOCK:a').revision,10);
 assert.deepEqual(records.get('TIME_CLOCK:a').shifts[0],punch);
 assert.ok(!records.has('TIME_CLOCK:b'));
});

test('reports flag simulated attendance and count a single lunch',()=>{
 const {employeeReport}=require('../src/lib/employee-report.ts');
 const {productivityRows}=require('../src/lib/report-calculations.ts');
 const employees=[{id:'a',firstName:'Sample',lastName:'Person'}],start=new Date('2026-09-16T05:00Z'),end=new Date('2026-09-17T05:00Z');
 const work=employeeReport(employees,[],new Map([['a',{shifts:run().added}]]),'shop',start,end,end);
 const [r]=work.rows;
 assert.equal(r.minutesExcludingBreaks,480);
 assert.equal(r.breakMinutes,30);
 assert.match(r.name,/scheduled test hours/);
 const [p]=productivityRows(employees,[],[{userId:r.id,minutes:r.minutesExcludingBreaks,reportTest:r.reportTest}],start,end,true).rows;
 assert.equal(p.name,r.name);
 assert.equal(p.availableMinutes,480);
});

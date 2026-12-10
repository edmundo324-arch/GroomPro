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

test('a ticket needing review cannot prevent scheduled hours or hide either failure',async()=>{
 const {runReportUpdates}=require('../scripts/report-sample-updates.ts');
 const calls=[];
 const assignments=async()=>{calls.push('tickets');throw Error('review');};
 await assert.rejects(runReportUpdates(assignments,async()=>{calls.push('clock');return {shifts:1}}),/report sample assignments: review/);
 assert.deepEqual(calls,['tickets','clock']);
 await assert.rejects(runReportUpdates(assignments,async()=>{throw Error('unavailable')}),/assignments: review .*scheduled test timecards: unavailable/);
});

const {lateCoverage}=require('../scripts/report-sample-timecards.ts');
test('late report work extends a single test shift once, including across UTC midnight',()=>{
 const start=new Date('2026-11-21T22:30:00Z');
 const clock={revision:3,shifts:run().added};
 const result=lateCoverage(clock,'a',shop,start,160);
 assert.equal(result.extraMinutes,130);
 assert.equal(result.until,'2026-11-22T01:10:00.000Z');
 const extended=result.value.shifts.find(s=>s.testScheduledEnd);
 assert.equal(clockTotals(extended).breakMinutes,30);
 assert.equal(clockTotals(extended).minutesExcludingBreaks,610);
 assert.equal(result.value.revision,4);
 assert.equal(lateCoverage(result.value,'a',shop,start,160).value,result.value);
 assert.equal(lateCoverage(result.value,'a',shop,start,100).extraMinutes,0);
 assert.equal(lateCoverage(result.value,'a',shop,start,180).extraMinutes,20);
 const {employeeReport}=require('../src/lib/employee-report.ts');
 const report=(from,to)=>employeeReport([{id:'a',firstName:'Test',lastName:'Worker'}],[],new Map([['a',result.value]]),'shop',new Date(from),new Date(to),new Date(to),new Map(),[],shop.timezone).rows[0];
 const day=report('2026-11-21T06:00Z','2026-11-22T06:00Z');
 assert.equal(day.testOvertimeMinutes,130);
 assert.equal(day.minutesExcludingBreaks,610);
 assert.match(day.name,/2.17 hr test overtime included/);
 assert.equal(report('2026-11-22T00:00Z','2026-11-22T06:00Z').testOvertimeMinutes,70);
});
test('late report coverage never extends a real, corrected, conflicting or off-duty shift',()=>{
 const start=new Date('2026-11-21T22:30Z');
 const s=run().added.find(x=>x.id.includes('2026-11-21'));
 const extend=(shifts,date=start)=>lateCoverage({revision:1,shifts},'a',shop,date,160);
 for(const patch of [{reportTest:false},{testCorrected:true},{locationId:'other'},{end:undefined},{id:'real'}])assert.equal(extend([{...s,...patch}]),undefined);
 assert.equal(extend([]),undefined);
 assert.equal(extend([s,{...s,id:'other',start:'2026-11-22T00:00Z',end:undefined}]),undefined);
 assert.equal(extend([s],new Date('2026-11-21T23:30Z')),undefined);
 assert.equal(extend([s],new Date('2026-12-09T22:30Z')),undefined);
});

test('an occupied schedule with zero generated shifts stays retryable, including old zero-result markers',async()=>{
 const marker='REPORT_SAMPLE_CLOCK_20261209_V1';
 const punch={id:'real',start:'2026-09-15T14:00Z',breaks:[],locationId:'shop'};
 const records=new Map([['TIME_CLOCK:a',{revision:5,shifts:[punch]}]]);
 const team=[{id:'a'}];
 const tx={$queryRaw:async()=>[...weekly,...weekly.map(w=>({...w,userId:'b'}))],
  location:{findMany:async()=>[shop]},user:{findMany:async()=>team},scheduleOverride:{findMany:async()=>[]},
  tenantSetting:{findMany:async()=>[],findUnique:async({where})=>{
   const value=records.get(where.tenantId_settingKey.settingKey);return value?{value}:null;
  },upsert:async({create})=>records.set(create.settingKey,create.value),
  update:async({where,data})=>records.set(where.tenantId_settingKey.settingKey,data.value),
  create:async()=>assert.fail('should not mark zero generated shifts complete')}};
 const runSeed=()=>seedScheduledTimecards({$transaction:fn=>fn(tx)},'fixture');
 const zero=await runSeed();
 assert.equal(zero.occupied,84);
 assert.equal(records.has(marker),false);
 records.set(marker,zero);
 team.push({id:'b'});
 assert.equal((await runSeed()).shifts,84);
 assert.equal(records.get(marker).shifts,84);
 assert.equal(await runSeed(),undefined);
 assert.deepEqual(records.get('TIME_CLOCK:a'),{revision:5,shifts:[punch]});
 assert.equal(records.get('TIME_CLOCK:b').shifts.length,84);
});

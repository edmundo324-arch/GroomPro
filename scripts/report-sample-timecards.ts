import type {PrismaClient} from '@prisma/client';
import {employeeLocationContext} from '../src/lib/employee-shift-location';
import {localToInstant,zonedParts} from '../src/lib/operating-hours';
import {emptyClock,type ClockShift,type ClockState} from '../src/lib/time-clock';

const first='2026-09-16', last='2026-12-08', marker='REPORT_SAMPLE_CLOCK_20261209_V1';
type Weekly={id:string;userId:string;dayOfWeek:number;startTime:string;endTime:string};
type Exception={date:string;dayOff:boolean;startTime:string|null;endTime:string|null};
type Store={id:string;timezone:string};

export function scheduledCards(userId:string, existing:ClockShift[], weekly:Weekly[], exceptions:Exception[],
 resolve:(date:string,shiftId?:string)=>Store|undefined){
 const added:ClockShift[]=[];
 let occupied=0,skipped=0;
 for(let ms=Date.parse(first);ms<=Date.parse(last);ms+=86400000){
  const day=new Date(ms),date=day.toISOString().slice(0,10);
  const override=exceptions.find(o=>o.date===date);
  if(override?.dayOff)continue;
  const hours=override?[{...override,id:undefined}]:weekly.filter(w=>Number(w.dayOfWeek)===day.getUTCDay());
  if(!hours.length)continue;
  const shifts:ClockShift[]=[];
  let recorded=false;
  for(const h of hours){
   const location=resolve(date,h.id);
   if(!location||!h.startTime||!h.endTime||h.startTime>=h.endTime)break;
   const zone=location.timezone;
   const midnight=+localToInstant(date+'T00:00',zone);
   const tomorrow=+localToInstant(new Date(ms+86400000).toISOString().slice(0,10)+'T00:00',zone);
   if(existing.some(s=>Date.parse(s.start)<tomorrow&&(!s.end||Date.parse(s.end)>midnight||Date.parse(s.start)>=midnight))){
    recorded=true;break;
   }
   shifts.push({id:'report-'+userId+'-'+date+'-'+h.startTime,start:localToInstant(date+'T'+h.startTime,zone).toISOString(),
    end:localToInstant(date+'T'+h.endTime,zone).toISOString(),breaks:[],locationId:location.id,reportTest:true});
  }
  if(recorded){occupied++;continue}
  shifts.sort((a,b)=>a.start.localeCompare(b.start));
  if(shifts.length!==hours.length||shifts.some((s,i)=>i>0&&s.start<shifts[i-1].end!)){skipped++;continue}
  const duration=(s:ClockShift)=>Date.parse(s.end!)-Date.parse(s.start);
  const longest=shifts.reduce((a,b)=>duration(a)>=duration(b)?a:b);
  const lunch=30*60000;
  if(duration(longest)<=lunch){skipped++;continue}
  const start=Date.parse(longest.start)+Math.floor((duration(longest)-lunch)/120000)*60000;
  longest.breaks.push({start:new Date(start).toISOString(),end:new Date(start+lunch).toISOString()});
  added.push(...shifts);
 }
 return {added,occupied,skipped};
}

// Called only after the hosted worker verifies the shop and its report-history marker.
export async function seedScheduledTimecards(db:PrismaClient,tenantId:string){
 return db.$transaction(async tx=>{
  await tx.$queryRaw`SELECT id FROM Tenant WHERE id=${tenantId} FOR UPDATE`;
  const setting=(settingKey:string)=>tx.tenantSetting.findUnique({where:{tenantId_settingKey:{tenantId,settingKey}}});
  const previous=await setting(marker);
  // Older runs marked an occupied day as success even if no test shifts were created.
  // Retry only explicit zero-result records for this exact date range.
  if(previous){
   const summary=previous.value as {first?:string;last?:string;shifts?:number}|null;
   if(summary?.first!==first||summary.last!==last||summary.shifts!==0)return;
  }
  const locations=await employeeLocationContext(tx,tenantId);
  const employees=await tx.user.findMany({where:{tenantId,active:true},select:{id:true,locationId:true}});
  const weekly=await tx.$queryRaw<Weekly[]>`SELECT id,userId,dayOfWeek,startTime,endTime FROM EmployeeSchedule WHERE tenantId=${tenantId} AND active=1`;
  const exceptions=await tx.scheduleOverride.findMany({where:{tenantId,resourceKind:'employee',date:{gte:first,lte:last}}});
  const totals={first,last,employees:0,shifts:0,occupied:0,skipped:0};
  for(const e of employees){
   const settingKey='TIME_CLOCK:'+e.id;
   const row=await setting(settingKey);
   const state=row?row.value as unknown as ClockState:emptyClock();
   if(!Number.isInteger(state?.revision)||!Array.isArray(state.shifts)||state.shifts.some(s=>!Number.isFinite(Date.parse(s.start))||(s.end&&!Number.isFinite(Date.parse(s.end)))))throw Error('Review existing time records before creating sample shifts.');
   const result=scheduledCards(e.id,state.shifts,weekly.filter(w=>w.userId===e.id),exceptions.filter(o=>o.resourceId===e.id),(date,id)=>{
    const shop=id?locations.shift(id,e.locationId):locations.date(e.id,date,e.locationId);
    return locations.locations.find((l:Store)=>l.id===shop);
   });
   totals.occupied+=result.occupied;
   totals.skipped+=result.skipped;
   if(!result.added.length)continue;
   const value={...state,revision:state.revision+1,shifts:[...state.shifts,...result.added].sort((a,b)=>Date.parse(a.start)-Date.parse(b.start))};
   await tx.tenantSetting.upsert({where:{tenantId_settingKey:{tenantId,settingKey}},create:{tenantId,settingKey,value},update:{value}});
   totals.employees++;
   totals.shifts+=result.added.length;
  }
  if(totals.shifts){
   if(previous)await tx.tenantSetting.update({where:{tenantId_settingKey:{tenantId,settingKey:marker}},data:{value:totals}});
   else await tx.tenantSetting.create({data:{tenantId,settingKey:marker,value:totals}});
  }
  return totals;
 },{timeout:60000});
}

// Only the original closed sample batch may request coverage. Never change
// recurring hours, real punches, manager corrections, days off or other shops.
export function lateCoverage(clock:ClockState,userId:string,shop:Store,start:Date,minutes:number){
 if(!Number.isSafeInteger(minutes)||minutes<=0||!Array.isArray(clock?.shifts)||!Number.isInteger(clock.revision))return;
 const end=new Date(+start+minutes*60000);
 const date=zonedParts(start,shop.timezone).date;
 if(date<first||date>last||zonedParts(end,shop.timezone).date!==date)return;
 const shift=clock.shifts.find(s=>s.reportTest&&!s.testCorrected&&s.locationId===shop.id&&
  s.id.startsWith('report-'+userId+'-'+date+'-')&&s.end&&Date.parse(s.start)<=+start&&Date.parse(s.testScheduledEnd||s.end)>+start);
 if(!shift?.end)return;
 const scheduledEnd=shift.testScheduledEnd||shift.end;
 if(Date.parse(scheduledEnd)>=+end||clock.shifts.some(s=>s!==shift&&Date.parse(s.start)<+end&&(!s.end||Date.parse(s.end)>+start)))return;
 const until=new Date(Math.max(Date.parse(shift.end),+end)).toISOString();
 const extraMinutes=(Date.parse(until)-Date.parse(shift.end))/60000;
 const value=extraMinutes?{...clock,revision:clock.revision+1,shifts:clock.shifts.map(s=>s===shift?{...s,testScheduledEnd:scheduledEnd,end:until}:s)}:clock;
 return {value,extraMinutes,scheduledEnd,until};
}

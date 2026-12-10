import {randomUUID} from 'node:crypto';
import {db} from './db';
import {resolveScheduledEnd} from './shift-end';
import {offDuty,closeForgotten,missedWarning,shiftNeedsReview,applyClock,emptyClock,type ClockState} from './time-clock';
import {offlineCreateId} from './offline-transaction';

async function expire(tx:any,tenantId:string,userId:string,state:ClockState,at:string){
 const shift=state.shifts.find(s=>!s.end);
 if(!shift||shift.reportTest||Date.parse(at)-Date.parse(shift.start)<=36000000)return false;
 if(!shift.scheduledEnd)shift.scheduledEnd=await resolveScheduledEnd(tx,tenantId,userId,shift);
 const previous=JSON.parse(JSON.stringify(shift));
 if(!closeForgotten(shift,at))return false;
 await tx.auditEntry.create({data:{tenantId,actorType:'SYSTEM',entityType:'USER',entityId:userId,action:'TIME_CLOCK_AUTO_OUT',summary:'Missed clock-out. Scheduled end used pending manager review.',details:{previous,provisional:shift,at}}});
 return true;
}

export async function sweepClocks(at=new Date().toISOString(),client=db){
 // Find candidate shifts. Recheck the clock under the same tenant lock as real punches.
 let after='';
 while(true){
 const rows=await client.tenantSetting.findMany({where:{settingKey:{startsWith:'TIME_CLOCK:'},id:{gt:after}},orderBy:{id:'asc'},take:50,select:{id:true,tenantId:true,settingKey:true,value:true}});
 if(!rows.length)break;
 after=rows[rows.length-1].id;
 for(const row of rows){
  const state=row.value as unknown as ClockState;
  if(!Array.isArray(state?.shifts)||!state.shifts.some(s=>!s.end&&Date.parse(at)-Date.parse(s.start)>36000000))continue;
  const {tenantId,settingKey}=row;
  try{await client.$transaction(async tx=>{
   await tx.$queryRaw`SELECT id FROM Tenant WHERE id=${tenantId} FOR UPDATE`;
   const where={tenantId_settingKey:{tenantId,settingKey}};
   const current=(await tx.tenantSetting.findUnique({where}))?.value as unknown as ClockState;
   if(current&&await expire(tx,tenantId,settingKey.slice(11),current,at)){
    current.revision++;
    await tx.tenantSetting.update({where,data:{value:current as any}});
   }
  })}catch{console.warn('Automatic clock-out deferred. Will retry on the next scheduler run.')}
 }
 if(rows.length<50)break;
 }
}

type ClockCommand = Omit<Parameters<typeof applyClock>[1],'revision'> & {revision?:number};
export async function saveTimeClock(tenantId:string,userId:string,actorUserId:string,locationId:string,b:ClockCommand,at:string,offline:boolean,quick=false){
 const key=(id:string)=>'TIME_CLOCK:'+id;
 return await db.$transaction(async tx=>{
   await tx.$queryRaw`SELECT id FROM Tenant WHERE id=${tenantId} FOR UPDATE`;
   const where={tenantId_settingKey:{tenantId,settingKey:key(userId)}},row=await tx.tenantSetting.findUnique({where}),previous=(row?.value as unknown as ClockState)||emptyClock();
   if(b.action==='IN')await expire(tx,tenantId,userId,previous,at);
   const active=previous.shifts.find(s=>!s.end);
   const shop=active?await tx.location.findFirst({where:{tenantId,id:active.locationId},select:{timezone:true}}):null;
   const needsReview=!!active&&shiftNeedsReview(active,shop?.timezone,at);
   if(needsReview&&b.action==='IN')throw Error('You are already clocked in from an earlier shift. Ask a manager to correct the missing clock-out in Schedule → Time clock before starting a new shift.');
   const clock=applyClock(previous,{...b,revision:quick ? previous.revision : b.revision!},at,offlineCreateId()||randomUUID(),locationId,offline);
   let warning='';
   if(b.action==='IN'){
    const shift=clock.shifts[clock.shifts.length-1];
    const end=await resolveScheduledEnd(tx,tenantId,userId,shift);
    if(!end)throw Error(offDuty);
    shift.scheduledEnd=end;
    const missed=clock.shifts.find(s=>s.autoClosedAt&&!s.warningShownAt);
    if(missed){
     const location=await tx.location.findFirst({where:{tenantId,id:missed.locationId},select:{timezone:true}});
     warning=missedWarning(missed,location?.timezone||'UTC');
     missed.warningShownAt=at;
    }
   }
   if(b.action==='OUT'&&active&&needsReview){
    // Keep the attempted late punch in the employee audit. Never lose the scheduled end.
    const closed=clock.shifts.find(s=>s.id===active.id)!;
    if(await expire(tx,tenantId,userId,previous,at))Object.assign(closed,active);
   }
   await tx.tenantSetting.upsert({where,create:{tenantId,settingKey:key(userId),value:clock as any},update:{value:clock as any}});
   await tx.auditEntry.create({data:{tenantId,actorType:'EMPLOYEE',actorUserId,entityType:'USER',entityId:userId,action:'TIME_CLOCK_'+b.action,summary:b.action==='CORRECT'?'Corrected employee time with a recorded reason.':'Recorded employee time.',details:{reason:String(b.reason||'').slice(0,2000),at,offline,previousRevision:previous.revision,...(b.action==='CORRECT'?{previous:previous.shifts.find(s=>s.id===b.shiftId),corrected:clock.shifts.find(s=>s.id===b.shiftId)}:{})}}});
   return {...clock,warning,needsReview:needsReview&&b.action!=='CORRECT'};
  });
}

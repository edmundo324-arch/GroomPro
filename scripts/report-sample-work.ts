import {runReportUpdates} from './report-sample-updates';
// CLOSED REPORT SAMPLE WORK STARTS HERE
import {resourceBlocked} from '../src/lib/calendar-blocks';
import type {ClockState} from '../src/lib/time-clock';
import {lateCoverage,seedScheduledTimecards} from './report-sample-timecards';
import {db as hostedDb} from '../src/lib/db';
import {saveShiftLocation,shiftLocationKey} from '../src/lib/employee-shift-location';
import {createHash,randomUUID} from 'node:crypto';
import {Prisma,PrismaClient} from '@prisma/client';
import {boardAssignmentRoles,boardLinesForDog,employeeCanHandleBoardRoles} from '../src/lib/whiteboard-roles';
import {employeeAvailable,syncActualGroomers} from '../src/lib/groomer-assignment';
import {workflowSettings} from '../src/lib/workflow-settings';
import {finalizeTicketCommissions} from '../src/lib/employee-compensation';
import {getServicePrice} from '../src/lib/pricing';
import {petServiceType,petServiceTypesKey} from '../src/lib/calendar-presentation';
import {expressionLine} from '../src/lib/board-display';
import {ticketSettledCents} from '../src/lib/ticket-settlement';

const original='REPORT_TEST_HISTORY_2026_12_07_V1';
const batch='REPORT_SAMPLE_WORK_20261208';
const rank=(key:string)=>createHash('sha256').update(batch+key).digest('hex');
export function sampleOutcomes(ids:string[]){
 const sorted=[...ids].sort((a,b)=>rank(a).localeCompare(rank(b)));
 const requested=Math.round(ids.length*.5),na=Math.round(requested*.1);
 const needed=Math.round((ids.length-requested)*.3),approved=Math.round(needed*.5);
 return new Map(sorted.map((id,i)=>[id,i<na?'NA':i<requested?'DONE':i<requested+approved?'APPROVED':i<requested+needed?'COURTESY':'NONE']));
}

// Fill missing recurring shifts from the shop's December 6–12 schedule.
const roster=[
 {names:['edmundo saenz'],days:[1,2,3,4,5]},
 {qualification:'Groom',names:['zagla saenz','zagla saens'],days:[1,2,3,5,6]},
 {qualification:'Groom',names:['abby','abby ensing'],days:[1,2,3,5,6]},
 {names:['zaglam','zagla maria saenz'],days:[1,2,4,5,6]},
 {qualification:'Groom',names:['kandance krueger','kandace krueger'],days:[1,3,4,5,6]},
 {qualification:'FFT',names:['hailey puly','hailey pulsey'],days:[1,2,3,4,5]},
 {names:['anton johnson'],days:[1,2,4,5,6]},
 {names:['q','que','q kirsten walker','q walker'],qualification:'FFT',optional:true,days:[1,2,4,5,6]},
];
async function prepareSampleShifts(db:PrismaClient,tenantId:string,locationIds:string[]){
 const key={tenantId,settingKey:batch+':SHIFTS_WITH_Q'};
 await db.$transaction(async tx=>{
  await tx.$queryRaw`SELECT id FROM Tenant WHERE id=${tenantId} FOR UPDATE`;
  if(await tx.tenantSetting.findUnique({where:{tenantId_settingKey:key}}))return;
  const staff=await tx.user.findMany({where:{tenantId,active:true}});
  for(const row of roster){
   const matches=staff.filter(u=>[row.optional?u.firstName:null,u.displayName,[u.firstName,u.lastName].filter(Boolean).join(' ')].some(n=>row.names.includes(n?.trim().toLowerCase()||'')));
   if(!matches.length&&row.optional)continue;
   if(matches.length!==1)throw Error('Review roster match for '+row.names[0]);
   const employee=matches[0],location=employee.locationId||(locationIds.length===1?locationIds[0]:null);
   if(!location)throw Error('Choose the shop for '+employee.firstName);
   if(row.optional)await tx.$executeRaw`UPDATE EmployeeSchedule SET active=0 WHERE tenantId=${tenantId} AND userId=${employee.id} AND dayOfWeek IN (0,3) AND active=1`;
   for(const day of row.days){
    const existing=await tx.$queryRaw<{id:string}[]>`SELECT id FROM EmployeeSchedule WHERE tenantId=${tenantId} AND userId=${employee.id} AND dayOfWeek=${day}`;
    if(existing.length)continue;
    const id=randomUUID();
    await tx.$executeRaw`INSERT INTO EmployeeSchedule(id,tenantId,userId,dayOfWeek,startTime,endTime,active) VALUES(${id},${tenantId},${employee.id},${day},'08:30','17:00',1)`;
    await saveShiftLocation(tx,tenantId,shiftLocationKey(id),location);
   }
  }
  await tx.tenantSetting.create({data:{...key,value:true}});
 });
}

// Update the same job-title choices that managers edit on the employee screen.
async function prepareQualifications(db:PrismaClient,tenantId:string){
 const key={tenantId,settingKey:batch+':EMPLOYEE_SKILLS'};
 await db.$transaction(async tx=>{
  await tx.$queryRaw`SELECT id FROM Tenant WHERE id=${tenantId} FOR UPDATE`;
  if(await tx.tenantSetting.findUnique({where:{tenantId_settingKey:key}}))return;
  const employees=await tx.user.findMany({where:{tenantId,active:true}});
  for(const e of employees){
   const names=[e.displayName,[e.firstName,e.lastName].join(' ')].map(n=>n?.trim().toLowerCase());
   const row=roster.find(entry=>entry.names.some(name=>names.includes(name)));
   const qualification=row?.qualification||(e.firstName.trim().split(/\s+/)[0].toLowerCase()==='q'?'FFT':'');
   const titles=(e.jobTitle||'').split(',').map(t=>t.trim()).filter(t=>t&&!/^(prep(aration)?|bath(er|ing)?|dry(er|ing)?|(master )?groom(er|ing)?|fft)$/i.test(t));
   const jobTitle=[...titles,'Prep','Bath',...(qualification==='Groom'?['FFT','Groom']:qualification?['FFT']:[])].join(', ');
   if(jobTitle!==e.jobTitle)await tx.user.update({where:{id:e.id},data:{jobTitle}});
  }
  await tx.tenantSetting.create({data:{...key,value:true}});
 });
}
export async function repairSampleWork(db:PrismaClient,tenantId:string){
 const complete={tenantId,settingKey:batch+':ROSTER_V2'};

 const audit=await db.auditEntry.findMany({where:{tenantId,actorType:'SYSTEM',action:'CLOSE',details:{path:'$.batch',equals:original}},select:{entityId:true}});
 if(!audit.length)return;
 await prepareQualifications(db,tenantId);
 const finished=await db.tenantSetting.findUnique({where:{tenantId_settingKey:complete}});
 if(finished&&await db.tenantSetting.findUnique({where:{tenantId_settingKey:{tenantId,settingKey:batch+':SHIFTS_WITH_Q'}}}))return;
 const tickets=await db.ticket.findMany({where:{tenantId,id:{in:audit.map(e=>e.entityId)},status:'CLOSED'},include:{pets:true,lines:true},orderBy:{closedAt:'asc'}});
 await prepareSampleShifts(db,tenantId,[...new Set(tickets.map(t=>t.locationId))]);
 if(finished)return;
 const dogs=tickets.flatMap(t=>t.pets.filter(p=>t.lines.some(l=>l.petId===p.petId&&l.packageId&&l.role==='BATH')).map(p=>p.id));
 const outcomes=sampleOutcomes(dogs);
 const settings=await workflowSettings(tenantId);
 const employees=await db.user.findMany({where:{tenantId,active:true},select:{id:true,firstName:true,lastName:true,displayName:true,role:true,jobTitle:true,locationId:true}});
 const catalog=await db.service.findMany({where:{tenantId,active:true,name:{contains:'Anal'}}});
 let service=catalog.find(s=>s.name.toLowerCase()==='anal gland expression g')||catalog.find(s=>s.name.toLowerCase()==='anal expression g')||catalog.find(s=>s.name.toLowerCase()==='anal gland expression added to a groom')||catalog.find(s=>s.name.toLowerCase()==='anal gland expression');
 if(!service){
  service=await db.$transaction(async tx=>{
   await tx.$queryRaw`SELECT id FROM Tenant WHERE id=${tenantId} FOR UPDATE`;
   return await tx.service.findFirst({where:{tenantId,active:true,name:'Anal Gland Expression G'}})||await tx.service.create({data:{tenantId,name:'Anal Gland Expression G',priceCents:1600,workflowRole:'ADD_ON'}});
  });
 }
 const expression=service;
 const prefix=batch+':ROSTER_V2:';
 const done=await db.tenantSetting.findMany({where:{tenantId,settingKey:{startsWith:prefix}},select:{settingKey:true}});
 const completed=new Set(done.map(row=>row.settingKey));
 const remaining=tickets.filter(t=>!completed.has(prefix+t.id));
 // Restrict the exception to the outstanding December 9 report repair, including retries.
 const allowLate=remaining.length>0&&remaining.length<=18&&completed.size>0;
 if(allowLate){
  const cards=await seedScheduledTimecards(db,tenantId);
  if(cards)console.log('Rubber Doggies scheduled test timecards:',cards);
 }
 const shops=await db.location.findMany({where:{tenantId},select:{id:true,timezone:true}});
 const availability=new Map<string,boolean>();
 const review:string[]=[];
 for(const ticket of remaining){
  const key={tenantId,settingKey:batch+':ROSTER_V2:'+ticket.id};
  if(await db.tenantSetting.findUnique({where:{tenantId_settingKey:key}}))continue;
  await db.$transaction(async tx=>{
   if(allowLate)await tx.$queryRaw`SELECT id FROM Tenant WHERE id=${tenantId} FOR UPDATE`;
   await tx.$queryRaw`SELECT id FROM Ticket WHERE id=${ticket.id} AND tenantId=${tenantId} FOR UPDATE`;
   if(await tx.tenantSetting.findUnique({where:{tenantId_settingKey:key}}))return;
   const t=await tx.ticket.findUniqueOrThrow({where:{id:ticket.id},include:{lines:true,pets:true,payments:true}});
   if(t.status!=='CLOSED'||!t.closedAt||!t.scheduledStart||ticketSettledCents(t)!==t.totalCents)throw Error('Review settlement on report ticket '+t.orderNumber);
   const previousKey={tenantId,settingKey:batch+':'+ticket.id};
   const previous=await tx.tenantSetting.findUnique({where:{tenantId_settingKey:previousKey}});
   const types=await tx.tenantSetting.findUnique({where:{tenantId_settingKey:{tenantId,settingKey:petServiceTypesKey(t.id)}}});
   let added=0;
   const decisions:Prisma.InputJsonObject[]=[];
   for(const pet of t.pets){
    const outcome=outcomes.get(pet.id);
    if(!outcome)continue;
    let bather:string|undefined;
    for(const stage of settings.prepWithBather?['BATH','GROOM']:['PREP','BATH','GROOM']){
     const group=boardLinesForDog(t.lines,pet.petId,boardAssignmentRoles(stage,settings));
     if(!group.length)continue;
     const roles=group.map(l=>l.role);
     const qualified=employees.filter(e=>(!e.locationId||e.locationId===t.locationId)&&employeeCanHandleBoardRoles(e.jobTitle,roles,petServiceType({...t,petServiceTypes:types?.value},pet.petId)));
     const available=[];
     for(const employee of qualified){
      const k=[employee.id,t.locationId,+t.scheduledStart,t.durationMin].join(':');
      if(!availability.has(k))availability.set(k,await employeeAvailable(tenantId,employee.id,t.locationId,t.scheduledStart,t.durationMin));
      if(availability.get(k))available.push(employee);
     }
     const candidates=[...available];
     const extensions=new Map<string,NonNullable<ReturnType<typeof lateCoverage>>>();
     const shop=shops.find(l=>l.id===t.locationId);
     if(!available.length&&allowLate&&shop){
      for(const employee of qualified){
       const row=await tx.tenantSetting.findUnique({where:{tenantId_settingKey:{tenantId,settingKey:'TIME_CLOCK:'+employee.id}}});
       const coverage=row&&lateCoverage(row.value as unknown as ClockState,employee.id,shop,t.scheduledStart,t.durationMin);
       if(!coverage||!await employeeAvailable(tenantId,employee.id,t.locationId,t.scheduledStart,1)||
         await resourceBlocked(tenantId,t.locationId,'employee',employee.id,t.scheduledStart,t.durationMin))continue;
       extensions.set(employee.id,coverage);
       candidates.push(employee);
      }
     }
     if(!candidates.length)throw Error('No qualified '+stage+' employee for report ticket '+t.orderNumber+
      (qualified.length?' (no available full shift, '+t.scheduledStart.toISOString()+', '+t.durationMin+' min)':' (check role and location)'));
     const assigned=candidates.find(e=>group.some(l=>l.assignedUserId===e.id))||candidates.sort((a,b)=>rank(pet.id+stage+a.id).localeCompare(rank(pet.id+stage+b.id)))[0];
     const extension=extensions.get(assigned.id);
     if(extension?.extraMinutes){
      await tx.tenantSetting.update({where:{tenantId_settingKey:{tenantId,settingKey:'TIME_CLOCK:'+assigned.id}},data:{value:extension.value}});
     }
     await tx.ticketLine.updateMany({where:{id:{in:group.map(l=>l.id)},ticketId:t.id},data:{assignedUserId:assigned.id,assignedAt:t.scheduledStart,assignmentUnavailable:false}});
     if(stage==='BATH')bather=assigned.id;
     decisions.push({petId:pet.petId,stage,employeeId:assigned.id,scheduled:available.length>0,...(extension?{testOvertimeMinutesAdded:extension.extraMinutes,scheduledEnd:extension.scheduledEnd,extendedUntil:extension.until}:{})});
    }
    if(previous){
     if(bather)await tx.ticketLine.updateMany({where:{ticketId:t.id,petId:pet.petId,sourceKey:{in:['WHITEBOARD_ANAL_FREE','REPORT_SAMPLE_ANAL']}},data:{assignedUserId:bather}});
     continue;
    }
    if(outcome==='NONE')continue;
    if(pet.analSituation||t.lines.some(l=>l.petId===pet.petId&&expressionLine(l)))throw Error('Existing expression record on report ticket '+t.orderNumber);
    const service=expression;
    const price=await getServicePrice(tenantId,t.locationId,service.id);
    if(!price)throw Error('Review the expression price for ticket '+t.orderNumber);
    const cents=['DONE','APPROVED'].includes(outcome)?price.finalPriceCents:0;
    const description=service.name+(outcome==='NA'?' · Not needed':outcome==='COURTESY'?' · Courtesy':'');
    await tx.ticketLine.create({data:{ticketId:t.id,petId:pet.petId,serviceId:service.id,role:'ADD_ON',lineType:'SERVICE',description,assignedUserId:bather,assignedAt:t.scheduledStart,unitPriceCents:cents,totalCents:cents,commissionPct:service.commissionPct,sortOrder:t.lines.length+decisions.length,sourceKey:['COURTESY','APPROVED'].includes(outcome)?'WHITEBOARD_ANAL_FREE':'REPORT_SAMPLE_ANAL'}});
    await tx.ticketPet.update({where:{id:pet.id},data:{analSituation:outcome==='NA'?'NOT_NEEDED':outcome==='DONE'?'DONE_REQUESTED':'DONE_NOT_REQUESTED'}});
    decisions.push({petId:pet.petId,outcome,cents});
    added+=cents;
   }
   await syncActualGroomers(tx,t.id);
   const tax= settings.posLayout.automaticNewTicketTax?Math.round(added*settings.posLayout.taxRatePct/100):0;
   if(added+tax){
    await tx.payment.create({data:{tenantId,ticketId:t.id,amount:((added+tax)/100).toFixed(2),paymentType:'CASH',externalId:'report-sample-expression:'+t.id,paidAt:t.closedAt}});
    await tx.ticket.update({where:{id:t.id},data:{salesTaxCents:{increment:tax},totalCents:{increment:added+tax}}});
   }
   await finalizeTicketCommissions(tx,tenantId,t.id,new Map(),t.closedAt);
   await tx.auditEntry.create({data:{tenantId,customerId:t.customerId,entityType:'TICKET',entityId:t.id,actorType:'SYSTEM',action:previous?'REPORT_SAMPLE_ROLE_REVIEW':'REPORT_SAMPLE_WORK',summary:'Simulated Whiteboard assignments and expression outcomes for reports.',details:{batch,decisions,added,tax}}});
   await tx.tenantSetting.create({data:{...key,value:true}});
  },{timeout:120000}).catch(error=>{
   const message=String(error.message);
   if(!/^(No qualified |Review settlement on report ticket |Existing expression record on report ticket |Review the expression price for ticket )/.test(message))throw error;
   review.push(message);
  });
 }
 if(review.length){
  // Keep exceptions retryable. Do not mark the assignment batch complete.
  for(const reason of review)console.warn('Report ticket review:',reason);
  return {reviewRequired:review.length};
 }
 await db.tenantSetting.upsert({where:{tenantId_settingKey:complete},create:{...complete,value:{tickets:tickets.length,dogs:dogs.length}},update:{}});
 return {tickets:tickets.length,dogs:dogs.length};
}
// CLOSED REPORT SAMPLE WORK ENDS HERE

export async function repairHostedSample(){
 const db=hostedDb;
 try{
  const shops=await db.tenant.findMany({where:{name:'Rubber Doggies Grooming'},select:{id:true},take:2});
  if(shops.length!==1){
   console.info('Rubber Doggies scheduled test timecards: skipped because '+(shops.length?'multiple shops matched.':'no matching shop was found.'));
   return;
  }
  const tenantId=shops[0].id;
  if(!await db.tenantSetting.findUnique({where:{tenantId_settingKey:{tenantId,settingKey:original}}})){
   console.info('Rubber Doggies scheduled test timecards: skipped because report-test history was not initialized.');
   return;
  }
  await runReportUpdates(()=>repairSampleWork(db,tenantId),()=>seedScheduledTimecards(db,tenantId));
 }finally{await db.$disconnect();}
}

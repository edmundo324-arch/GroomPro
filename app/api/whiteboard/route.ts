// WHITEBOARD DATA STARTS HERE
import {arrivalDay,arrivalScope,lockArrivalShop,repeatedArrivals} from '@/src/lib/arrival-order';
import {hidePlatformOwners,withRequestPolicy} from '@/src/lib/request-policy';
import {petServiceType,petServiceTypesKey} from '@/src/lib/calendar-presentation';
import {localToInstant} from '@/src/lib/operating-hours';
import {workflowSettings} from '@/src/lib/workflow-settings';
import {boardHandoffs,boardLinesForDog,handoffKey,waitingLabel,boardAssignmentRoles,employeeCanHandleBoardRoles} from '@/src/lib/whiteboard-roles';
import {boardAvailability,employeeAvailable,syncActualGroomers,reconcileEmployeeAssignments} from '@/src/lib/groomer-assignment';
import {requestLocation} from "@/src/lib/request-location";
import { NextRequest,NextResponse } from "next/server";import { db } from "@/src/lib/db";import { writeAudit } from "@/src/lib/audit";import { getActiveEmployeeSession } from "@/src/lib/employee-session";
const COOKIE="groompro_session";const tenantFrom=(r:NextRequest)=>r.headers.get("x-tenant-id")||r.cookies.get("groompro_tenant")?.value||process.env.GROOMPRO_DEV_TENANT_ID||"";async function dayBounds(v:string,tenantId:string,locationId:string){
 const businessDate=new Date(v+'T00:00:00Z');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(+businessDate)||businessDate.toISOString().slice(0,10)!==v)return {start:new Date(NaN),end:new Date(NaN),businessDate};
 const location=await db.location.findFirst({where:{tenantId,id:locationId},select:{timezone:true}});
 const zone=location?.timezone||'America/Chicago';
 const tomorrow=new Date(+businessDate+86400000).toISOString().slice(0,10);
 return {businessDate,zone,start:localToInstant(v+'T00:00',zone),end:localToInstant(tomorrow+'T00:00',zone)};
}
import {recoverPackageRoles} from '@/src/lib/recover-package-roles';
async function roleItems(tenantId:string,lines:{packageId:string|null;role:string}[]){
 const ids=[...new Set(lines.flatMap(l=>l.packageId&&l.role==='ADD_ON'?[l.packageId]:[]))];
 return ids.length?db.packageItem.findMany({where:{tenantId,packageId:{in:ids}},select:{packageId:true,serviceId:true,quantity:true,role:true}}):[];
}
const ticketInclude={customer:{select:{id:true,firstName:true,lastName:true}},pets:{include:{pet:{select:{id:true,name:true,breed:true}}}},lines:{orderBy:{sortOrder:"asc" as const},include:{service:{select:{code:true,name:true}},assignedUser:{select:{displayName:true,id:true,firstName:true,lastName:true}},pet:{select:{id:true,name:true}}}}};
async function handlePolicyGET(request:NextRequest){const tenantId=tenantFrom(request),locationId=await requestLocation(request,tenantId),dateValue=request.nextUrl.searchParams.get("date");if(!tenantId||!locationId||!dateValue)return NextResponse.json({error:"Tenant, location, and date are required."},{status:400});const{start,end,businessDate,zone}=await dayBounds(dateValue,tenantId,locationId);if(Number.isNaN(start.getTime()))return NextResponse.json({error:"Invalid Whiteboard date."},{status:400});await reconcileEmployeeAssignments(tenantId,{locationId,start,end});const snapshot=await db.whiteboardSnapshot.findUnique({where:{locationId_businessDate:{locationId,businessDate}},include:{items:{orderBy:{sequence:"asc"},include:{ticket:{include:ticketInclude}}}}});const pushedTickets=snapshot?snapshot.items.map(i=>i.ticket).filter(t=>t.scheduledStart&&t.scheduledStart>=start&&t.scheduledStart<end&&t.status!=="CANCELLED"):[];const pushedIds=new Set(pushedTickets.map(t=>t.id));const lateTickets=await db.ticket.findMany({where:{tenantId,locationId,scheduledStart:{gte:start,lt:end},status:{notIn:["CANCELLED"]},...(pushedIds.size?{id:{notIn:[...pushedIds]} }:{})},orderBy:[{scheduledStart:"asc"},{orderNumber:"asc"}],include:ticketInclude});const tickets=[...pushedTickets,...lateTickets];if(repeatedArrivals(tickets).length){
 const fixed=await db.$transaction(async tx=>{
  await lockArrivalShop(tx,tenantId,locationId);
  const where=arrivalScope(tenantId,locationId,{gte:start,lt:end});
  const live=await tx.ticket.findMany({where:{...where,arrivalPriority:{not:null}},select:{id:true,orderNumber:true,checkedInAt:true,arrivalPriority:true}});
  const changes=repeatedArrivals(live);
  for(const change of changes)await tx.ticket.update({where:{id:change.id},data:{arrivalPriority:change.arrivalPriority}});
  return new Map([...live,...changes].map(t=>[t.id,t.arrivalPriority]));
 });
 for(const t of tickets)t.arrivalPriority=fixed.get(t.id)??null;
}
const overrides=await db.tenantSetting.findMany({where:{tenantId,settingKey:{in:tickets.flatMap(t=>[petServiceTypesKey(t.id),handoffKey(t.id)])}},select:{settingKey:true,value:true}});
 const byTicket=new Map(overrides.map(row=>[row.settingKey,row.value]));
 const catalogRoles=await roleItems(tenantId,tickets.flatMap(t=>t.lines));
 const boardTickets=tickets.map(ticket=>{
   const source={...ticket,lines:['CLOSED','CANCELLED','NO_SHOW'].includes(ticket.status)?ticket.lines:recoverPackageRoles(ticket.lines,catalogRoles),petServiceTypes:byTicket.get(petServiceTypesKey(ticket.id))};
   return {...source,handoffs:byTicket.get(handoffKey(ticket.id)),pets:ticket.pets.map(p=>({...p,serviceType:petServiceType(source,p.petId)}))};
 });
 const employees=await db.user.findMany({where:{tenantId,...(await hidePlatformOwners(request,tenantId)?{role:{not:'PLATFORM_OWNER' as const}}:{}),active:true,OR:[{locationId},{locationId:null}]},orderBy:[{firstName:"asc"},{lastName:"asc"}],select:{id:true,displayName:true,firstName:true,lastName:true,role:true,jobTitle:true,active:true}});const unavailable=await boardAvailability(tenantId,locationId,boardTickets,employees.map(e=>e.id));const layout=await db.tenantSetting.findUnique({where:{tenantId_settingKey:{tenantId,settingKey:`WB_LAYOUT:${locationId}:${dateValue}`}}});return NextResponse.json({scope:{tenantId,locationId},timezone:zone,bathTeam:await workflowSettings(tenantId),layout:layout?.value||null,tickets:boardTickets.map(t=>({...t,unavailableEmployeeIds:unavailable.get(t.id)??[]})),snapshot:snapshot?{id:snapshot.id,snapshotAt:snapshot.snapshotAt,itemCount:snapshot.items.length}:null,employees})}
async function handlePolicyPOST(request:NextRequest){const tenantId=tenantFrom(request),locationId=await requestLocation(request,tenantId);if(!tenantId||!locationId)return NextResponse.json({error:"Tenant and location context are required."},{status:401});const sessionId=request.cookies.get(COOKIE)?.value||"",session=sessionId?await getActiveEmployeeSession(tenantId,sessionId):null;if(!session)return NextResponse.json({error:"Employee PIN is required before pushing the Whiteboard."},{status:401});let body:{date?:string};try{body=await request.json()}catch{return NextResponse.json({error:"Invalid request."},{status:400})}if(!body.date)return NextResponse.json({error:"A Whiteboard business date is required."},{status:400});const{start,end,businessDate}=await dayBounds(body.date,tenantId,locationId);if(Number.isNaN(start.getTime()))return NextResponse.json({error:"Invalid Whiteboard date."},{status:400});const tickets=await db.ticket.findMany({where:{tenantId,locationId,scheduledStart:{gte:start,lt:end},status:{notIn:["CANCELLED"]}},orderBy:[{scheduledStart:"asc"},{orderNumber:"asc"}],select:{id:true,orderNumber:true,scheduledStart:true}});const snapshot=await db.$transaction(async tx=>{const existing=await tx.whiteboardSnapshot.findUnique({where:{locationId_businessDate:{locationId,businessDate}}});if(existing){await tx.whiteboardSnapshotItem.deleteMany({where:{snapshotId:existing.id}});return tx.whiteboardSnapshot.update({where:{id:existing.id},data:{snapshotAt:new Date(),createdByUserId:session.user.id,items:{create:tickets.map((t,index)=>({ticketId:t.id,sequence:index+1,scheduledStartAtPush:t.scheduledStart}))}}})}return tx.whiteboardSnapshot.create({data:{tenantId,locationId,businessDate,createdByUserId:session.user.id,items:{create:tickets.map((t,index)=>({ticketId:t.id,sequence:index+1,scheduledStartAtPush:t.scheduledStart}))}}})});await writeAudit({tenantId,actorUserId:session.user.id,entityType:"TICKET",entityId:tickets[0]?.id||snapshot.id,action:"WHITEBOARD_PUSH",summary:`Prepared ${tickets.length} appointments for the Whiteboard for ${body.date}.`,details:{businessDate:body.date,ticketCount:tickets.length,snapshotId:snapshot.id,keepsScheduledGroomerOnTicketAndCalendar:true}});return NextResponse.json({snapshot,ticketCount:tickets.length})}
async function handlePolicyPATCH(request:NextRequest){const tenantId=tenantFrom(request),locationId=await requestLocation(request,tenantId);if(!tenantId||!locationId)return NextResponse.json({error:"Tenant and location context are required."},{status:401});const sessionId=request.cookies.get(COOKIE)?.value||"",session=sessionId?await getActiveEmployeeSession(tenantId,sessionId):null;if(!session)return NextResponse.json({error:"Employee PIN is required before changing the Whiteboard."},{status:401});let body:{ticketId?:string;action?:"PRIORITY"|"VIP"|"ANAL"|"ASSIGN";value?:number|string|null;petId?:string;lineId?:string;handoff?:string;lineRole?:"PREP"|"BATH"|"DRY"|"GROOM";userId?:string|null};try{body=await request.json()}catch{return NextResponse.json({error:"Invalid request."},{status:400})}if(!body.ticketId||!body.action)return NextResponse.json({error:"Ticket and Whiteboard action are required."},{status:400});const ticket=await db.ticket.findFirst({where:{id:body.ticketId,tenantId,locationId},include:{pets:true,lines:{include:{service:{select:{code:true,name:true}}}}}});if(!ticket)return NextResponse.json({error:"Ticket could not be found."},{status:404});if(["CLOSED","CANCELLED","NO_SHOW"].includes(ticket.status))return NextResponse.json({error:"This ticket is closed."},{status:409});if(body.action==="PRIORITY"){if(body.value!==null&&body.value!==undefined&&(!/^\d+$/.test(String(body.value))||Number(body.value)<1))return NextResponse.json({error:"Priority must be a positive whole number."},{status:400});const priority=body.value==null?null:Number(body.value);
 const updated=await db.$transaction(async tx=>{
  await lockArrivalShop(tx,tenantId,locationId);
  const live=await tx.ticket.findFirstOrThrow({where:{id:ticket.id,tenantId,locationId}});
  const shop=await tx.location.findUniqueOrThrow({where:{id:locationId},select:{timezone:true}});
  const day=arrivalDay(live.scheduledStart||live.checkedInAt||new Date(),shop.timezone||'America/Chicago');
  if(priority&&await tx.ticket.findFirst({where:{...arrivalScope(tenantId,locationId,day),arrivalPriority:priority,id:{not:live.id}},select:{id:true}}))return null;
  return tx.ticket.update({where:{id:live.id},data:{arrivalPriority:priority}});
 });
 if(!updated)return NextResponse.json({error:'Another ticket already has that arrival order for this day. Choose an unused number.'},{status:409});
 await writeAudit({tenantId,actorUserId:session.user.id,entityType:"TICKET",entityId:ticket.id,customerId:ticket.customerId,action:"WHITEBOARD_PRIORITY",summary:`Changed Whiteboard priority for order #${ticket.orderNumber}.`,details:{previous:ticket.arrivalPriority,next:updated.arrivalPriority,entryMethod:"EMPLOYEE_TOUCH_OR_FRONT_DESK"}});return NextResponse.json({ticket:updated})}if(body.action==="ASSIGN"){if(!body.petId||!ticket.pets.some(p=>p.petId===body.petId))return NextResponse.json({error:"A dog on this ticket must be selected."},{status:400});if(!body.lineRole||!["PREP","BATH","DRY","GROOM"].includes(body.lineRole))return NextResponse.json({error:"Workflow assignment role is required."},{status:400});const settings=await workflowSettings(tenantId);const assignmentRoles=boardAssignmentRoles(body.lineRole,settings);
const booked=ticket.lines.filter(l=>l.petId===body.petId);
const resolved=recoverPackageRoles(booked,await roleItems(tenantId,booked));
const group=boardLinesForDog(resolved,body.petId,assignmentRoles);
const repairs=resolved.filter((l,i)=>l.role!==booked[i].role&&group.some(g=>g.packageId===l.packageId&&g.packageGroupKey===l.packageGroupKey));
 if(!group.length||body.lineId&&!group.some(l=>l.id===body.lineId))return NextResponse.json({error:"Refresh this dog’s booked services."},{status:409});
 if(body.handoff!==undefined&&(!body.handoff||body.handoff!==waitingLabel(body.lineRole)||!boardHandoffs(settings.boardHandoffs)[body.handoff as "PAW"|"WAG"]?.enabled||body.userId))return NextResponse.json({error:"Choose a valid handoff."},{status:400});
 if(body.lineRole==="GROOM"&&!ticket.checkedInAt)return NextResponse.json({error:"Check this dog in before choosing Groomed By."},{status:409});
 if(body.userId){
 const employee=await db.user.findFirst({where:{id:body.userId,tenantId,active:true,OR:[{locationId},{locationId:null}]},select:{id:true,jobTitle:true}});
 const records=await db.tenantSetting.findMany({where:{tenantId,settingKey:{in:[petServiceTypesKey(ticket.id)]}}});
 const type=petServiceType({...ticket,petServiceTypes:records.find(r=>r.settingKey===petServiceTypesKey(ticket.id))?.value},body.petId);
 if(!employee||!employeeCanHandleBoardRoles(employee.jobTitle,group.map(l=>l.role),type))return NextResponse.json({error:"Choose a qualified employee for this step."},{status:409});
 }
 if(body.userId&&ticket.scheduledStart&&!await employeeAvailable(tenantId,body.userId,locationId,ticket.scheduledStart,ticket.durationMin))return NextResponse.json({error:'This employee is unavailable for this appointment.'},{status:409});const now=new Date();const updated=await db.$transaction(async tx=>{await tx.$queryRaw`SELECT id FROM Ticket WHERE id=${ticket.id} AND tenantId=${tenantId} FOR UPDATE`;const settingKey=handoffKey(ticket.id),where={tenantId_settingKey:{tenantId,settingKey}},slot=body.petId+':'+body.lineRole;
 const previous=await tx.tenantSetting.findUnique({where});const value={...(previous?.value as Record<string,string>||{})};
 if(body.handoff||value[slot]){
  if(body.handoff)value[slot]=body.handoff;else delete value[slot];
  await tx.tenantSetting.upsert({where,create:{tenantId,settingKey,value},update:{value}});
 }
 if(body.handoff)return {count:0};
 if(repairs.length){
  const live=await tx.ticket.findFirst({where:{id:ticket.id,tenantId,locationId},select:{status:true,lines:{where:{petId:body.petId}}}});
  if(!live||['CLOSED','CANCELLED','NO_SHOW'].includes(live.status))throw Error('This ticket is closed.');
  const items=await tx.packageItem.findMany({where:{tenantId,packageId:{in:repairs.map(l=>l.packageId!)}}});
  const current=recoverPackageRoles(live.lines,items);
  for(const line of repairs){
   if(!current.some(l=>l.id===line.id&&l.role===line.role&&l.serviceId===line.serviceId&&l.packageId===line.packageId&&l.packageGroupKey===line.packageGroupKey))throw Error('Package changed. Refresh Whiteboard.');
   await tx.ticketLine.update({where:{id:line.id,ticketId:ticket.id,role:'ADD_ON'},data:{role:line.role}});
  }
 }
 const changed=await tx.ticketLine.updateMany({where:{ticketId:ticket.id,id:{in:group.map(l=>l.id)}},data:{assignedUserId:body.userId||null,assignedAt:body.userId?now:null,assignmentUnavailable:false}});
 if(body.lineRole==='GROOM')await syncActualGroomers(tx,ticket.id);return changed});await writeAudit({tenantId,actorUserId:session.user.id,entityType:"TICKET",entityId:ticket.id,customerId:ticket.customerId,action:"WHITEBOARD_ASSIGN",summary:`Changed ${body.lineRole} assignment for order #${ticket.orderNumber}.`,details:{petId:body.petId,roles:assignmentRoles,recoveredRoles:body.handoff?[]:repairs.map(l=>({lineId:l.id,previous:"ADD_ON",role:l.role})),role:body.lineRole,previousUserId:group[0].assignedUserId,nextUserId:body.handoff?group[0].assignedUserId:body.userId||null,handoff:body.handoff||null,source:"WHITEBOARD"}});return NextResponse.json({line:updated})}if(!body.petId||!ticket.pets.some(p=>p.petId===body.petId))return NextResponse.json({error:"A dog on this ticket must be selected."},{status:400});const pet=ticket.pets.find(p=>p.petId===body.petId)!;if(body.action==="VIP"){const value=body.value as string;if(!["AVAILABLE","NOT_AVAILABLE","NEEDS_MORE_SESSIONS"].includes(value))return NextResponse.json({error:"Invalid VIP availability."},{status:400});const updated=await db.$transaction(async tx=>{await tx.$queryRaw`SELECT id FROM Pet WHERE id=${body.petId} AND tenantId=${tenantId} FOR UPDATE`;const memberships=await tx.$queryRaw<any[]>`SELECT id FROM Membership WHERE tenantId=${tenantId} AND petId=${body.petId} AND status IN ('ACTIVE','PAUSED','PAUSE_REQUESTED','CANCELLATION_REQUESTED') LIMIT 1`;const vipEligible=value==='AVAILABLE'&&!memberships.length;await tx.pet.updateMany({where:{id:body.petId,tenantId,customerId:ticket.customerId},data:{vipEligible}});return tx.ticketPet.update({where:{id:pet.id},data:{vipAvailability:value as any}})});await writeAudit({tenantId,actorUserId:session.user.id,entityType:"TICKET",entityId:ticket.id,customerId:ticket.customerId,action:"WHITEBOARD_VIP",summary:`Changed VIP availability for ${body.petId} on order #${ticket.orderNumber}.`,details:{petId:body.petId,previous:pet.vipAvailability,next:value,source:"WHITEBOARD"}});return NextResponse.json({ticketPet:updated})}if(body.action!=='ANAL')return NextResponse.json({error:'Unknown Whiteboard action.'},{status:400});
 try{const {recordAnalResult}=await import('@/src/lib/board-anal');await recordAnalResult(tenantId,locationId,ticket.id,pet.petId,session.user.id,body.value as import('@/src/lib/board-display').Outcome);return NextResponse.json({ok:true})}catch(e){return NextResponse.json({error:(e as Error).message},{status:409})}}


async function handlePolicyPUT(request:NextRequest){
 const tenantId=tenantFrom(request),locationId=await requestLocation(request,tenantId);
 if(!tenantId||!locationId)return NextResponse.json({error:'Business context required.'},{status:401});
 const session=await getActiveEmployeeSession(tenantId,request.cookies.get(COOKIE)?.value||'');
 if(!session)return NextResponse.json({error:'Employee PIN is required.'},{status:401});
 const body=await request.json().catch(()=>null);
 if(!body||!/^\d{4}-\d{2}-\d{2}$/.test(body.date)||!Array.isArray(body.slots)||body.slots.length>4600||body.slots.some((k:unknown)=>k!==null&&typeof k!=='string'))return NextResponse.json({error:'Invalid board arrangement.'},{status:400});
 const hidden=body.hidden||[];
 if(!Array.isArray(hidden)||hidden.length>4600||hidden.some((k:unknown)=>typeof k!=='string'))return NextResponse.json({error:'Invalid hidden rows.'},{status:400});
 const keys=body.slots.filter(Boolean) as string[];
 const allKeys=[...new Set([...keys,...hidden])] as string[];
 if(new Set(keys).size!==keys.length)return NextResponse.json({error:'An appointment row cannot appear twice.'},{status:400});
 const tickets=await db.ticket.findMany({where:{tenantId,locationId,id:{in:allKeys.map(k=>k.slice(0,k.lastIndexOf(':')))}},select:{id:true,status:true,scheduledStart:true,pets:{select:{petId:true}}}});
 const allowed=new Set(tickets.flatMap(t=>t.pets.map(p=>`${t.id}:${p.petId}`)));
 if(allKeys.some(k=>!allowed.has(k)))return NextResponse.json({error:'The arrangement contains an unavailable appointment.'},{status:400});
 const {start:boardStart,end:boardEnd}=await dayBounds(body.date,tenantId,locationId);
 const cannotHide=hidden.some((key:string)=>{const t=tickets.find(t=>key.startsWith(t.id+':'));return !t||!(['CLOSED','NO_SHOW','CANCELLED'].includes(t.status)||(t.scheduledStart&&(t.scheduledStart<boardStart||t.scheduledStart>=boardEnd)));});
 const settingKey=`WB_LAYOUT:${locationId}:${body.date}`;
 const result=await db.$transaction(async tx=>{
 await tx.$queryRaw`SELECT id FROM Tenant WHERE id=${tenantId} FOR UPDATE`;
 const old=await tx.tenantSetting.findUnique({where:{tenantId_settingKey:{tenantId,settingKey}}});
 const version=(old?.value as any)?.version||0;
 if(version!==(body.version||0))return null;
 const previousHidden=(old?.value as any)?.hidden||[];
 if(cannotHide&&hidden.some((key:string)=>!previousHidden.includes(key))){throw new Error('ERASE_NOT_ALLOWED');}
 const value={version:version+1,slots:body.slots,hidden};
 await tx.tenantSetting.upsert({where:{tenantId_settingKey:{tenantId,settingKey}},create:{tenantId,settingKey,value},update:{value}});return value;
 }).catch(error=>{if(error.message==='ERASE_NOT_ALLOWED')return 'ERASE_NOT_ALLOWED' as const;throw error});
 if(result==='ERASE_NOT_ALLOWED')return NextResponse.json({error:'Only checked-out, no-show, cancelled, or moved appointments can be erased.'},{status:409});
 if(!result)return NextResponse.json({error:'Another employee changed this board. Reloaded their arrangement; please drag again.'},{status:409});
 await writeAudit({tenantId,actorUserId:session.user.id,entityType:'TENANT',entityId:tenantId,action:'WHITEBOARD_LAYOUT',summary:`Arranged Whiteboard rows for ${body.date}.`,details:{locationId,date:body.date}});
 return NextResponse.json({layout:result});
}

export const GET=withRequestPolicy(handlePolicyGET, {feature:'WHITEBOARD'});
export const POST=withRequestPolicy(handlePolicyPOST, {feature:'WHITEBOARD'});
export const PATCH=withRequestPolicy(handlePolicyPATCH, {feature:'WHITEBOARD'});
export const PUT=withRequestPolicy(handlePolicyPUT, {feature:'WHITEBOARD'});
// WHITEBOARD DATA ENDS HERE

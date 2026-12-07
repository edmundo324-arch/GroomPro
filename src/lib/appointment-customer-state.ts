// APPOINTMENT CUSTOMER HISTORY STARTS HERE
import {attendanceKey,attendanceFor} from './customer-attendance';
import {cancellationKey} from './portal-requests';
import {Prisma} from '@prisma/client';
import {groomingSummary} from './grooming-notes-rules';
import {db} from './db';
import {workflowSettings} from './workflow-settings';
import {isRequestLine,petServiceTypesKey} from './calendar-presentation';
import {firstTicketMessageAt,pickupContacts,pickupContactAction,recordedPickupContact} from './pickup-call';
export async function customerStates(tenantId:string,tickets:any[]){
 if(!tickets.length)return tickets;
 const s=await workflowSettings(tenantId),customerIds=[...new Set<string>(tickets.map(t=>t.customerId).filter(Boolean))];
 const fallbackTime=Date.now();
 let earliest=Infinity,latest=-Infinity;
 for(const ticket of tickets){
  const time=+new Date(ticket.scheduledStart||ticket.createdAt||fallbackTime);
  earliest=Math.min(earliest,time);latest=Math.max(latest,time);
 }
 const oldest=new Date(earliest);oldest.setMonth(oldest.getMonth()-s.newCustomerMonths);
 const priorWindow={gte:oldest,lt:new Date(latest)};

 const [previous,communications,services,memberships,settings,grooming,contacts]=await Promise.all([
  db.ticket.findMany({where:{tenantId,customerId:{in:customerIds},status:'CLOSED',OR:[{scheduledStart:priorWindow},{scheduledStart:null,closedAt:priorWindow},{scheduledStart:null,closedAt:null,createdAt:priorWindow}],lines:{some:{lineType:'SERVICE',role:{in:['GROOM','BATH','PREP','DRY']}}}},select:{id:true,customerId:true,scheduledStart:true,closedAt:true,createdAt:true,lines:{where:{role:"GROOM"},take:1,select:{role:true}}},orderBy:{scheduledStart:'desc'}}),
  db.communication.findMany({where:{tenantId,ticketId:{in:tickets.map(t=>t.id)},direction:'OUTBOUND',deliveryStatus:{in:['SENT','DELIVERED']}},select:{ticketId:true,subject:true,sentAt:true,channel:true}}),
  db.service.findMany({where:{tenantId,id:{in:[...new Set<string>(tickets.flatMap(t=>(t.lines||[]).map((l:any)=>l.serviceId)).filter(Boolean))]}},select:{id:true,code:true,name:true,category:true,customFields:true}}),
  customerIds.length?db.$queryRaw<{customerId:string}[]>`SELECT DISTINCT customerId FROM Membership WHERE tenantId=${tenantId} AND customerId IN (${Prisma.join(customerIds)}) AND status IN ('ACTIVE','PAUSE_REQUESTED','CANCELLATION_REQUESTED')`:Promise.resolve([]),
  db.tenantSetting.findMany({where:{tenantId,settingKey:{in:tickets.flatMap(t=>[petServiceTypesKey(t.id),attendanceKey(t.id),cancellationKey(t.id)])}},select:{settingKey:true,value:true}}),
  db.groomingNote.findMany({where:{tenantId,ticketId:{in:tickets.map(t=>t.id)}},select:{ticketId:true,petId:true,instructions:true}}),
  db.auditEntry.findMany({where:{tenantId,entityType:'TICKET',entityId:{in:tickets.map(t=>t.id)},action:pickupContactAction},select:{entityId:true,details:true,occurredAt:true},orderBy:{occurredAt:'desc'}})
 ]);
 const visitsByCustomer=new Map<string,typeof previous>();
 const visitTime=(visit:typeof previous[number])=>+new Date(visit.scheduledStart||visit.closedAt||visit.createdAt);
 for(const visit of previous){
  const visits=visitsByCustomer.get(visit.customerId);
  if(visits)visits.push(visit);else visitsByCustomer.set(visit.customerId,[visit]);
 }
 for(const visits of visitsByCustomer.values())visits.sort((a,b)=>visitTime(b)-visitTime(a));
 const settingsByKey=new Map(settings.map(row=>[row.settingKey,row.value]));
 const groomingByPet=new Map(grooming.map(note=>[note.ticketId+':'+note.petId,note.instructions]));
 const serviceById=new Map(services.map(s=>[s.id,s]));
 const members=new Set(memberships.map(m=>m.customerId));
 const messagesByTicket=new Map<string,typeof communications>();
 for(const message of communications){
  if(!message.ticketId)continue;
  const list=messagesByTicket.get(message.ticketId);
  if(list)list.push(message);else messagesByTicket.set(message.ticketId,[message]);
 }
 const lastContactByTicket=new Map<string,Date>();
 for(const contact of contacts){
  if(!lastContactByTicket.has(contact.entityId)&&recordedPickupContact(contact))lastContactByTicket.set(contact.entityId,contact.occurredAt);
 }
 return tickets.map(t=>{
  const messages=messagesByTicket.get(t.id)||[], lastContact=lastContactByTicket.get(t.id);
  const anchor=new Date(t.scheduledStart||t.createdAt||fallbackTime),cutoff=new Date(anchor);cutoff.setMonth(cutoff.getMonth()-s.newCustomerMonths);
  const prior=visitsByCustomer.get(t.customerId)?.find(p=>p.id!==t.id&&visitTime(p)<+anchor&&visitTime(p)>=+cutoff);
  const lines=(t.lines||[]).map((l:any)=>{const service=serviceById.get(l.serviceId);return service?{...l,service:{...l.service,...service}}:l});
  const pets=t.pets?.map((entry:any)=>({...entry,pet:{...entry.pet,todaysGroomingNotes:groomingSummary(groomingByPet.get(t.id+':'+entry.pet?.id))}}));
  return {...t,customerAttendance:attendanceFor(settingsByKey.get(attendanceKey(t.id)),t.scheduledStart?new Date(t.scheduledStart):null),cancellationRequest:settingsByKey.get(cancellationKey(t.id))||null,...(pets?{pets}:{}),lines,petServiceTypes:settingsByKey.get(petServiceTypesKey(t.id))||{},hasVipMembership:members.has(t.customerId),isNewCustomer:!prior,previousServiceType:prior?.lines.some(l=>l.role==='GROOM')?'GR':'FW',hasBookedService:lines.some((l:any)=>l.lineType!=='PRODUCT'&&!isRequestLine(l)),firstMessageSentAt:firstTicketMessageAt(t.id,messages),...pickupContacts(t.id,t.pickupAt,messages),...(t.pickupAt&&lastContact&&+lastContact>=+new Date(t.pickupAt)?{readyContacted:true}:{})};
 });
}
// APPOINTMENT CUSTOMER HISTORY ENDS HERE

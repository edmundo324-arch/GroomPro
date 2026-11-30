import {startedPackage,rememberWork,restoreWork} from '@/src/lib/package-work';
import {enforceTicketArrivalLimit,readTicketArrivalReservations} from '@/src/lib/employee-arrival-validation';
import {attendanceDecisionDetails} from '@/src/lib/attendance-move';
import {offlineLineId} from '@/src/lib/offline-transaction';
import {ticketTiming} from '@/src/lib/line-time-store';
import {packageMembersForPet} from '@/src/lib/appointment-pets';
import {syncAppointmentPets} from '@/src/lib/appointment-pet-store';
import {withRequestPolicy} from '@/src/lib/request-policy';
import {approvedScheduling} from '@/src/lib/scheduling-authorization';
import {ensureGroomingNotes} from '@/src/lib/grooming-notes-store';
import {schedulingApproved,schedulingWarning,schedulingException,warningDetails} from '@/src/lib/scheduling-warning';
import {identifyPackageLines} from '@/src/lib/package-identification';
import {NextRequest,NextResponse} from 'next/server';
import {db} from '@/src/lib/db';
import {getActiveEmployeeSession} from '@/src/lib/employee-session';
import {resolveSaleLines} from '@/src/lib/pos-lines';
import {ticketDuration} from '@/src/lib/ticket-timing';
import {appointmentHoursError} from '@/src/lib/location-hours';
import {writeAudit} from '@/src/lib/audit';
async function handlePolicyPOST(r:NextRequest){
 const tenantId=r.headers.get('x-tenant-id')||process.env.GROOMPRO_DEV_TENANT_ID||'',sid=r.cookies.get('groompro_session')?.value;
 const session=tenantId&&sid?await getActiveEmployeeSession(tenantId,sid):null;if(!session)return NextResponse.json({error:'Employee PIN is required.'},{status:401});
 try{const b=await r.json();if(typeof b.present!=='boolean'||!b.packageId||!b.petId||!b.ticketId)throw Error('Ticket, dog, package and desired selection are required.');
 const result=await db.$transaction(async tx=>{await tx.$queryRaw`SELECT id FROM Tenant WHERE id=${tenantId} FOR UPDATE`;await tx.$queryRaw`SELECT id FROM Ticket WHERE id=${b.ticketId} AND tenantId=${tenantId} FOR UPDATE`;
 const ticket=await tx.ticket.findFirst({where:{id:b.ticketId,tenantId},include:{pets:true,lines:{orderBy:[{sortOrder:"asc"},{id:"asc"}],include:{service:true}}}});if(!ticket||['CLOSED','CANCELLED','NO_SHOW'].includes(ticket.status))throw Error('Choose an open ticket.');
 const previousArrivals=!ticket.checkedInAt?await readTicketArrivalReservations(tx,tenantId,ticket.id):undefined;
 const pet=await tx.pet.findFirst({where:{id:b.petId,tenantId,customerId:ticket.customerId,active:true}});if(!pet)throw Error('Choose a dog belonging to this customer.');
 const packages=await tx.package.findMany({where:{tenantId},include:{items:{include:{service:true}}}});ticket.lines=identifyPackageLines(ticket.lines,packages);
 const existing=packageMembersForPet(ticket.lines,b.petId,b.packageId);
 if(Boolean(existing.length)===b.present)return {changed:false};
 const workKey={tenantId,settingKey:`REMOVED_WORK:${ticket.id}:${pet.id}:${b.packageId}`};
 if(!b.present && startedPackage(ticket.checkedInAt,existing) && !b.confirmStarted)throw Error('Service has started. Confirm removal on the ticket.');
 if(!b.present){
  const value=rememberWork(existing);
  await tx.tenantSetting.upsert({where:{tenantId_settingKey:workKey},create:{...workKey,value},update:{value}});
 }
 const remaining=ticket.lines.filter(l=>!existing.some(e=>e.id===l.id));
 const addition=b.present?await resolveSaleLines(tx,tenantId,[{type:'PACKAGE',id:b.packageId,petId:b.petId}],[...new Set([...ticket.pets.map(p=>p.petId),pet.id])],ticket.locationId):{lines:[]};
 const prior=b.present?await tx.tenantSetting.findUnique({where:{tenantId_settingKey:workKey}}):null;
 const restored=prior&&Array.isArray(prior.value)?restoreWork(addition.lines,prior.value as ReturnType<typeof rememberWork>):addition.lines;
 if(prior)await tx.tenantSetting.delete({where:{tenantId_settingKey:workKey}});
 const durationMin=ticketDuration([...remaining,...addition.lines],ticket.timingMode);
 if(ticket.scheduledStart&&b.present){const error=await appointmentHoursError(tenantId,ticket.locationId,ticket.scheduledStart,durationMin);if(error&&!await approvedScheduling(r,error))throw schedulingException(error)}
 if(b.present)await tx.ticketPet.upsert({where:{ticketId_petId:{ticketId:ticket.id,petId:pet.id}},create:{ticketId:ticket.id,petId:pet.id},update:{}});
 if(b.present)await ensureGroomingNotes(tx,{...ticket,pets:[{petId:pet.id}]},session.user.id);
 if(!b.present)await tx.ticketLine.deleteMany({where:{ticketId:ticket.id,id:{in:existing.map(l=>l.id)}}});
 for(const [index,line] of restored.entries())await tx.ticketLine.create({data:{...line,id:offlineLineId(index),ticketId:ticket.id,sortOrder:remaining.length+line.sortOrder}});
 await syncAppointmentPets(tx,ticket,[...remaining,...addition.lines]);
 await tx.ticket.update({where:{id:ticket.id},data:await ticketTiming(tx,ticket,await tx.ticketLine.findMany({where:{ticketId:ticket.id},include:{service:true},orderBy:{sortOrder:'asc'}}),{request:r,userId:session.user.id})});if(previousArrivals!==undefined)await enforceTicketArrivalLimit(tx,tenantId,ticket.id,message=>approvedScheduling(r,message),previousArrivals);return{changed:true};});
 if(result.changed)await writeAudit({tenantId,actorUserId:session.user.id,entityType:'TICKET',entityId:b.ticketId,action:b.present?'ADD_PACKAGE':'REMOVE_PACKAGE',summary:b.present?'Added pet package.':'Removed pet package.',details:{petId:b.petId,packageId:b.packageId}});
 return NextResponse.json(result);
 }catch(e){return NextResponse.json({...warningDetails(e),...attendanceDecisionDetails(e),error:e instanceof Error?e.message:'Package could not update.'},{status:attendanceDecisionDetails(e).attendanceDecision||warningDetails(e).schedulingWarning?409:400})}
}

export const POST=withRequestPolicy(handlePolicyPOST, {feature:'TICKETS'});

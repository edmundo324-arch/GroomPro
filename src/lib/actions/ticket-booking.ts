import {arrivalDay,arrivalScope,lockArrivalShop} from '../arrival-order';
import {enforceTicketArrivalLimit,readTicketArrivalReservations} from '@/src/lib/employee-arrival-validation';
import {refreshRebookingDiscounts} from '@/src/lib/rebooking-discount-store';
import {vaccinationConcerns} from '@/src/lib/vaccination-policy';
import {queueInitialAttendanceRequest} from '@/src/lib/appointment-message-acceptance';
import {recordAttendanceMove,attendanceDecisionDetails} from '@/src/lib/attendance-move';
import {onlineStartAllowed} from '@/src/lib/online-booking-time';
import {createHash} from 'node:crypto';
import {portalAvailability,portalSelections,portalBookingError} from '@/src/lib/portal-availability';
import {petServiceTypesKey,serviceTypes} from '@/src/lib/calendar-presentation';
import {offlineCreateId,offlineLineId} from '@/src/lib/offline-transaction';
import {checkPlannedPackages,writePlannedPackages,readPlannedPackages} from '@/src/lib/planned-package-store';
import {zonedParts} from '@/src/lib/operating-hours';
import {readLineStarts,writeLineStarts} from '@/src/lib/line-time-store';
import {lineSchedule,scheduleBounds,lineTimeKey} from '@/src/lib/pet-scheduling';
import {approvedScheduling} from '@/src/lib/scheduling-authorization';
import {ensureGroomingNotes,moveGroomingNotes} from '@/src/lib/grooming-notes-store';
import {schedulingApproved,schedulingWarning,schedulingException,warningDetails} from '@/src/lib/scheduling-warning';
import {bookingAssetError} from '@/src/lib/booking-asset';
import {onlineBlockError,resourceBlocked} from '@/src/lib/calendar-blocks';
import {nextTicketNumber} from '@/src/lib/ticket-number';
import {employeeAvailable,reconcileEmployeeAssignments,syncActualGroomers} from '@/src/lib/groomer-assignment';
import {ticketDuration,timingMode} from '@/src/lib/ticket-timing';
import {workflowSettings} from '@/src/lib/workflow-settings';
import {resolveSaleLines} from "@/src/lib/pos-lines";
import { appointmentHoursError } from "@/src/lib/location-hours";
import { requestLocation } from "@/src/lib/request-location";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/src/lib/db";
import { writeAudit } from "@/src/lib/audit";
import { getActiveEmployeeSession } from "@/src/lib/employee-session";
import { checkCustomerBookingRules } from "@/src/lib/booking-rules";

const SESSION_COOKIE = "groompro_session";
function tenantFrom(request: NextRequest) { return request.headers.get("x-tenant-id") || process.env.GROOMPRO_DEV_TENANT_ID || ""; }
type TicketLineRole = "PREP" | "BATH" | "DRY" | "GROOM" | "ADD_ON" | "PRODUCT";
type LineInput = {packageId?:string;durationMin?:number; type: "SERVICE" | "PRODUCT" | "PACKAGE"; id: string; petId?: string; quantity?: number; role?: TicketLineRole; assignedUserId?: string; sortOrder?: number };
type PetDetailInput = { petId: string; weightLbs?: number | null; analSituation?: "DONE_REQUESTED" | "DONE_NOT_REQUESTED" | "NOT_NEEDED" | null; vipAvailability?: "AVAILABLE" | "NOT_AVAILABLE" | "NEEDS_MORE_SESSIONS" | null };

export async function POST(request: NextRequest) {return createTicket(request);}
export type PortalBookingContext={tenantId:string;locationId:string;customerId:string;selections:{petId:string;itemKey:string}[];resourceKey:string;requestId:string;durationMin:number;subtotalCents:number};
export async function createTicket(request:NextRequest,portal?:PortalBookingContext,giftCardOnly=false) {
  const tenantId = portal?.tenantId||tenantFrom(request);
  const locationId = portal?.locationId||await requestLocation(request, tenantId);
  if (!tenantId || !locationId) return NextResponse.json({ error: "Tenant and location context are required." }, { status: 401 });
  const sessionId = request.cookies.get(SESSION_COOKIE)?.value || "";
  const session = !portal&&sessionId ? await getActiveEmployeeSession(tenantId, sessionId) : null;
  if (!session&&!portal) return NextResponse.json({ error: "Employee PIN is required before creating a ticket." }, { status: 401 });
  let body: { petServiceTypes?:Record<string,string>; lineStartPositions?:{sortOrder:number;start:string}[]; plannedAssignments?:any[]; groomingNotesDraft?:Record<string,any>; bookingAssetId?:string|null; draftId?:string; tipCents?:number;salesTaxCents?:number;timingMode?:string;customerId?: string; petId?: string; petIds?: string[]; petDetails?: PetDetailInput[]; serviceId?: string; serviceIds?: string[]; lines?: LineInput[]; scheduledStart?: string; durationMin?: number; notes?: string; groomerId?: string; arrivalPriority?: number; bookingSource?: "STAFF"|"ONLINE"; onlineCategory?: "GROOMING"|"FULL_WASH"|"NAIL_GRINDING"|"SELFSERVICE"|"DAYCARE"|"BOARDING"; confirmRecentWarning?: boolean };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  if(body.bookingSource==='ONLINE'&&request.headers.get('x-groompro-scheduling-overrides'))return NextResponse.json({error:'Online booking cannot override scheduling restrictions.'},{status:403});
  if(portal&&(body.customerId!==portal.customerId||body.bookingSource!=='ONLINE'))return NextResponse.json({error:'Sign in to the correct customer profile.'},{status:403});
  // A retry of an already saved portal request must return that booking before
  // availability checks see the booking itself as a conflict. Recheck under the
  // tenant lock below as well, for simultaneous retries.
  const requestedPortalId=portal&&/^[0-9a-f-]{36}$/i.test(portal.requestId)?'portal_'+createHash('sha256').update(tenantId+':'+portal.customerId+':'+portal.requestId).digest('hex').slice(0,40):undefined;
  if(requestedPortalId){const existing=await db.ticket.findFirst({where:{id:requestedPortalId,tenantId,customerId:portal!.customerId}});if(existing)return NextResponse.json({ticket:existing,warnings:[]});}
  if (!body.customerId) return NextResponse.json({ error: "Customer is required." }, { status: 400 });
  if([body.tipCents,body.salesTaxCents].some(v=>v!==undefined&&(!Number.isInteger(v)||v<0||v>2147483647)))return NextResponse.json({error:"Invalid tax or tip."},{status:400});
  if (body.arrivalPriority !== undefined && (!Number.isInteger(body.arrivalPriority) || body.arrivalPriority < 1)) return NextResponse.json({ error: "Arrival priority must be a positive whole number." }, { status: 400 });
  const scheduledStart = body.scheduledStart?new Date(body.scheduledStart):null;
  if (scheduledStart&&Number.isNaN(scheduledStart.getTime())) return NextResponse.json({ error: "Invalid appointment time." }, { status: 400 });
  const petIds = [...new Set([...(body.petIds || []), ...(body.petId ? [body.petId] : []), ...(body.petDetails || []).map(p => p.petId)])];
  const lineInputs = body.lines?.length ? body.lines : (body.serviceId ? [{ type: "SERVICE" as const, id: body.serviceId, petId: body.petId }] : (body.serviceIds || []).map(id => ({ type: "SERVICE" as const, id, petId: body.petId })));
  if ((!petIds.length && lineInputs.some(l=>l.type!=="PRODUCT")) || (!lineInputs.length&&(!giftCardOnly||!!portal))) return NextResponse.json({ error: "At least one pet and one service or product are required." }, { status: 400 });
  const customer = await db.customer.findFirst({ where: { id: body.customerId, tenantId, active: true } });
  const pets = await db.pet.findMany({ where: { id: { in: petIds }, tenantId, customerId: body.customerId, active: true } });
  if (!customer || pets.length !== petIds.length) return NextResponse.json({ error: "Customer or pet could not be found." }, { status: 404 });
  let resolved;try{resolved=await resolveSaleLines(db,tenantId,lineInputs.map(l=>({...l,petId:l.petId||(l.type!=="PRODUCT"?petIds[0]:undefined)})),petIds,locationId)}catch(e){return NextResponse.json({...warningDetails(e),error:e instanceof Error?e.message:"Invalid items."},{status:400})}
  if(body.groomerId&&!await db.user.findFirst({where:{id:body.groomerId,tenantId,active:true}}))return NextResponse.json({error:"Selected groomer not found."},{status:400});
  let mode;try{mode=timingMode((await workflowSettings(tenantId)).timingMode)}catch(e){return NextResponse.json({...warningDetails(e),error:String(e)},{status:400})}const durationMin=ticketDuration(resolved.lines,mode);const groups=new Set<string>();for(const line of resolved.lines){if(line.packageId){const key=line.packageGroupKey+':'+line.serviceId;if(groups.has(key))return NextResponse.json({error:'This package service is already on the ticket.'},{status:400});groups.add(key)}}
  if(body.groomerId&&scheduledStart&&!await employeeAvailable(tenantId,body.groomerId,locationId,scheduledStart,durationMin))if(!await approvedScheduling(request,'Choose an available groomer or Assign later.'))return NextResponse.json(schedulingWarning('Choose an available groomer or Assign later.'),{status:409});
  if(scheduledStart)for(const userId of new Set(resolved.lines.map(l=>l.assignedUserId).filter((id):id is string=>!!id)))if(!await employeeAvailable(tenantId,userId,locationId,scheduledStart,durationMin))if(!await approvedScheduling(request,'This employee is unavailable for this appointment.'))return NextResponse.json(schedulingWarning('This employee is unavailable for this appointment.'),{status:409});
  const businessHours=scheduledStart?await appointmentHoursError(tenantId,locationId,scheduledStart,durationMin):null;
  if(businessHours)return NextResponse.json({error:businessHours},{status:409});
  const assetMessage=scheduledStart?await bookingAssetError(tenantId,locationId,body.bookingAssetId,scheduledStart,durationMin):null;if(assetMessage&&(assetMessage==='Booking asset is unavailable.'||!await approvedScheduling(request,assetMessage)))return NextResponse.json(assetMessage==='Booking asset is unavailable.'?{error:assetMessage}:schedulingWarning(assetMessage),{status:409});
  const source = body.bookingSource === "ONLINE" ? "ONLINE" : "STAFF";
  if(source === "ONLINE" && !scheduledStart) return NextResponse.json({error:"Online appointments require a scheduled date and time."},{status:400});
  if(source==='ONLINE'&&scheduledStart){const blocked=await onlineBlockError(tenantId,locationId,scheduledStart,durationMin,body.onlineCategory);if(blocked)return NextResponse.json({error:blocked},{status:409});}
  const rules = scheduledStart?await checkCustomerBookingRules(tenantId, customer.id, scheduledStart, durationMin,petIds):{hardOverlap:false,conflicts:[]};
  if (source === "ONLINE" && !portal && rules.hardOverlap) return NextResponse.json({ error: "This customer already has an appointment at this time. Online booking cannot double-book a customer.", conflicts: rules.conflicts }, { status: 409 });
  const customerWarnings = rules.conflicts;
  const nearby=customerWarnings.length?'Appointment spacing warning: '+customerWarnings.map(c=>c.message).join('\n'):'';
  if(source==='STAFF'&&nearby&&!await approvedScheduling(request,nearby))return NextResponse.json(schedulingWarning(nearby),{status:409});
  let planned:any[]=[];try{if(body.plannedAssignments?.length)planned=await checkPlannedPackages(tenantId,{locationId,scheduledStart,durationMin,pets:petIds.map(petId=>({petId})),lines:resolved.lines},body.plannedAssignments,await approvedScheduling(request,'Choose an available employee or Assign later.'))}catch(e){return NextResponse.json({...warningDetails(e),error:(e as Error).message},{status:409})}
  let orderNumber=0;
  const lines=resolved.lines.map((line,index)=>({...line,id:offlineLineId(index)}));
  const detailMap = new Map((body.petDetails || []).map(p => [p.petId, p]));
  let ticket;try{ticket = await db.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM Tenant WHERE id=${tenantId} FOR UPDATE`;
    if(body.arrivalPriority!=null){
      await lockArrivalShop(tx,tenantId,locationId);
      const shop=await tx.location.findUniqueOrThrow({where:{id:locationId},select:{timezone:true}});
      const day=arrivalDay(scheduledStart||new Date(),shop.timezone||'America/Chicago');
      if(await tx.ticket.findFirst({where:{...arrivalScope(tenantId,locationId,day),arrivalPriority:body.arrivalPriority},select:{id:true}}))throw schedulingException('Another ticket already has this arrival order. Choose an unused number.');
    }
    if(source==='STAFF'&&scheduledStart){
      const current=await checkCustomerBookingRules(tenantId,customer.id,scheduledStart,durationMin,petIds,undefined,tx);
      const warning=current.conflicts.length?'Appointment spacing warning: '+current.conflicts.map(c=>c.message).join('\n'):'';
      if(warning&&!await approvedScheduling(request,warning))throw schedulingException(warning);
    }
    let portalId:string|undefined,autoConfirm=false;
    if(portal){
     if(!/^[0-9a-f-]{36}$/i.test(portal.requestId)||!scheduledStart)throw portalBookingError('Choose an appointment time and try again.');
     portalId='portal_'+createHash('sha256').update(tenantId+':'+portal.customerId+':'+portal.requestId).digest('hex').slice(0,40);
     const existing=await tx.ticket.findFirst({where:{id:portalId,tenantId,customerId:portal.customerId}});if(existing)return existing as any;
     const selection=await portalSelections(tenantId,locationId,portal.customerId,portal.selections,tx);
     if(selection.duration!==portal.durationMin||selection.lines.reduce((sum:number,line:any)=>sum+line.totalCents,0)!==portal.subtotalCents||selection.duration!==durationMin||JSON.stringify(selection.lines)!==JSON.stringify(resolved.lines))throw portalBookingError('The service details changed. Find available times again to review the current price and duration.');
     const location=await tx.location.findFirstOrThrow({where:{tenantId,id:locationId}});
     if(!onlineStartAllowed(scheduledStart,location.timezone,selection.policy))throw portalBookingError('This time no longer meets the shop’s online booking notice or start-time rules. Find available times again.');
     if(selection.policy.vaccinations?.mode==='BLOCK'){const vaccines=await tx.vaccination.findMany({where:{tenantId,petId:{in:selection.petIds}}});const dogs=await tx.pet.findMany({where:{tenantId,id:{in:selection.petIds},customerId:portal.customerId},select:{id:true,name:true}});const concerns=vaccinationConcerns(dogs,vaccines,zonedParts(scheduledStart,location.timezone).date,selection.policy.vaccinations);if(concerns.length)throw portalBookingError('The shop needs current vaccination records before online booking: '+concerns.map(c=>c.petName+' — '+c.vaccineName).join(', ')+'. Contact the shop to update the records.');}
     const available=await portalAvailability(tenantId,locationId,zonedParts(scheduledStart,location.timezone).date,durationMin,selection.serviceType,tx,portal.customerId,selection.requiredClasses);
     const resource=available.available(scheduledStart,portal.customerId).find((resource:any)=>resource.kind+':'+resource.id===portal.resourceKey);
     if(!resource)throw portalBookingError('That time is no longer available. Choose another time.');
     if(resource.kind==='employee')body.groomerId=resource.id;else body.bookingAssetId=resource.id;
     autoConfirm=selection.policy.approval==='AUTOMATIC';
     const policy=(await workflowSettings(tenantId,tx)).posLayout;
     body.salesTaxCents=policy.automaticNewTicketTax?Math.round(lines.reduce((sum,line)=>sum+line.totalCents,0)*policy.taxRatePct/100):0;
    }
    const draft=body.draftId?await tx.posDraft.findFirst({where:{id:body.draftId,tenantId,locationId}}):null;
    if(body.draftId&&!draft)throw Error('Draft not found.');
    if(draft?.promotedAt){const existing=await tx.ticket.findFirst({where:{id:draft.id,tenantId}});if(existing)return existing;}
    orderNumber=draft?.orderNumber||await nextTicketNumber(tx,tenantId);
    const created = await tx.ticket.create({ data: { ...(draft?{id:draft.id,createdAt:draft.createdAt}:{id:portalId||offlineCreateId()}),tenantId, locationId, customerId: customer.id, tipCents:body.tipCents||0,salesTaxCents:body.salesTaxCents||0,orderNumber, scheduledStart, durationMin, bookingAssetId:body.bookingAssetId||null, timingMode:mode, arrivalPriority: body.arrivalPriority ?? null, status: "OPEN", bookingSource: source, onlineCategory: body.onlineCategory || null, bookingDecision: source === "ONLINE" ? (autoConfirm?"ACCEPTED":"REQUESTED") : "INTERNAL", requestedAt: source === "ONLINE" ? new Date() : null, notes: body.notes?.trim() || null, pets: { create: petIds.map(petId => { const d = detailMap.get(petId); return { petId, weightLbs: d?.weightLbs == null ? undefined : d.weightLbs, analSituation: d?.analSituation || null, vipAvailability: d?.vipAvailability || null }; }) }, lines: { create: lines }, ...(body.groomerId ? { assignments: { create: [{ userId: body.groomerId, role: "GROOMER" },{userId:body.groomerId,role:"PLANNED_GROOMER"}] } } : {}) }, include: { customer: true, pets: { include: { pet: true } }, lines: { include: { assignedUser:{select:{id:true,firstName:true,lastName:true,role:true,active:true}}, pet: true } }, assignments: { include: { user:{select:{id:true,firstName:true,lastName:true,role:true,active:true}} } } } });
    if(body.lineStartPositions?.length){if(!Array.isArray(body.lineStartPositions)||body.lineStartPositions.length>2000)throw Error('Invalid service start times.');const starts:Record<string,string>={};for(const item of body.lineStartPositions){const line=created.lines.find(l=>l.sortOrder===item.sortOrder),start=new Date(item.start);if(!line||!Number.isFinite(+start))throw Error('Invalid service start time.');starts[line.id]=start.toISOString();}const times=lineSchedule({...created,lineStarts:starts}),bounds=scheduleBounds(created,times),error=await appointmentHoursError(tenantId,locationId,new Date(bounds.scheduledStart),bounds.durationMin);if(error)throw Error(error);await writeLineStarts(tx,tenantId,created.id,times,created);Object.assign(created,await tx.ticket.update({where:{id:created.id},data:bounds}));}
    if(body.petServiceTypes){
     const configured=(await workflowSettings(tenantId,tx)).customServiceTypes;
     const value=Object.fromEntries(Object.entries(body.petServiceTypes).filter(([id,type])=>petIds.includes(id)&&[...serviceTypes,...configured].includes(type)));
     if(Object.keys(value).length)await tx.tenantSetting.create({data:{tenantId,settingKey:petServiceTypesKey(created.id),value}});
    }
    if(planned.length)await writePlannedPackages(tx,tenantId,created.id,planned,created);
    await ensureGroomingNotes(tx,created,session?.user.id,body.groomingNotesDraft);
    if(lines.some(l=>l.role==='GROOM'&&l.assignedUserId))await syncActualGroomers(tx,created.id);
    await enforceTicketArrivalLimit(tx,tenantId,created.id,source==='STAFF'?message=>approvedScheduling(request,message):undefined);
    if(scheduledStart)await tx.ticketScheduleHistory.create({ data: { tenantId, ticketId: created.id, actorUserId: session?.user.id, changeType: "CREATED", previousStart: null, newStart: scheduledStart } });
    if(draft)await tx.posDraft.update({where:{id:draft.id},data:{promotedAt:new Date()}});
    await queueInitialAttendanceRequest(tx,created);
    await refreshRebookingDiscounts(tx,tenantId,created.id,session?.user.id||null);
    created.lines=await tx.ticketLine.findMany({where:{ticketId:created.id},include:{assignedUser:{select:{id:true,firstName:true,lastName:true,role:true,active:true}},pet:true}});
    created.totalCents=created.lines.reduce((sum,line)=>sum+line.totalCents,0)+created.salesTaxCents+created.tipCents;
    await tx.ticket.update({where:{id:created.id},data:{totalCents:created.totalCents}});
    return created;
  });}catch(error){const details=warningDetails(error);if(details.schedulingWarning)return NextResponse.json({...details,error:(error as Error).message},{status:409});throw error;}
  if(orderNumber)await writeAudit({ tenantId, actorUserId: session?.user.id, entityType: "TICKET", entityId: ticket.id, customerId: customer.id, action: "CREATE", summary: `${source === "ONLINE" ? (ticket.bookingDecision==="ACCEPTED"?"Accepted online appointment":"Received online request") : "Created appointment"} #${orderNumber} for ${pets.map(p => p.name).join(", ")}.`, details: { scheduledStart: scheduledStart?.toISOString()||null, petCount: petIds.length, lineCount: lines.length, arrivalPriority: body.arrivalPriority ?? null } });
  return NextResponse.json({ ticket, warnings: customerWarnings });
}

export async function PATCH(request: NextRequest) {
  const tenantId = tenantFrom(request);
  const locationId = await requestLocation(request, tenantId);
  if (!tenantId || !locationId) return NextResponse.json({ error: "Tenant and location context are required." }, { status: 401 });
  const sessionId = request.cookies.get(SESSION_COOKIE)?.value || "";
  const session = sessionId ? await getActiveEmployeeSession(tenantId, sessionId) : null;
  if (!session) return NextResponse.json({ error: "Employee PIN is required before changing an appointment." }, { status: 401 });
  let body: { plannedAssignments?:any[]; bookingAssetId?:string|null; ticketId?: string; scheduledStart?: string; groomerId?:string|null; expectedStart?:string };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  if (!body.ticketId || !body.scheduledStart) return NextResponse.json({ error: "Ticket and new appointment time are required." }, { status: 400 });
  const newStart = new Date(body.scheduledStart);
  if (Number.isNaN(newStart.getTime())) return NextResponse.json({ error: "Invalid appointment time." }, { status: 400 });
  const ticket = await db.ticket.findFirst({ where: { id: body.ticketId, tenantId, locationId }, include: { customer: true, pets: { include: { pet: true } },lines:true,assignments:true } });
  if (!ticket) return NextResponse.json({ error: "Appointment could not be found." }, { status: 404 });
  if(['CLOSED','CANCELLED','NO_SHOW'].includes(ticket.status))return NextResponse.json({error:'This appointment is closed.'},{status:409});
  if((body.groomerId!==undefined||body.plannedAssignments!==undefined)&&ticket.checkedInAt)return NextResponse.json({error:'Change actual employee assignments in the POS Ticket or Whiteboard after check-in.'},{status:409});
  if(body.groomerId&&!await db.user.findFirst({where:{id:body.groomerId,tenantId,active:true,OR:[{locationId},{locationId:null}]}}))return NextResponse.json({error:'Selected groomer not found.'},{status:404});
  if(body.groomerId&&!await employeeAvailable(tenantId,body.groomerId,locationId,newStart,ticket.durationMin))if(!await approvedScheduling(request,'The selected employee is unavailable at this time.'))return NextResponse.json(schedulingWarning('The selected employee is unavailable at this time.'),{status:409});
  if(body.groomerId===undefined){const assigned=await db.ticketAssignment.findMany({where:{ticketId:ticket.id,role:'GROOMER'}});for(const a of assigned)if(await resourceBlocked(tenantId,locationId,'employee',a.userId,newStart,ticket.durationMin))if(!await approvedScheduling(request,'This employee has a time block at the selected time.'))return NextResponse.json(schedulingWarning('This employee has a time block at the selected time.'),{status:409});}
  const hoursMessage=await appointmentHoursError(tenantId,locationId,newStart,ticket.durationMin);if(hoursMessage&&!await approvedScheduling(request,hoursMessage))return NextResponse.json(schedulingWarning(hoursMessage),{status:409});
  const assetMessage=await bookingAssetError(tenantId,locationId,body.bookingAssetId===undefined?ticket.bookingAssetId:body.bookingAssetId,newStart,ticket.durationMin);if(assetMessage&&(assetMessage==='Booking asset is unavailable.'||!await approvedScheduling(request,assetMessage)))return NextResponse.json(assetMessage==='Booking asset is unavailable.'?{error:assetMessage}:schedulingWarning(assetMessage),{status:409});
  if (body.plannedAssignments===undefined&&body.groomerId===undefined&&body.bookingAssetId===undefined&&ticket.scheduledStart?.getTime() === newStart.getTime()) return NextResponse.json({ ticket, moved: false });
  const zone=(await db.location.findFirst({where:{id:locationId,tenantId},select:{timezone:true}}))?.timezone||'America/Chicago';const sameDay=!!ticket.scheduledStart&&zonedParts(ticket.scheduledStart,zone).date===zonedParts(newStart,zone).date;

  const rules=sameDay?{conflicts:[]}:await checkCustomerBookingRules(tenantId,ticket.customerId,newStart,ticket.durationMin,ticket.pets.map(p=>p.petId),ticket.id);
  const nearby=!sameDay&&rules.conflicts.length?'Appointment spacing warning: '+rules.conflicts.map(c=>c.message).join('\n'):'';
  if(nearby&&!await approvedScheduling(request,nearby))return NextResponse.json(schedulingWarning(nearby),{status:409});
  const previousStart = ticket.scheduledStart;
  let updated;try{updated = await db.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM Tenant WHERE id=${tenantId} FOR UPDATE`;
    await tx.$queryRaw`SELECT id FROM Ticket WHERE id=${ticket.id} AND tenantId=${tenantId} FOR UPDATE`;
    const live=await tx.ticket.findUnique({where:{id:ticket.id}});
    const priorArrivals=await readTicketArrivalReservations(tx,tenantId,ticket.id);
    const currentRules=await checkCustomerBookingRules(tenantId,ticket.customerId,newStart,ticket.durationMin,ticket.pets.map(p=>p.petId),ticket.id,tx);
    const currentWarning=currentRules.conflicts.length?'Appointment spacing warning: '+currentRules.conflicts.map(c=>c.message).join('\n'):'';
    if(currentWarning&&!await approvedScheduling(request,currentWarning))throw schedulingException(currentWarning);

    if(body.expectedStart&&live?.scheduledStart?.toISOString()!==body.expectedStart)throw Error('Appointment changed elsewhere. Refresh before moving.');
    if(!live||['CLOSED','CANCELLED','NO_SHOW'].includes(live.status))throw Error('This appointment is closed.');
    if(body.plannedAssignments!==undefined){if(live.checkedInAt)throw Error('Use service-line assignments after check-in.');const changed=await checkPlannedPackages(tenantId,{...ticket,scheduledStart:newStart},body.plannedAssignments,await approvedScheduling(request,'Choose an available employee or Assign later.'),tx),previous=await readPlannedPackages(tenantId,ticket.id,tx);const keys=new Set(changed.map(p=>p.petId+'|'+(p.packageKey||'')));await writePlannedPackages(tx,tenantId,ticket.id,[...previous.filter(p=>!keys.has(p.petId+'|'+(p.packageKey||''))),...changed],ticket,previous);}
    if(body.groomerId!==undefined){await tx.ticketAssignment.deleteMany({where:{ticketId:ticket.id,role:{in:['GROOMER','PLANNED_GROOMER']}}});if(body.groomerId)await tx.ticketAssignment.createMany({data:[{ticketId:ticket.id,userId:body.groomerId,role:'GROOMER'},{ticketId:ticket.id,userId:body.groomerId,role:'PLANNED_GROOMER'}]});}
    const oldTimes=await readLineStarts(tx,tenantId,ticket.id);if(Object.keys(oldTimes).length&&ticket.scheduledStart){const delta=+newStart-+ticket.scheduledStart;await writeLineStarts(tx,tenantId,ticket.id,Object.fromEntries(Object.entries(oldTimes).map(([id,start])=>[id,new Date(+new Date(start)+delta).toISOString()])),ticket);}
    await moveGroomingNotes(tx,tenantId,ticket.id,newStart);
    await recordAttendanceMove(tx,live,newStart,request,session.user.id);
    const changed = await tx.ticket.update({ where: { id: ticket.id }, data: { scheduledStart: newStart,...(body.bookingAssetId!==undefined?{bookingAssetId:body.bookingAssetId||null}:{}) } });
    await enforceTicketArrivalLimit(tx,tenantId,ticket.id,message=>approvedScheduling(request,message),priorArrivals);
    await tx.ticketScheduleHistory.create({ data: { tenantId, ticketId: ticket.id, actorUserId: session.user.id, changeType: "MOVED", previousStart, newStart } });
    return changed;
  });
  }catch(error){const warning=warningDetails(error);if(warning.schedulingWarning)return NextResponse.json({...warning,error:(error as Error).message},{status:409});const details=attendanceDecisionDetails(error);if(details.attendanceDecision)return NextResponse.json({error:(error as Error).message,...details},{status:409});throw error;}
  await writeAudit({ tenantId, actorUserId: session.user.id, entityType: "TICKET", entityId: ticket.id, customerId: ticket.customerId, action: "MOVE", summary: `Moved appointment #${ticket.orderNumber} from ${previousStart?.toLocaleString()||"unscheduled"} to ${newStart.toLocaleString()}.`, details: { previousStart: previousStart?.toISOString()||null, newStart: newStart.toISOString() } });
  await reconcileEmployeeAssignments(tenantId);
  return NextResponse.json({ ticket: updated, moved: true, previousStart, newStart });
}



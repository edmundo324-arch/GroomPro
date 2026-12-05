import {enrollmentPayout} from '@/src/lib/vip-activation-payout';
import {groomingEligibility} from '@/src/lib/breed-classification';
import {loadBreeds} from '@/src/lib/breed-store';
import {nextTicketNumber} from '@/src/lib/ticket-number';
import {nextMembershipBilling} from '@/src/lib/membership-billing';
import {workflowSettings} from '@/src/lib/workflow-settings';
import {requestLocation} from '@/src/lib/request-location';
import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { db } from "@/src/lib/db";
import { getActiveEmployeeSession } from "@/src/lib/employee-session";
import { writeAudit } from "@/src/lib/audit";

const COOKIE = "groompro_session";
const tenantFrom = (r: NextRequest) => r.headers.get("x-tenant-id") || process.env.GROOMPRO_DEV_TENANT_ID || "";
async function sessionFor(request: NextRequest, tenantId: string) { const sid = request.cookies.get(COOKIE)?.value || ""; return tenantId && sid ? getActiveEmployeeSession(tenantId, sid) : null; }
function addDays(date: Date, days: number) { const d = new Date(date); d.setDate(d.getDate() + days); return d; }


async function withBillingSchedules(tenantId:string,memberships:any[]){
 if (!memberships.length) return [];
 const payments=await db.$queryRaw<{membershipId:string;amountCents:number;taxCents:number;status:string;scheduledFor:Date;processedAt:Date|null;id:string}[]>`SELECT p.id,p.membershipId,p.amountCents,p.taxCents,p.status,p.scheduledFor,p.processedAt FROM MembershipPayment p JOIN Membership m ON m.tenantId=p.tenantId AND m.id=p.membershipId WHERE p.tenantId=${tenantId} AND m.customerId=${memberships[0].customerId} ORDER BY p.scheduledFor DESC,p.id`;
 const rows=await db.tenantSetting.findMany({where:{tenantId,settingKey:{in:memberships.flatMap(m=>['MEMBERSHIP_BILLING:'+m.id,'MEMBERSHIP_PLAN:'+m.id])}}});
 const serviceIds=[...new Set<string>(rows.filter(r=>r.settingKey.startsWith('MEMBERSHIP_PLAN:')).flatMap(r=>((r.value as any)?.items||[]).map((i:any)=>i.serviceId)))];
 const services=serviceIds.length?await db.service.findMany({where:{tenantId,id:{in:serviceIds}},select:{id:true,name:true}}):[];
 return memberships.map(m=>{const plan=rows.find(r=>r.settingKey==='MEMBERSHIP_PLAN:'+m.id)?.value as any;return {...m,payments:payments.filter(p=>p.membershipId===m.id),billingSchedule:rows.find(r=>r.settingKey==='MEMBERSHIP_BILLING:'+m.id)?.value||{cadence:'MONTHLY',days:[m.billingDay,m.billingDaySecond].filter(Boolean)},planSnapshot:plan?{...plan,items:(plan.items||[]).map((i:any)=>({...i,serviceName:services.find(s=>s.id===i.serviceId)?.name||'Service No Longer Available'}))}:null}});
}
export async function GET(request: NextRequest) {
  const tenantId=tenantFrom(request); const customerId=request.nextUrl.searchParams.get("customerId"); const petId=request.nextUrl.searchParams.get("petId");
  if(!tenantId)return NextResponse.json({error:"Tenant context is required."},{status:401});
  if(customerId){ const memberships=await db.$queryRaw<any[]>`SELECT * FROM Membership WHERE tenantId=${tenantId} AND customerId=${customerId} ORDER BY createdAt DESC`; return NextResponse.json({memberships:await withBillingSchedules(tenantId,memberships)}); }
  if(petId){ const memberships=await db.$queryRaw<any[]>`SELECT * FROM Membership WHERE tenantId=${tenantId} AND petId=${petId} ORDER BY createdAt DESC`; return NextResponse.json({memberships:await withBillingSchedules(tenantId,memberships)}); }
  return NextResponse.json({error:"customerId or petId is required."},{status:400});
}

export async function POST(request: NextRequest) {
  const tenantId=tenantFrom(request); const session=await sessionFor(request,tenantId); if(!session)return NextResponse.json({error:"Employee PIN is required."},{status:401});
  try{
    const b=await request.json(); const customerId=String(b.customerId||""); const petId=String(b.petId||""); let planSnapshot:any=null;let name=String(b.name||"Fur EverVIP"); let recurringPriceCents=Number(b.recurringPriceCents);
    if(b.planId){const plan=await db.tenantSetting.findUnique({where:{tenantId_settingKey:{tenantId,settingKey:"VIP_PLAN:"+String(b.planId)}}});const value=plan?.value as any;if(!value?.active)return NextResponse.json({error:"Select an active VIP plan."},{status:400});planSnapshot=value;name=value.name;recurringPriceCents=value.priceCents;}
    if(!customerId||!petId||!Number.isInteger(recurringPriceCents)||recurringPriceCents<0)return NextResponse.json({error:"Customer, dog, and recurring price are required."},{status:400});
    const customer=await db.customer.findFirst({where:{id:customerId,tenantId},select:{id:true}}); const pet=await db.pet.findFirst({where:{id:petId,customerId,tenantId}}); if(!customer||!pet)return NextResponse.json({error:"Customer or dog could not be found."},{status:404});
    if(planSnapshot){const eligibility=groomingEligibility(pet,planSnapshot,await loadBreeds(db,tenantId));if(eligibility.status!=='eligible')throw Error(eligibility.reason);}
    const options=await workflowSettings(tenantId);const cadence=b.billingCadence==='WEEKLY'?'WEEKLY':'MONTHLY';const day=Number(b.billingDay);if(!(cadence==='WEEKLY'?(options.vipBillingWeekdays||[]):options.vipBillingDays).includes(day))throw Error('Choose a billing day supported by this business.');const billingDays=[day],id=randomUUID();let enrollmentTicketId=String(b.ticketId||'');const locationId=await requestLocation(request,tenantId);if(!locationId)throw Error('Location required.');const location=await db.location.findFirst({where:{id:locationId,tenantId},select:{timezone:true}});if(!location)throw Error('Location not found.');let startFeeCents=options.vipStartAtPlanPrice?recurringPriceCents:100;let firstBilling=nextMembershipBilling(new Date(),billingDays,location.timezone||'America/Chicago',cadence);
    const activationLine=await db.$transaction(async tx=>{
    const [assessment]=await tx.$queryRaw<{careFlags:unknown}[]>`SELECT careFlags FROM Pet WHERE id=${petId} AND tenantId=${tenantId} FOR UPDATE`;
    const flags=typeof assessment?.careFlags==="string"?JSON.parse(assessment.careFlags):assessment?.careFlags;
    if((flags as {vipDoNotOffer?:boolean})?.vipDoNotOffer)throw Error("This dog is marked Not Eligible in the pet profile.");
    const duplicate=await tx.$queryRaw<any[]>`SELECT id FROM Membership WHERE tenantId=${tenantId} AND petId=${petId} AND status IN ('ACTIVE','PAUSED','PAUSE_REQUESTED','CANCELLATION_REQUESTED') LIMIT 1`;if(duplicate.length)throw new Error("This dog already has a current membership. Manage it below.");
    const agreementId=typeof b.signedAgreementId==='string'?b.signedAgreementId:'';
    if(agreementId){
      const [document]=await tx.$queryRaw<{signatureData:string|null;membershipId:string|null}[]>`SELECT signatureData,membershipId FROM SignedDocument WHERE id=${agreementId} AND tenantId=${tenantId} AND customerId=${customerId} AND documentType='VIP_SIGNUP' AND status='SIGNED' FOR UPDATE`;
      const quote=document?.signatureData?JSON.parse(document.signatureData).quote?.find((q:any)=>q.petId===petId&&q.planId===b.planId&&q.billing===cadence+':'+day):null;
      if(!quote||document?.membershipId||!Number.isSafeInteger(quote.priceCents)||quote.priceCents<0)throw Error('Sign a VIP agreement for this dog, plan and billing day first.');
      recurringPriceCents=quote.priceCents;startFeeCents=quote.startFeeCents??100;
      if(typeof quote.planName==='string'&&quote.planName)name=quote.planName;
      if(planSnapshot)planSnapshot={...planSnapshot,priceCents:recurringPriceCents};
    }
    if(startFeeCents===recurringPriceCents && firstBilling.getTime()<=Date.now()){
      firstBilling=nextMembershipBilling(new Date(firstBilling.getTime()+86400000),billingDays,location.timezone||'America/Chicago',cadence);
    }
    await tx.$executeRaw`INSERT INTO Membership (id,tenantId,customerId,petId,name,status,startFeeCents,recurringPriceCents,billingDay,billingDaySecond,billingInArrears,startedAt) VALUES (${id},${tenantId},${customerId},${petId},${name},'ACTIVE',${startFeeCents},${recurringPriceCents},${cadence==='MONTHLY'?day:1},${billingDays[1]||null},true,NOW(3))`;
    if(agreementId)await tx.$executeRaw`UPDATE SignedDocument SET membershipId=${id} WHERE id=${agreementId} AND tenantId=${tenantId}`;
    if(enrollmentTicketId){await tx.$queryRaw`SELECT id FROM Ticket WHERE id=${enrollmentTicketId} AND tenantId=${tenantId} FOR UPDATE`;const ticket=await tx.ticket.findFirst({where:{id:enrollmentTicketId,tenantId,customerId,status:{notIn:['CLOSED','CANCELLED','NO_SHOW']}}});if(!ticket)throw Error('Choose an open POS ticket for this customer.');}
    else{await tx.$queryRaw`SELECT id FROM Tenant WHERE id=${tenantId} FOR UPDATE`;const draft=b.draftId?await tx.posDraft.findFirst({where:{id:String(b.draftId),tenantId,locationId,promotedAt:null}}):null;if(b.draftId&&!draft)throw Error('Draft not found.');const number=draft?.orderNumber||await nextTicketNumber(tx,tenantId);const ticket=await tx.ticket.create({data:{...(draft?{id:draft.id,createdAt:draft.createdAt}:{}),tenantId,locationId,customerId,orderNumber:number,status:'OPEN',pets:{create:{petId}}}});enrollmentTicketId=ticket.id;if(draft)await tx.posDraft.update({where:{id:draft.id},data:{promotedAt:new Date()}});}
    await tx.ticketPet.upsert({where:{ticketId_petId:{ticketId:enrollmentTicketId,petId}},create:{ticketId:enrollmentTicketId,petId},update:{}});
    const payout=enrollmentPayout(options,planSnapshot?.membershipGroup,recurringPriceCents);
    const fee=await tx.ticketLine.create({data:{ticketId:enrollmentTicketId,petId,lineType:'SERVICE',role:'ADD_ON',description:name+' — VIP activation',quantity:1,unitPriceCents:startFeeCents,totalCents:startFeeCents,commissionPct:payout.method==='PERCENT'?payout.value:null,durationMin:0,assignedUserId:session.user.id,assignedAt:new Date(),sourceKey:'MEMBERSHIP_START:'+id}});
    await tx.pet.update({where:{id:petId},data:{vipEligible:false}});
    const paymentId=randomUUID();
    await tx.$queryRaw`SELECT id FROM Tenant WHERE id=${tenantId} FOR UPDATE`;
    const recurring=await tx.ticket.create({data:{id:paymentId,tenantId,locationId,customerId,orderNumber:await nextTicketNumber(tx,tenantId),
      scheduledStart:firstBilling,status:'OPEN',totalCents:recurringPriceCents,pets:{create:{petId}},
      lines:{create:{petId,lineType:'SERVICE',role:'ADD_ON',description:name+' — recurring billing',sourceKey:'MEMBERSHIP_BILLING:'+paymentId,
        quantity:1,unitPriceCents:recurringPriceCents,totalCents:recurringPriceCents,durationMin:0}}}});
    await tx.$executeRaw`INSERT INTO MembershipPayment (id,tenantId,membershipId,amountCents,taxCents,paymentType,status,scheduledFor) VALUES (${paymentId},${tenantId},${id},${recurringPriceCents},0,'POS','PENDING',${firstBilling})`;
    await tx.tenantSetting.create({data:{tenantId,settingKey:'MEMBERSHIP_BILLING:'+id,value:{activationPayout:payout,ticketId:recurring.id,cadence,days:billingDays,timezone:location.timezone||'America/Chicago',monthEndPolicy:'LAST_DAY'}}});
    if(planSnapshot)await tx.tenantSetting.create({data:{tenantId,settingKey:"MEMBERSHIP_PLAN:"+id,value:{...planSnapshot,planId:String(b.planId)}}});
    return fee;
    });
    await writeAudit({tenantId,actorUserId:session.user.id,entityType:"MEMBERSHIP",entityId:id,customerId,action:"MEMBERSHIP_STARTED",summary:`Started ${name} for ${pet.name}.`,details:{petId,recurringPriceCents,firstBilling:firstBilling.toISOString(),billingDays,billingCadence:cadence}});
    return NextResponse.json({ticketId:enrollmentTicketId,activationLine,membershipId:id,benefitsActiveImmediately:true,startFeeCents,firstBillingAt:firstBilling.toISOString(),billingCadence:cadence,billingDays},{status:201});
  }catch(e){return NextResponse.json({error:e instanceof Error?e.message:"Unable to start membership."},{status:400});}
}

export async function PATCH(request: NextRequest) {
  const tenantId=tenantFrom(request); const session=await sessionFor(request,tenantId); if(!session)return NextResponse.json({error:"Employee PIN is required."},{status:401});
  try{
    const b=await request.json(); const id=String(b.membershipId||""); const action=String(b.action||"").toUpperCase(); if(!id||!["CANCEL","PAUSE","RESUME"].includes(action))return NextResponse.json({error:"A valid membership and action are required."},{status:400});
    const rows=await db.$queryRaw<any[]>`SELECT * FROM Membership WHERE id=${id} AND tenantId=${tenantId} LIMIT 1`; if(!rows.length)return NextResponse.json({error:"Membership not found."},{status:404}); const now=new Date();
    if(action==="RESUME") await db.$executeRaw`UPDATE Membership SET status='ACTIVE',pausedAt=NULL,pauseRequestedAt=NULL,finalBillingAt=NULL,updatedAt=NOW(3) WHERE id=${id} AND tenantId=${tenantId}`;
    else{
      const notice=await db.$queryRaw<any[]>`SELECT value FROM TenantSetting WHERE tenantId=${tenantId} AND settingKey='VIP_CANCELLATION_NOTICE_DAYS' LIMIT 1`; const days=Math.max(0,Number(notice[0]?.value||30)); const finalBilling=addDays(now,days); const status=action==="CANCEL"?"CANCELLATION_REQUESTED":"PAUSE_REQUESTED";
      if(action==="CANCEL") await db.$executeRaw`UPDATE Membership SET status=${status},cancelRequestedAt=${now},finalBillingAt=${finalBilling},updatedAt=NOW(3) WHERE id=${id} AND tenantId=${tenantId}`;
      else await db.$executeRaw`UPDATE Membership SET status=${status},pauseRequestedAt=${now},finalBillingAt=${finalBilling},updatedAt=NOW(3) WHERE id=${id} AND tenantId=${tenantId}`;
      await db.$executeRaw`INSERT INTO MembershipRequest (id,tenantId,membershipId,requestType,source,receivedAt,receivedByUserId,effectiveAt,finalBillingAt) VALUES (${randomUUID()},${tenantId},${id},${action},'EMPLOYEE_ATTESTATION',${now},${session.user.id},${finalBilling},${finalBilling})`;
    }
    await writeAudit({tenantId,actorUserId:session.user.id,entityType:"MEMBERSHIP",entityId:id,action:`MEMBERSHIP_${action}`,summary:`Membership ${action.toLowerCase()} request recorded.`,details:{requestReceivedAt:now.toISOString()}});
    return NextResponse.json({success:true});
  }catch(e){return NextResponse.json({error:e instanceof Error?e.message:"Unable to update membership."},{status:400});}
}



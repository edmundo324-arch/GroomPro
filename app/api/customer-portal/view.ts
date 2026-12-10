import {readReferralPolicy,referralInvitation,referralShare} from '@/src/lib/referral-policy';
import {customerReportCardKey} from '@/src/lib/customer-report-card';
import {readWaitlist} from '@/src/lib/waitlist';
import {latestBookingDraft} from '@/src/lib/unfinished-bookings';
import {attendanceKey,attendanceFor} from '@/src/lib/customer-attendance';
import {agreementRevision} from '@/src/lib/customer-agreement-pdf';
import {db} from '@/src/lib/db';
import {readAgreementConfig} from '@/src/lib/customer-agreement-store';
import {readPortalPolicy} from '@/src/lib/portal-policy-store';
import {getTenantNumberSetting} from '@/src/lib/customer-account';
import {cancellationWarning,cancellationTiming} from '@/src/lib/cancellation-policy';
import {cancellationKey} from '@/src/lib/portal-requests';
import type {AgreementAccess,agreementProfile} from '@/src/lib/customer-agreement-store';
export async function portalView(tenantId:string,locationId:string,state:AgreementAccess,profile:Awaited<ReturnType<typeof agreementProfile>>,preview=false){
    const [policy,business,feeCents,appointments,documents,agreementConfig]=await Promise.all([
     readPortalPolicy(tenantId),db.tenant.findUniqueOrThrow({where:{id:tenantId},select:{name:true}}),getTenantNumberSetting(tenantId,'NO_SHOW_FEE_CENTS',4500),
     profile.id?db.ticket.findMany({where:{tenantId,customerId:profile.id},orderBy:{scheduledStart:'desc'},take:100,select:{id:true,orderNumber:true,scheduledStart:true,checkedInAt:true,status:true,bookingDecision:true,location:{select:{name:true,timezone:true}},pets:{select:{pet:{select:{name:true}}}}}}):[],
     profile.id?db.$queryRaw<any[]>`SELECT id,title,signedAt FROM SignedDocument WHERE tenantId=${tenantId} AND customerId=${profile.id} AND documentContent LIKE 'GROOMPRO_PDF_V1:%' ORDER BY signedAt DESC`:[],readAgreementConfig(tenantId)
    ]);
    const [services,packages]=await Promise.all([db.service.findMany({where:{tenantId,active:true,id:{in:policy.bookableItems.filter(k=>k.startsWith('SERVICE:')).map(k=>k.slice(8))}},select:{id:true,name:true,description:true}}),db.package.findMany({where:{tenantId,active:true,id:{in:policy.bookableItems.filter(k=>k.startsWith('PACKAGE:')).map(k=>k.slice(8))}},select:{id:true,name:true,description:true}})]);
    const requests=await db.tenantSetting.findMany({where:{tenantId,settingKey:{in:appointments.flatMap(a=>[cancellationKey(a.id),attendanceKey(a.id),customerReportCardKey(a.id)])}},select:{settingKey:true,value:true}});
    const bookingDraft=profile.id?await latestBookingDraft(tenantId,profile.id,locationId,profile.pets.map(p=>p.id)):null;
    const waitlist=profile.id?(await readWaitlist(tenantId,profile.id,locationId)).map(v=>({id:v.id,revision:v.revision,from:v.from,through:v.through,state:v.state})):[];
    const referral=await readReferralPolicy(tenantId);const invitation=profile.id&&referral.policy.enabled&&referral.policy.portalInvitation?{...referralInvitation(referral.policy,business.name),code:preview?"":await referralShare(tenantId,profile.id)}:null;
    return {referralInvitation:invitation,waitlist,bookingDraft,intakeAvailable:agreementConfig.channels.includes('online')&&agreementConfig.intake.clauses.length>0&&!!agreementConfig.shopEmail,profile,revision:agreementRevision(profile,state.terms,state.quote),business:business.name,approval:policy.approval,catalog:[...services.map(s=>({...s,key:'SERVICE:'+s.id})),...packages.map(p=>({...p,key:'PACKAGE:'+p.id}))],feeCents,warning:cancellationWarning(policy,business.name,feeCents),appointments:appointments.map(a=>({...a,hasReportCard:requests.some(q=>q.settingKey===customerReportCardKey(a.id)),attendance:attendanceFor(requests.find(q=>q.settingKey===attendanceKey(a.id))?.value,a.scheduledStart),late:a.scheduledStart?cancellationTiming(a.scheduledStart,new Date(),policy.notice).late:false,cancellationRequest:requests.find(q=>q.settingKey===cancellationKey(a.id))?.value||null})),documents};
}

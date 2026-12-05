import {randomUUID} from 'node:crypto';
import {nextTicketNumber} from './ticket-number';
import {nextMembershipBilling} from './membership-billing';
import {recordFirstBillingCommission} from './membership-commission';
import {localToInstant,zonedParts} from './operating-hours';

// The caller locks the ticket and verifies full settlement before invoking this.
export async function settleRecurringTicket(tx:any,tenantId:string,ticket:any,closedAt:Date){
 const line=ticket.lines.find((item:any)=>item.sourceKey==='MEMBERSHIP_BILLING:'+ticket.id);
 if(!line)throw Error('This recurring billing line belongs on its original ticket.');
 const [payment]=await tx.$queryRaw`SELECT p.*,m.customerId,m.petId,m.name,m.status AS membershipStatus,m.recurringPriceCents
   FROM MembershipPayment p JOIN Membership m ON m.tenantId=p.tenantId AND m.id=p.membershipId
   WHERE p.tenantId=${tenantId} AND p.id=${ticket.id} FOR UPDATE`;
 if(!payment||payment.customerId!==ticket.customerId||payment.petId!==line.petId||payment.status!=='PENDING'||line.totalCents!==payment.amountCents)
   throw Error('Review the VIP payment and ticket amount before closing.');
 await tx.$executeRaw`UPDATE MembershipPayment SET status='PAID',paymentType='POS',processedAt=${closedAt} WHERE id=${ticket.id} AND tenantId=${tenantId}`;
 await recordFirstBillingCommission(tx,tenantId,ticket.id);
 if(payment.membershipStatus!=='ACTIVE')return;
 const key={tenantId,settingKey:'MEMBERSHIP_BILLING:'+payment.membershipId};
 const schedule=(await tx.tenantSetting.findUniqueOrThrow({where:{tenantId_settingKey:key}})).value;
 const date=zonedParts(new Date(payment.scheduledFor),schedule.timezone).date;
 const tomorrow=new Date(Date.parse(date+'T12:00:00Z')+86400000).toISOString().slice(0,10);
 const due=nextMembershipBilling(localToInstant(tomorrow+'T00:00',schedule.timezone),schedule.days,schedule.timezone,schedule.cadence);
 const id=randomUUID(),amount=payment.recurringPriceCents,petId=payment.petId;
 await tx.$queryRaw`SELECT id FROM Tenant WHERE id=${tenantId} FOR UPDATE`;
 await tx.ticket.create({data:{id,tenantId,locationId:ticket.locationId,customerId:ticket.customerId,scheduledStart:due,
   status:'OPEN',totalCents:amount,orderNumber:await nextTicketNumber(tx,tenantId),pets:{create:{petId}},
   lines:{create:{petId,lineType:'SERVICE',role:'ADD_ON',description:payment.name+' — recurring billing',sourceKey:'MEMBERSHIP_BILLING:'+id,quantity:1,unitPriceCents:amount,totalCents:amount,durationMin:0}}}});
 await tx.$executeRaw`INSERT INTO MembershipPayment (id,tenantId,membershipId,amountCents,taxCents,paymentType,status,scheduledFor)
   VALUES (${id},${tenantId},${payment.membershipId},${amount},0,'POS','PENDING',${due})`;
 await tx.tenantSetting.update({where:{tenantId_settingKey:key},data:{value:{...schedule,ticketId:id}}});
}

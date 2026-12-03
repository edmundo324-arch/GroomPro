import {db} from './db';
import {workflowSettings} from './workflow-settings';
import {expressionLine,outcomes,Outcome} from './board-display';

export async function recordAnalResult(tenantId:string,locationId:string,ticketId:string,petId:string,userId:string,result:Outcome){
 if(!outcomes.includes(result))throw Error('Choose a valid result.');
 return db.$transaction(async tx=>{
  await tx.$queryRaw`SELECT id FROM Ticket WHERE id=${ticketId} AND tenantId=${tenantId} AND locationId=${locationId} FOR UPDATE`;
  const ticket=await tx.ticket.findFirst({where:{id:ticketId,tenantId,locationId},include:{pets:{include:{pet:true}},lines:{include:{service:true}}}});
  const pet=ticket?.pets.find(p=>p.petId===petId);
  if(!ticket||!pet||['CLOSED','CANCELLED','NO_SHOW'].includes(ticket.status))throw Error('Choose a dog on an open ticket.');
  const settings=await workflowSettings(tenantId,tx),display=settings.boardDisplay;
  if(!display.analEnabled)throw Error('This shop has turned off the Anal Gland workflow.');
  const lines=ticket.lines.filter(l=>l.petId===petId&&expressionLine(l));
  const requested=lines.filter(l=>l.sourceKey!=='WHITEBOARD_ANAL_FREE');
  if(Boolean(requested.length)===(result==='DONE_NOT_REQUESTED'))throw Error('The booked services changed. Refresh the board.');
  const key={tenantId,settingKey:'WB_ANAL_STATE:'+ticketId+':'+petId};
  type Price={unitPriceCents:number;discountCents:number;totalCents:number;commissionCents:number};
  const previous=(await tx.tenantSetting.findUnique({where:{tenantId_settingKey:key}}))?.value as {result?:string,prices?:Record<string,Price>}|null;
  if(previous?.result===result&&pet.analSituation===result)return;
  const prices:Record<string,Price>={...previous?.prices};
  if(result==='DONE_NOT_REQUESTED'&&!lines.length)await tx.ticketLine.create({data:{ticketId,petId,lineType:'SERVICE',role:'ADD_ON',sourceKey:'WHITEBOARD_ANAL_FREE',description:'Anal Expression',sortOrder:ticket.lines.length}});
  if(result==='NOT_NEEDED')for(const line of requested){
   const {unitPriceCents,discountCents,totalCents,commissionCents}=line;
   prices[line.id]={unitPriceCents,discountCents,totalCents,commissionCents};
   await tx.ticketLine.update({where:{id:line.id},data:{unitPriceCents:0,discountCents:0,totalCents:0,commissionCents:0}});
  }
  if(result==='DONE_REQUESTED'&&previous?.result==='NOT_NEEDED')for(const line of requested){
   if(prices[line.id]&&line.unitPriceCents===0)await tx.ticketLine.update({where:{id:line.id},data:prices[line.id]});
  }
  const subtotal=(await tx.ticketLine.aggregate({where:{ticketId},_sum:{totalCents:true}}))._sum.totalCents||0;
  const tax=settings.posLayout.automaticNewTicketTax?Math.round(subtotal*settings.posLayout.taxRatePct/100):ticket.salesTaxCents;
  await tx.ticket.update({where:{id:ticketId},data:{salesTaxCents:tax,totalCents:subtotal+tax+ticket.tipCents}});
  await tx.ticketPet.update({where:{id:pet.id},data:{analSituation:result}});
  const value={result,prices};
  await tx.tenantSetting.upsert({where:{tenantId_settingKey:key},create:{...key,value},update:{value}});
  const noticeKey={tenantId,settingKey:'PICKUP_ANAL:'+locationId+':'+ticketId+':'+petId};
  const notice={kind:'ANAL',petId,ticketId,number:ticket.orderNumber,pets:pet.pet.name,result,readyAt:new Date().toISOString()};
  await tx.tenantSetting.upsert({where:{tenantId_settingKey:noticeKey},create:{...noticeKey,value:notice},update:{value:notice}});
  await tx.auditEntry.create({data:{tenantId,actorType:"EMPLOYEE",actorUserId:userId,customerId:ticket.customerId,entityType:'TICKET',entityId:ticketId,action:'WHITEBOARD_ANAL',summary:'Recorded anal expression result for '+pet.pet.name,details:{petId,result}}});
 });
}
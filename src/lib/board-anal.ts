import type {Prisma} from '@prisma/client';
import {getServicePrice} from './pricing';
import {db} from './db';
import {defaultTicketTax} from './dog-ticket-summary';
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
  type Price={description?:string;unitPriceCents:number;discountCents:number;totalCents:number;commissionCents:number};
  const previous=(await tx.tenantSetting.findUnique({where:{tenantId_settingKey:key}}))?.value as {result?:string,prices?:Record<string,Price>}|null;
  if(previous?.result===result&&pet.analSituation===result)return;
  const prices:Record<string,Price>={...previous?.prices};
  if(result==='DONE_NOT_REQUESTED'&&!lines.length)await tx.ticketLine.create({data:{ticketId,petId,lineType:'SERVICE',role:'ADD_ON',sourceKey:'WHITEBOARD_ANAL_FREE',assignedUserId:userId,description:'Anal Expression',sortOrder:ticket.lines.length}});
  if(result==='NOT_NEEDED')for(const line of requested){
   const {unitPriceCents,discountCents,totalCents,commissionCents}=line;
   prices[line.id]={description:line.description,unitPriceCents,discountCents,totalCents,commissionCents};
   await tx.ticketLine.update({where:{id:line.id},data:{description:line.description+" · Not needed",unitPriceCents:0,discountCents:0,totalCents:0,commissionCents:0}});
  }
  if(result==='DONE_REQUESTED'&&previous?.result==='NOT_NEEDED')for(const line of requested){
   if(prices[line.id]&&line.unitPriceCents===0)await tx.ticketLine.update({where:{id:line.id},data:prices[line.id]});
  }
  await refreshAnalTotal(tx,ticket,settings);
  await tx.ticketPet.update({where:{id:pet.id},data:{analSituation:result}});
  const value={result,prices};
  await tx.tenantSetting.upsert({where:{tenantId_settingKey:key},create:{...key,value},update:{value}});
  const noticeKey={tenantId,settingKey:'PICKUP_ANAL:'+locationId+':'+ticketId+':'+petId};
  const notice={kind:'ANAL',petId,ticketId,number:ticket.orderNumber,pets:pet.pet.name,result,readyAt:new Date().toISOString()};
  await tx.tenantSetting.upsert({where:{tenantId_settingKey:noticeKey},create:{...noticeKey,value:notice},update:{value:notice}});
  await tx.auditEntry.create({data:{tenantId,actorType:"EMPLOYEE",actorUserId:userId,customerId:ticket.customerId,entityType:'TICKET',entityId:ticketId,action:'WHITEBOARD_ANAL',summary:'Recorded anal expression result for '+pet.pet.name,details:{petId,result}}});
 });
}
// FRONT DESK EXPRESSION DECISION STARTS HERE
async function refreshAnalTotal(tx: Prisma.TransactionClient,ticket:{id:string;salesTaxCents:number;tipCents:number},settings:Awaited<ReturnType<typeof workflowSettings>>){
 const ticketId=ticket.id;
  const lines=await tx.ticketLine.findMany({where:{ticketId},select:{
   description:true,sourceKey:true,totalCents:true,service:{select:{taxConfiguration:true}}
  }});
  const subtotal=lines.reduce((sum,line)=>sum+line.totalCents,0);
  const tax=settings.posLayout.automaticNewTicketTax?defaultTicketTax(lines,settings.posLayout.taxRatePct):ticket.salesTaxCents;
  await tx.ticket.update({where:{id:ticketId},data:{salesTaxCents:tax,totalCents:subtotal+tax+ticket.tipCents}});
}

export async function resolveAnalNotice(tenantId:string,locationId:string,ticketId:string,petId:string,userId:string,readyAt:string,decision:string,serviceId?:string){
 await db.$transaction(async tx=>{
  await tx.$queryRaw`SELECT id FROM Ticket WHERE tenantId=${tenantId} AND locationId=${locationId} AND id=${ticketId} FOR UPDATE`;
  const key={tenantId,settingKey:'PICKUP_ANAL:'+locationId+':'+ticketId+':'+petId};
  const notice=(await tx.tenantSetting.findUnique({where:{tenantId_settingKey:key}}))?.value as {result:string;readyAt:string}|null;
  if(!notice||notice.readyAt!==readyAt)throw Error('This notice has changed. Refresh the front desk window.');
  if(decision==='ACKNOWLEDGE_CLOSED'&&notice.result==='DONE_NOT_REQUESTED'){
   const closed=await tx.ticket.findFirst({where:{id:ticketId,tenantId,locationId,status:{in:['CLOSED','CANCELLED','NO_SHOW']}},select:{id:true}});
   if(!closed)throw Error('Refresh to review this ticket before recording a decision.');
  }else if(notice.result==='DONE_NOT_REQUESTED'){
   if(!['APPROVE','DECLINE'].includes(decision))throw Error('Record whether the customer approved the charge.');
   const ticket=await tx.ticket.findFirst({where:{id:ticketId,tenantId,locationId},include:{lines:{where:{petId,sourceKey:'WHITEBOARD_ANAL_FREE'}}}});
   if(!ticket||ticket.lines.length!==1)throw Error('Open the ticket and review the expression line.');
   if(decision==='APPROVE'){
    if(['CLOSED','CANCELLED','NO_SHOW'].includes(ticket.status))throw Error('Review this closed ticket before adding a charge.');
    const service=await tx.service.findFirst({where:{id:serviceId||'',tenantId,active:true}});
    if(!service||!expressionLine({service}))throw Error('Choose the expression service the customer approved.');
    const price=await getServicePrice(tenantId,locationId,service.id);
    if(!price)throw Error('Review this service price before charging.');
    await tx.ticketLine.update({where:{id:ticket.lines[0].id},data:{serviceId:service.id,description:service.name,commissionPct:service.commissionPct,unitPriceCents:price.finalPriceCents,totalCents:price.finalPriceCents}});
    await refreshAnalTotal(tx,ticket,await workflowSettings(tenantId,tx));
   }else if(ticket.lines[0].totalCents!==0)throw Error('Review the existing charge before recording a courtesy service.');
  }else if(decision!=='DISMISS')throw Error('Refresh to review the updated service result.');
  await tx.auditEntry.create({data:{tenantId,actorType:'EMPLOYEE',actorUserId:userId,entityType:'TICKET',entityId:ticketId,action:'ANAL_FRONT_DECISION',summary:decision==='ACKNOWLEDGE_CLOSED'?'Front desk acknowledged an old notice without changing the ticket.':'Front desk recorded the expression discussion.',details:{petId,decision,result:notice.result}}});
  await tx.tenantSetting.delete({where:{tenantId_settingKey:key}});
 });
}
// FRONT DESK EXPRESSION DECISION ENDS HERE

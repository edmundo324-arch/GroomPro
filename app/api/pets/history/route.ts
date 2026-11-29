import {NextRequest,NextResponse} from 'next/server';
import {appointmentServiceType,presentationKey} from '@/src/lib/calendar-presentation';
import {customerStates} from '@/src/lib/appointment-customer-state';
import {db} from '@/src/lib/db';
import {withRequestPolicy} from '@/src/lib/request-policy';
async function handle(r:NextRequest){
 const tenantId=r.headers.get('x-tenant-id')||r.cookies.get('groompro_tenant')?.value||process.env.GROOMPRO_DEV_TENANT_ID||'',petId=r.nextUrl.searchParams.get('petId')||'';
 if(!await db.pet.findFirst({where:{id:petId,tenantId}}))return NextResponse.json({error:'Pet not found.'},{status:404});
 const after=r.nextUrl.searchParams.get('after')||'';
 const tickets=await db.ticket.findMany({where:{tenantId,OR:[{pets:{some:{petId}}},{lines:{some:{petId}}}]},select:{id:true,customerId:true,orderNumber:true,status:true,createdAt:true,scheduledStart:true,checkedInAt:true,pickupAt:true,closedAt:true,bookingDecision:true,bookingSource:true,presentationServiceType:true,displayStatus:true,noShowFeeProcessedAt:true,pets:{select:{pet:{select:{id:true}}}},lines:{select:{petId:true,serviceId:true,lineType:true,description:true,role:true,packageName:true}},customer:{select:{firstName:true,lastName:true}}},orderBy:[{createdAt:'desc'},{id:'desc'}],...(after?{cursor:{id:after},skip:1}:{}),take:51});
 const page=tickets.slice(0,50);
 const history=page.length?(await customerStates(tenantId,page)).map(ticket=>{
  const status=ticket.noShowFeeProcessedAt?'NO_SHOW':ticket.status;
  return {id:ticket.id,customer:ticket.customer,orderNumber:ticket.orderNumber,scheduledStart:ticket.scheduledStart,status,
   previewStage:presentationKey({...ticket,status}),presentationCategory:appointmentServiceType(ticket)};
 }):[];
 return NextResponse.json({tickets:history,next:tickets.length>50?tickets[49].id:null},{headers:{'Cache-Control':'no-store'}});
}
export const GET=withRequestPolicy(handle,{feature:'PETS'});

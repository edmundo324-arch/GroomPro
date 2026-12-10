import {requestLocation} from '@/src/lib/request-location';
import {withRequestPolicy} from '@/src/lib/request-policy';
import {customerContactFeature,isFeatureEnabled} from '@/src/lib/feature-access';
import {NextRequest,NextResponse} from 'next/server';import {db} from '@/src/lib/db';import {reportCardText} from '@/src/lib/report-card';import {smsConfigured,sendCustomerSms,TextingPlanError} from '@/src/lib/sms';import {getActiveEmployeeSession} from '@/src/lib/employee-session';import {writeAudit} from '@/src/lib/audit';
const tenant=(r:NextRequest)=>r.headers.get('x-tenant-id')||process.env.GROOMPRO_DEV_TENANT_ID||'';
async function handlePolicyGET(r:NextRequest){const tenantId=tenant(r);if(!tenantId)return NextResponse.json({error:'Business context required.'},{status:401});const locationId=await requestLocation(r,tenantId);const ticket=locationId&&await db.ticket.findFirst({where:{locationId,id:r.nextUrl.searchParams.get('ticketId')||'',tenantId},include:{pets:{include:{pet:true}},lines:{include:{service:true}},customer:{include:{phones:{where:{smsEnabled:true},orderBy:{isPrimary:'desc'}}}}}});if(!ticket)return NextResponse.json({error:'Ticket not found.'},{status:404});return NextResponse.json({body:reportCardText(ticket),pets:ticket.pets.map(p=>({id:p.pet.id,name:p.pet.name})),phones:ticket.customer.phones,configured:(await smsConfigured(tenantId)),textingEnabled:await isFeatureEnabled(tenantId,customerContactFeature)})}
async function handlePolicyPOST(r:NextRequest){const tenantId=tenant(r),sid=r.cookies.get('groompro_session')?.value,session=tenantId&&sid?await getActiveEmployeeSession(tenantId,sid):null;if(!session)return NextResponse.json({error:'Employee PIN is required.'},{status:401});try{const b=await r.json();
if(b.action!=='SEND_SMS'||!b.phoneId||typeof b.body!=='string'||!b.body.trim()||b.body.length>1600)
 return NextResponse.json({error:'Reopen the report card and choose a number to send a text.'},{status:400});
const locationId=await requestLocation(r,tenantId);
const ticket=locationId&&await db.ticket.findFirst({where:{id:String(b.ticketId),tenantId,locationId}});
if(!await isFeatureEnabled(tenantId,customerContactFeature)||!await smsConfigured(tenantId))
 return NextResponse.json({error:'Texting is unavailable. No text was sent.'},{status:403});
if(!ticket)throw Error('Ticket not found.');const result=await sendCustomerSms({tenantId,customerId:ticket.customerId,ticketId:ticket.id,phoneId:String(b.phoneId||''),body:String(b.body||''),subject:'Grooming report card'});await writeAudit({tenantId,actorUserId:session.user.id,entityType:'COMMUNICATION',entityId:result.communication.id,customerId:ticket.customerId,action:'REPORT_CARD',summary:result.message,details:{ticketId:ticket.id,deliveryStatus:result.communication.deliveryStatus}});return NextResponse.json(result)}catch(e){return NextResponse.json({error:e instanceof TextingPlanError?e.message:String(e)},{status:e instanceof TextingPlanError?403:400})}}

export const GET=withRequestPolicy(handlePolicyGET, {feature:'TICKETS'});
export const POST=withRequestPolicy(handlePolicyPOST, {feature:'TICKETS'});

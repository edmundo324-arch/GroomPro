import {Prisma} from '@prisma/client';
import {sendCustomerEmail} from '@/src/lib/customer-email';
import {withRequestPolicy} from '@/src/lib/request-policy';
import {moduleDenial} from '@/src/lib/module-entitlement';
import {writeAudit} from '@/src/lib/audit';
import {getActiveEmployeeSession} from '@/src/lib/employee-session';
import {sendCustomerSms,TextingPlanError} from '@/src/lib/sms';
import {customerContactFeature,isFeatureEnabled} from '@/src/lib/feature-access';
import {normalizePhone} from '@/src/lib/customer';
import {NextRequest,NextResponse} from "next/server";
import {db} from "@/src/lib/db";
async function tenant(r:NextRequest){const explicit=r.headers.get("x-tenant-id")||r.cookies.get("groompro_tenant")?.value||process.env.GROOMPRO_DEV_TENANT_ID||null;return explicit}
async function handlePolicyGET(r:NextRequest){const denial=await moduleDenial(r,'MESSAGING');if(denial)return denial;const t=await tenant(r);if(!t)return NextResponse.json({error:"Business setup is not complete yet."},{status:503});const customerId=r.nextUrl.searchParams.get('customerId');const campaignsOnly=r.nextUrl.searchParams.get('campaigns')==='1';
 const scope=customerId?Prisma.sql`AND c.customerId=${customerId}`:Prisma.empty;
 // Receipts also identify older replacement campaigns whose communication IDs look like ordinary messages.
 const receipt=Prisma.sql`EXISTS (SELECT 1 FROM TenantSetting s WHERE s.tenantId=c.tenantId
   AND s.settingKey LIKE 'CAMPAIGN!_DELIVERY:%' ESCAPE '!' AND JSON_UNQUOTE(JSON_EXTRACT(s.value,'$.id'))=c.id)`;
 const hits=await db.$queryRaw<{id:string;isCampaign:bigint|number}[]>(Prisma.sql`
   SELECT c.id, ${campaignsOnly?Prisma.sql`1`:receipt} AS isCampaign FROM Communication c
   WHERE c.tenantId=${t} ${scope} ${campaignsOnly?Prisma.sql`AND ${receipt}`:Prisma.empty}
   ORDER BY c.createdAt DESC,c.id DESC LIMIT 100`);
 const campaignIds=new Set(hits.filter(hit=>Number(hit.isCampaign)===1).map(hit=>hit.id));
 const rows=await db.communication.findMany({where:{tenantId:t,...(customerId?{customerId}:{}),id:{in:hits.map(hit=>hit.id)}},include:{customer:{select:{firstName:true,lastName:true}}},orderBy:[{createdAt:'desc'},{id:'desc'}]});
 return NextResponse.json({communications:rows.map(row=>({...row,isCampaign:campaignIds.has(row.id)})),textingEnabled:await isFeatureEnabled(t,customerContactFeature)})}
async function handlePolicyPOST(r:NextRequest){const denial=await moduleDenial(r,'MESSAGING');if(denial)return denial;const t=await tenant(r);if(!t)return NextResponse.json({error:'Business context required.'},{status:401});const sid=r.cookies.get('groompro_session')?.value,session=sid?await getActiveEmployeeSession(t,sid):null;if(!session)return NextResponse.json({error:'Employee PIN is required.'},{status:401});try{const b=await r.json();if(b.channel==='EMAIL'){const result=await sendCustomerEmail({tenantId:t,subject:b.subject,customerId:String(b.customerId||''),body:String(b.body||''),expectedRecipient:b.expectedRecipient});await writeAudit({tenantId:t,actorUserId:session.user.id,entityType:'COMMUNICATION',entityId:result.communication.id,customerId:result.communication.customerId||undefined,action:'EMAIL_'+result.communication.deliveryStatus,summary:result.message});return NextResponse.json(result,{status:201})}if(b.channel&&b.channel!=='SMS')throw Error('Choose SMS or email.');let phoneId=b.phoneId;if(b.toAddress){const phone=await db.customerPhone.findFirst({where:{tenantId:t,customerId:String(b.customerId),normalized:normalizePhone(String(b.toAddress)),smsEnabled:true}});if(!phone)throw Error('Choose a phone number from this customer’s profile that has texting enabled.');phoneId=phone.id}const result=await sendCustomerSms({tenantId:t,customerId:String(b.customerId||''),phoneId,body:String(b.body||''),expectedRecipient:b.expectedRecipient});await writeAudit({tenantId:t,actorUserId:session.user.id,entityType:"COMMUNICATION",entityId:result.communication.id,customerId:String(b.customerId),action:"MESSAGE",summary:result.message});return NextResponse.json(result,{status:201})}catch(e){return NextResponse.json({error:e instanceof TextingPlanError?e.message:String(e)},{status:e instanceof TextingPlanError?403:400})}}

export const GET=withRequestPolicy(handlePolicyGET, {feature:'MESSAGING'});
export const POST=withRequestPolicy(handlePolicyPOST, {feature:'MESSAGING'});

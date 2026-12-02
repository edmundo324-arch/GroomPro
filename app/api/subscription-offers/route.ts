import {NextRequest,NextResponse} from 'next/server';
import {db} from '@/src/lib/db';
import {platformSession,isPlatformAdmin} from '@/src/lib/platform-access';
import {withRequestPolicy} from '@/src/lib/request-policy';
import {salesCatalogUpdate,emptySalesCatalog,offerEnds,type SalesCatalog} from '@/src/lib/subscription-offers';

const catalogId='groompro-platform-sales-catalog';
const termsKey='SUBSCRIPTION_OFFER_REQUEST';
async function handle(req:NextRequest){
 const s=await platformSession(req);
 if(!s||!['PLATFORM_OWNER','DEVELOPER','ADMIN'].includes(s.user.role))return NextResponse.json({error:'Sign in as a business administrator to view subscription offers.'},{status:403});
 const admin=isPlatformAdmin(s),tenantId=s.tenantId;
 const where={tenantId_settingKey:{tenantId,settingKey:termsKey}};
 if(req.method==='GET'){
 const request=await db.tenantSetting.findUnique({where});
 const catalog=admin?await db.tenantSetting.findUnique({where:{id:catalogId}}):null;
 return NextResponse.json({request:request?.value??null,...(admin?{catalog:catalog?.value??emptySalesCatalog}:{})},{headers:{'Cache-Control':'no-store'}});
 }
 const b=await req.json();
 if(!admin&&!['QUOTE','REQUEST'].includes(b.action))return NextResponse.json({error:'Platform administrator access required.'},{status:403});
 try{
 const result=await db.$transaction(async tx=>{
 if(['QUOTE','REQUEST'].includes(b.action)){
 const row=await tx.tenantSetting.findUnique({where:{id:catalogId}});
 const offer=(row?.value as unknown as SalesCatalog)?.offers.find(o=>o.code===String(b.code).trim().toUpperCase()&&o.active);
 const plan=offer&&await tx.subscriptionPlan.findUnique({where:{code:offer.plan}});
 if(!offer||!plan?.active)throw Error('This offer code is unavailable. Check the code with PoodleMeIn.');
 const quote={revision:(row!.value as unknown as SalesCatalog).revision,offer,planName:plan.name,regularCents:plan.monthlyCents};
 if(b.action==='QUOTE')return {quote};
 if(b.revision!==(row!.value as unknown as SalesCatalog).revision||b.regularCents!==plan.monthlyCents)throw Error('The offer changed. Review the price again.');
 const existing=await tx.tenantSetting.findUnique({where});
 if(existing)throw Error('This business already has an offer request. Review it before requesting another.');
 const now=new Date(),request={...quote,requestedAt:now.toISOString(),status:'Requested'};
 await tx.tenantSetting.create({data:{tenantId,settingKey:termsKey,value:request}});
 return {request};
 }
 if(b.action==='START_OFFER'){
 const row=await tx.tenantSetting.findUnique({where}),terms=row?.value as any;
 if(!row||terms?.status!=='Requested')throw Error('Choose a pending offer request for this business.');
 const plan=await tx.subscriptionPlan.findUnique({where:{code:terms.offer.plan}});
 if(!plan?.active)throw Error('This plan is no longer available.');
 const now=new Date(),end=offerEnds(now,terms.offer),request={...terms,status:'Active',startedAt:now.toISOString(),endsAt:end.toISOString()};
 const updated=await tx.tenantSetting.updateMany({where:{id:row.id,value:{equals:row.value as any}},data:{value:request}});
 if(!updated.count)throw Error('This request has already changed. Reload to see its status.');
 const sub=await tx.subscription.findUnique({where:{tenantId}});
 if(sub?.externalId)throw Error('This subscription has a billing provider. Apply the offer through that provider before changing the plan.');
 await tx.subscription.upsert({where:{tenantId},create:{tenantId,plan:plan.code,status:'active',startedAt:now,renewsAt:end},update:{plan:plan.code,status:'active',startedAt:now,renewsAt:end,cancelledAt:null}});
 await tx.auditEntry.create({data:{tenantId,actorType:'EMPLOYEE',actorUserId:s.user.id,entityType:'TENANT',entityId:tenantId,action:'SUBSCRIPTION',summary:'Started promotional subscription '+terms.offer.code,details:request}});
 return {request};
 }
 if(!['MODULE_RATES','PROMOTION'].includes(b.action))throw Error('Choose a sales pricing action.');
 const row=await tx.tenantSetting.upsert({where:{id:catalogId},create:{id:catalogId,tenantId,settingKey:'PLATFORM_SALES_CATALOG',value:emptySalesCatalog},update:{}});
 const [features,plans]=await Promise.all([tx.featureModule.findMany({where:{active:true},select:{code:true}}),tx.subscriptionPlan.findMany({where:{active:true},select:{code:true}})]);
 const catalog=salesCatalogUpdate(row.value as unknown as SalesCatalog,b,features.map(x=>x.code),plans.map(x=>x.code));
 const saved=await tx.tenantSetting.updateMany({where:{id:catalogId,value:{equals:row.value as any}},data:{value:catalog}});
 if(!saved.count)throw Error('Another developer changed pricing. Reload before saving.');
 return {catalog};
 });
 return NextResponse.json(result);
 }catch(e){return NextResponse.json({error:(e as Error).message},{status:400});}
}
export const GET=withRequestPolicy(handle,{configure:true});
export const POST=withRequestPolicy(handle,{configure:true});

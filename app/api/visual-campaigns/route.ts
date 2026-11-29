import {isFeatureEnabled} from '@/src/lib/feature-access';
import {moduleDenial} from '@/src/lib/module-entitlement';
import {libraryKey} from '@/src/lib/business-libraries';
import {libraryWithReminderTemplates} from '@/src/lib/reminder-templates';
import {NextRequest,NextResponse} from 'next/server';
import {db} from '@/src/lib/db';
import {platformSession} from '@/src/lib/platform-access';
import {withRequestPolicy} from '@/src/lib/request-policy';
import {readAppointmentMessageSettings} from '@/src/lib/appointment-message-store';
import {campaignKey,editLibrary,emptyLibrary,templateBodies,type Library} from '@/src/lib/visual-campaign';
import {readLibrary} from '@/src/lib/visual-campaign-delivery';

async function handle(req:NextRequest){
 const session=await platformSession(req);
 if(!session||!['PLATFORM_OWNER','DEVELOPER','ADMIN','MANAGER'].includes(session.user.role))return NextResponse.json({error:'Sign in as an owner or manager to manage campaigns.'},{status:403});
 const denial=await moduleDenial(req,'MESSAGING');if(denial)return denial;
 const {tenantId}=session;
 if(!await isFeatureEnabled(tenantId,'VISUAL_CAMPAIGNS'))return NextResponse.json({error:'This subscription does not include Campaign Builder.'},{status:403});
 if(req.method==='GET'){
 const [library,settings,wording]=await Promise.all([readLibrary(db,tenantId),readAppointmentMessageSettings(tenantId),db.tenantSetting.findUnique({where:{tenantId_settingKey:{tenantId,settingKey:libraryKey('message-templates')}}})]);
 return NextResponse.json({library,templates:templateBodies(settings.policy),wording:libraryWithReminderTemplates(wording?.value).rows.filter((r:any)=>r.active),channels:settings.policy.channels},{headers:{'Cache-Control':'no-store'}});
 }
 const input=await req.json();
 try{
 const library=await db.$transaction(async tx=>{
 const where={tenantId_settingKey:{tenantId,settingKey:campaignKey}};
 const row=await tx.tenantSetting.upsert({where,create:{tenantId,settingKey:campaignKey,value:emptyLibrary},update:{}});
 const next=editLibrary(row.value as unknown as Library,input);
 const result=await tx.tenantSetting.updateMany({where:{id:row.id,value:{equals:row.value as any}},data:{value:next}});
 if(result.count!==1)throw Error('Another employee changed these campaigns. Reopen the builder to continue.');
 return next;
 });
 return NextResponse.json({library});
 }catch(e){return NextResponse.json({error:(e as Error).message},{status:400});}
}
export const GET=withRequestPolicy(handle,{configure:true});
export const PUT=withRequestPolicy(handle,{configure:true});

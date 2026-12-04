import {withRequestPolicy} from '@/src/lib/request-policy';
import {manufacturerColors} from '@/src/lib/manufacturer-colors';
import {NextRequest,NextResponse} from 'next/server';import {db} from '@/src/lib/db';import {getActiveEmployeeSession} from '@/src/lib/employee-session';import {workflowSettings,workflowDefaults,validateWorkflow} from '@/src/lib/workflow-settings';import {appearanceKeys,mayPersonalize,employeeAppearance} from '@/src/lib/appearance-settings';import {writeAudit} from '@/src/lib/audit';
async function handlePolicyPUT(r:NextRequest){const tenantId=r.headers.get('x-tenant-id')||process.env.GROOMPRO_DEV_TENANT_ID||'',sid=r.cookies.get('groompro_session')?.value||'',session=tenantId&&sid?await getActiveEmployeeSession(tenantId,sid):null;if(!session)return NextResponse.json({error:'Employee PIN is required.'},{status:401});try{const b=await r.json(),s=b.scope==='PERSONAL'?await employeeAppearance(tenantId,session.user):await workflowSettings(tenantId),personal=b.scope==='PERSONAL';if(personal?!mayPersonalize(s,session.user):!['PLATFORM_OWNER','DEVELOPER','ADMIN'].includes(session.user.role))return NextResponse.json({error:'Administrator permission is required.'},{status:403});const settingKey=personal?'APPEARANCE:'+session.user.id:'WORKFLOW';if(personal&&b.reset&&b.reset!=='COLORS'){await db.tenantSetting.deleteMany({where:{tenantId,settingKey}})}else{const base=b.reset==='APPLICATION'?{...workflowDefaults,...Object.fromEntries(appearanceKeys.map(k=>[k,(s as any)[k]])),appearanceRoles:s.appearanceRoles,appearanceEmployees:s.appearanceEmployees}:s;const source=b.reset==='COLORS'?{...base,statusStyles:await manufacturerColors()}:b.reset==='APPEARANCE'?{...workflowDefaults,statusStyles:await manufacturerColors()}:b.settings||base;const selected=Object.fromEntries(appearanceKeys.map(k=>[k,source[k]??(workflowDefaults as any)[k]]));const validated=validateWorkflow({...base,...selected});let value:any=validated;
 if(personal){
  const existing=(await db.tenantSetting.findUnique({where:{tenantId_settingKey:{tenantId,settingKey}}}))?.value as any;
  value={...(existing||{})};
  for(const key of appearanceKeys){
   if(JSON.stringify((validated as any)[key])!==JSON.stringify((s as any)[key]))value[key]=(validated as any)[key];
  }
  const vip=(keys:string[])=>keys.some(k=>k==='pet.vipEligible'||k==='customer.vipStatus');
  if(vip(validated.hoverFields)!==vip(s.hoverFields))value.popupVipOverride=vip(validated.hoverFields);
 }await db.tenantSetting.upsert({where:{tenantId_settingKey:{tenantId,settingKey}},create:{tenantId,settingKey,value},update:{value}})}await writeAudit({tenantId,actorUserId:session.user.id,entityType:'TENANT',entityId:tenantId,action:'APPEARANCE',summary:personal?'Updated personal appearance.':'Updated tenant appearance or application defaults.'});return NextResponse.json({ok:true})}catch(e){return NextResponse.json({error:(e as Error).message},{status:400})}}

export const PUT=withRequestPolicy(handlePolicyPUT, {});

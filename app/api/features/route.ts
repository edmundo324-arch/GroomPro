import {customerContactFeature,isFeatureEnabled} from '@/src/lib/feature-access';
import {withRequestPolicy} from '@/src/lib/request-policy';
import {NextRequest,NextResponse} from 'next/server';import {db} from '@/src/lib/db';import {platformSession,isPlatformAdmin,entitled,hasConfiguredPlan} from '@/src/lib/platform-access';
async function handlePolicyGET(request: NextRequest) {
  const session = await platformSession(request);
  if (!session) return NextResponse.json({ error: 'Employee session required' }, { status: 401 });

  const tenantId = request.nextUrl.searchParams.get('tenantId') || session.tenantId;
  const platform = isPlatformAdmin(session);
  if (tenantId !== session.tenantId && !platform) {
    return NextResponse.json({ error: 'PoodleMeIn administrator required.' }, { status: 403 });
  }

  const catalog = await db.featureModule.findMany({ where: { active: true }, orderBy: { name: 'asc' } });
  const features = await Promise.all(catalog.map(async feature => ({
    ...feature,
    enabled: await isFeatureEnabled(tenantId, feature.code),
    platformOnly: !platform && ([customerContactFeature, 'VISUAL_CAMPAIGNS'].includes(feature.code) ||
      (feature.code==='SEVEN_STAGE_GROOMING'&&!await entitled(tenantId,feature.code))),
  })));
  return NextResponse.json({ features });
}
async function handlePolicyPUT(r:NextRequest){const s=await platformSession(r);if(!s)return NextResponse.json({error:'Employee session required'},{status:401});if(!['PLATFORM_OWNER','DEVELOPER','ADMIN','MANAGER'].includes(s.user.role))return NextResponse.json({error:'Manager access required'},{status:403});const b=await r.json(),platform=isPlatformAdmin(s),tenantId=String(b.tenantId||s.tenantId);if(tenantId!==s.tenantId&&!platform)return NextResponse.json({error:'PoodleMeIn administrator required.'},{status:403});const feature=await db.featureModule.findUnique({where:{code:String(b.featureCode)}});if(!feature?.active)return NextResponse.json({error:'Feature unavailable.'},{status:404});if([customerContactFeature,'VISUAL_CAMPAIGNS'].includes(feature.code)&&!platform)return NextResponse.json({error:'PoodleMeIn Developer access required.'},{status:403});if(feature.code==='SEVEN_STAGE_GROOMING'&&!platform&&!await entitled(tenantId,feature.code))return NextResponse.json({error:'Seven-stage care is unavailable on this plan.'},{status:403});const sub=await db.subscription.findUnique({where:{tenantId}});if(b.enabled&&sub&&await hasConfiguredPlan(tenantId)&&!platform&&!await entitled(tenantId,feature.code))return NextResponse.json({error:'Upgrade the subscription to enable this feature.'},{status:403});const existing=await db.tenantFeature.findUnique({where:{tenantId_featureCode:{tenantId,featureCode:feature.code}}});if((existing?.config as any)?.platformOverride&&!platform)return NextResponse.json({error:'This feature is controlled by PoodleMeIn administration.'},{status:403});const config=platform?{...((existing?.config as any)||{}),platformOverride:true}:undefined;const row=await db.tenantFeature.upsert({where:{tenantId_featureCode:{tenantId,featureCode:feature.code}},create:{tenantId,featureCode:feature.code,enabled:!!b.enabled,config},update:{enabled:!!b.enabled,config}});return NextResponse.json({feature:row})}

export const GET=withRequestPolicy(handlePolicyGET, {configure:true});
export const PUT=withRequestPolicy(handlePolicyPUT, {configure:true});

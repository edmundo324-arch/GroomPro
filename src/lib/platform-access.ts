import {isPlatformRole} from '@/src/lib/roles';
import {NextRequest} from 'next/server';import {getActiveEmployeeSession} from './employee-session';import {db} from './db';
export async function platformSession(r:NextRequest){const tenantId=r.headers.get('x-tenant-id')||r.cookies.get('groompro_tenant')?.value||process.env.GROOMPRO_DEV_TENANT_ID||'',sid=r.cookies.get('groompro_session')?.value||'';return tenantId&&sid?getActiveEmployeeSession(tenantId,sid):null}
export function isPlatformAdmin(s:any){return !!s && isPlatformRole(s.user.role)}
export async function entitled(tenantId:string,code:string){const override=await db.tenantFeature.findUnique({where:{tenantId_featureCode:{tenantId,featureCode:code}}});if(override&&(override.config as any)?.platformOverride)return override.enabled;const subscription=await db.subscription.findUnique({where:{tenantId}});if(!subscription||subscription.status!=='active')return false;if(override?.enabled&&Number.isInteger((override.config as any)?.monthlyAddon?.cents))return true;return !!await db.planFeature.findUnique({where:{planCode_featureCode:{planCode:subscription.plan,featureCode:code}}})}

export const customerContactFeature = 'CUSTOMER_TEXT_CALL';

export async function hasConfiguredPlan(tenantId:string){const sub=await db.subscription.findUnique({where:{tenantId}});return !!sub&&!!await db.planFeature.count({where:{planCode:sub.plan,featureCode:{not:customerContactFeature}}})}

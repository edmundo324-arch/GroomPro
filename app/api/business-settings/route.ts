import {withRequestPolicy} from '@/src/lib/request-policy';
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/src/lib/db";
import { getActiveEmployeeSession } from "@/src/lib/employee-session";

const COOKIE = "groompro_session";
const tenantFrom = (r: NextRequest) => r.headers.get("x-tenant-id") || process.env.GROOMPRO_DEV_TENANT_ID || "";
async function sessionFor(r: NextRequest) {
  const tenantId = tenantFrom(r); const sessionId = r.cookies.get(COOKIE)?.value || "";
  return tenantId && sessionId ? getActiveEmployeeSession(tenantId, sessionId) : null;
}

const allowed = new Set(["primaryColor", "secondaryColor", "readyColor", "vipAvailableEmoji", "vipNotAvailableEmoji", "readyMessageVipGrooming", "readyMessageVipFullWash", "readyMessageNonVip"]);
const canManage=(role:string)=>['PLATFORM_OWNER','DEVELOPER','ADMIN','MANAGER'].includes(role);

async function handlePolicyGET(request: NextRequest) {
  const session = await sessionFor(request);
  if (!session) return NextResponse.json({ error: "Employee session required" }, { status: 401 });
  const settings = await db.tenantSetting.findMany({ where: { tenantId: session.tenantId, settingKey:{in:[...allowed]}, NOT: [{settingKey:{startsWith:"EMPLOYEE_HR:"}},{settingKey:{startsWith:"EMPLOYEE_PAY_METHOD:"}},{settingKey:"PAYROLL_PAY_METHOD_SETTINGS"},{settingKey:{startsWith:"EMPLOYEE_PIN_VAULT:"}},{settingKey:"IMPORT_ENCRYPTION_KEY"}] } });
  return NextResponse.json({ canManage:canManage(session.user.role), settings: Object.fromEntries(settings.filter(s=>allowed.has(s.settingKey)).map(s => [s.settingKey, s.value])) },{headers:{"Cache-Control":"private, no-store"}});
}

async function handlePolicyPUT(request: NextRequest) {
  const session = await sessionFor(request);
  if (!session) return NextResponse.json({ error: "Employee session required" }, { status: 401 });
  if (!canManage(session.user.role)) return NextResponse.json({ error: "Manager access required" }, { status: 403 });
  const body = await request.json();
  if (!body.key) return NextResponse.json({ error: "Setting key is required" }, { status: 400 });
  if (!allowed.has(body.key)) return NextResponse.json({ error: "Unsupported business setting" }, { status: 400 });
  const setting = await db.tenantSetting.upsert({ where: { tenantId_settingKey: { tenantId: session.tenantId, settingKey: body.key } }, update: { value: body.value }, create: { tenantId: session.tenantId, settingKey: body.key, value: body.value } });
  return NextResponse.json({ setting });
}

export const GET=withRequestPolicy(handlePolicyGET, {configure:true});
export const PUT=withRequestPolicy(handlePolicyPUT, {configure:true});

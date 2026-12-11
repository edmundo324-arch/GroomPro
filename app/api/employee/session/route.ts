import {deviceApproved,deviceApprovalCookie} from '@/src/lib/device-authorization';
import {isPlatformRole} from '@/src/lib/roles';
import {pinVaultConfigured,pinVaultKey,sealPin,openPin} from '@/src/lib/pin-vault';
import {platformRestriction} from '@/src/lib/platform-restrictions';
import {randomBytes} from 'node:crypto';
import {writeAudit} from '@/src/lib/audit';
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/src/lib/db";
import { verifyPin, hashPinPrefixes, hasUsablePinHash } from "@/src/lib/pin";
import { createDeviceId, endEmployeeSession, getActiveEmployeeSession, startEmployeeSession } from "@/src/lib/employee-session";

import {allowPinAttempt} from "@/src/lib/pin-attempts";
import {businessId} from '@/src/lib/business-context';
import {verifyBusinessOperatorPin} from '@/src/lib/platform-business';

const SESSION_COOKIE = "groompro_session";
const DEVICE_COOKIE = "groompro_device";

async function rememberVerifiedPin(tenantId:string,user:{id:string;pinHash:string},pin:string){
  if(pinVaultConfigured())await db.$transaction(async tx=>{
    await tx.$queryRaw`SELECT id FROM Tenant WHERE id=${tenantId} FOR UPDATE`;
    if(!await tx.user.findFirst({where:{id:user.id,tenantId,pinHash:user.pinHash}}))throw Error('PIN changed. Please sign in again.');
    const settingKey=pinVaultKey(user.id),value=sealPin(pin,tenantId,user.id);
    await tx.tenantSetting.upsert({where:{tenantId_settingKey:{tenantId,settingKey}},create:{tenantId,settingKey,value},update:{value}});
  });
}

async function signedInResponse(tenantId:string,userId:string,deviceId:string,offlinePin?:unknown){
  const session = await startEmployeeSession(tenantId, userId, deviceId);
  const response = NextResponse.json({ employee: session.user, ...(offlinePin?{offlinePin}:{}) });
  const cookies = { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/" };
  response.cookies.set(DEVICE_COOKIE, deviceId, { ...cookies, maxAge: 60 * 60 * 24 * 365 });
  response.cookies.set(SESSION_COOKIE, session.id, { ...cookies, maxAge: 60 * 60 * 12 });
  return response;
}

function tenantFrom(request: NextRequest) {
  return request.headers.get("x-tenant-id") || process.env.GROOMPRO_DEV_TENANT_ID || "";
}

async function getContext(request: NextRequest) {
  const tenantId = tenantFrom(request);
  const deviceId = request.cookies.get(DEVICE_COOKIE)?.value || createDeviceId();
  const sessionId = request.cookies.get(SESSION_COOKIE)?.value || "";
  return { tenantId, deviceId, sessionId };
}

export async function GET(request: NextRequest) {
  const { tenantId, sessionId } = await getContext(request);
  if (!tenantId || !sessionId) return NextResponse.json({ employee: null });

  const session = await getActiveEmployeeSession(tenantId, sessionId);
  if (!session) return NextResponse.json({ employee: null });

  return NextResponse.json({ employee: { id: session.user.id, displayName: session.user.displayName, firstName: session.user.firstName, lastName: session.user.lastName, role: session.user.role } });
}

async function signIn(request: NextRequest) {
  const { tenantId, deviceId, sessionId } = await getContext(request);
  if (!tenantId) return NextResponse.json({ error: "Tenant context is required." }, { status: 401 });

  let body: { platformOnly?: boolean; pin?: string; automatic?: boolean; mode?: string; action?: string; requestHash?: string };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  if(body.mode==='CHECK_PREPARED_PIN'){
    const {checkPreparedPin}=await import('@/src/lib/offline-pin-server');
    const {grant,proof}=body as typeof body & {grant:any;proof:string};
    return NextResponse.json({allowed:await checkPreparedPin(request,tenantId,grant,proof)},{headers:{'Cache-Control':'no-store'}});
  }
  if(body.mode==='RESUME_OFFLINE'){
    const {resumeShift}=await import('@/src/lib/offline-pin-server');
    const input=body as typeof body & {grant:any;key:string};
    const id=await resumeShift(request,tenantId,input.grant,input.key);
    return id ? signedInResponse(tenantId,id,deviceId) : NextResponse.json({error:'Please verify this employee PIN online again.'},{status:403});
  }
  const pin = String(body.pin || "");
  if (!/^[A-Za-z0-9]{3,10}$/.test(pin)) return NextResponse.json({ error: "PIN must contain 3–10 letters or numbers." }, { status: 400 });

  if(!await allowPinAttempt(tenantId))return NextResponse.json({error:"Too many PIN attempts. Wait a minute and try again."},{status:429});
  const users = (await db.user.findMany({ where: { tenantId, active: true }, orderBy: [{ lastName: "asc" }, { firstName: "asc" }] })).filter(candidate=>hasUsablePinHash(candidate.pinHash)&&(body.mode==='QUICK_CLOCK'||!body.platformOnly||isPlatformRole(candidate.role)));
  const matches = (await Promise.all(users.map(async candidate => await verifyPin(pin,candidate.pinHash) ? candidate : null))).filter(candidate => candidate !== null);
  if(body.mode==='QUICK_CLOCK' && matches.length>1)return NextResponse.json({error:'More than one employee uses this PIN. Ask a manager to give each employee a unique PIN.'},{status:409});
  const user = matches[0];
  if(!user&&businessId(tenantId)&&body.mode!=='APPROVAL'&&body.mode!=='QUICK_CLOCK'){
    if(body.automatic)return NextResponse.json({pending:true,message:'Press Continue to verify this PIN.'},{status:202});
    const match=await verifyBusinessOperatorPin(db,tenantId,pin);
    if(match){
      await rememberVerifiedPin(match.home.tenantId,match.home,pin);
      return signedInResponse(tenantId,match.operator.id,deviceId);
    }
  }
  if (!user) return NextResponse.json({ error: "Employee PIN not recognized." }, { status: 401 });

  if(!isPlatformRole(user.role)&&!await deviceApproved(tenantId,deviceId,request.cookies.get(deviceApprovalCookie)?.value||''))return NextResponse.json({deviceVerificationRequired:true,error:'The owner needs to verify this device by email before employee PINs can be used.'},{status:401});
  const restriction=await platformRestriction(tenantId,user.id);
  if(restriction&&!isPlatformRole(user.role))return NextResponse.json({error:restriction},{status:403});
  if(body.mode==='QUICK_CLOCK'){
    if(body.action!=='IN'&&body.action!=='OUT'&&body.action!=='BREAK_START'&&body.action!=='BREAK_END')return NextResponse.json({error:'Choose Clock In, Start Break, End Break, or Clock Out.'},{status:400});
    const {recordQuickPunch}=await import('@/src/lib/quick-punch');
    return recordQuickPunch(request,tenantId,user,body.action);
  }
  if(body.automatic){
    const pending=()=>NextResponse.json({pending:true,message:'Finish entering your PIN, then press Enter or Continue.'},{status:202});
    if(matches.length!==1)return pending();
    for(const candidate of users){
      if(candidate.id===user.id)continue;
      if(Array.isArray(candidate.pinPrefixHashes)){
        for(const hash of candidate.pinPrefixHashes)if(await verifyPin(pin,hash as string))return pending();
        continue;
      }
      // The maximum-length exact match cannot be the beginning of a longer PIN.
      if(pin.length===10)continue;
      if(body.mode!=='APPROVAL'||!pinVaultConfigured())return pending();
      const record=await db.tenantSetting.findUnique({where:{tenantId_settingKey:{tenantId,settingKey:pinVaultKey(candidate.id)}}});
      let existing:string;
      try{existing=openPin(record?.value,tenantId,candidate.id)}catch{return pending()}
      if(!await verifyPin(existing,candidate.pinHash))return pending();
      if(existing.startsWith(pin))return pending();
      await db.user.updateMany({where:{tenantId,id:candidate.id,pinHash:candidate.pinHash},data:{pinPrefixHashes:await hashPinPrefixes(existing)}});
    }
  }
  if(!Array.isArray(user.pinPrefixHashes))await db.user.updateMany({where:{id:user.id,tenantId,pinHash:user.pinHash},data:{pinPrefixHashes:await hashPinPrefixes(pin)}});
  await rememberVerifiedPin(tenantId,user,pin);
  if(body.mode==='APPROVAL'){
    if(!['PLATFORM_OWNER','DEVELOPER','ADMIN','MANAGER'].includes(user.role))return NextResponse.json({error:'Enter an administrator or manager PIN.'},{status:403});
    const working=await db.employeeSession.findFirst({where:{id:sessionId,tenantId,deviceId,endedAt:null,user:{active:true}}});
    if(!working || !/^[a-f0-9]{64}$/.test(body.requestHash||''))return NextResponse.json({error:'Your working session changed. Sign in and try the action again.'},{status:401});
    const approval=await db.actionApproval.create({data:{id:randomBytes(32).toString('hex'),tenantId,sessionId,deviceId,approverId:user.id,requestHash:body.requestHash!,expiresAt:new Date(Date.now()+120000)}});
    await writeAudit({tenantId,actorUserId:user.id,entityType:'USER',entityId:working.userId,action:'APPROVE_ACTION',summary:'Approved one protected action without switching the working employee.',details:{workingEmployeeId:working.userId,approvalId:approval.id,requestHash:body.requestHash}});
    return NextResponse.json({approval:approval.id});
  }
  const offlinePin=(body as {prepareOfflinePin?:boolean}).prepareOfflinePin && !isPlatformRole(user.role)
    ? await (await import('@/src/lib/offline-pin-server')).issueShiftGrant(request,tenantId,deviceId,user) : undefined;
  return signedInResponse(tenantId,user.id,deviceId,offlinePin);
}

export async function POST(request:NextRequest){
  try{return await signIn(request)}catch(error){
    if(error instanceof Error&&error.message==='PIN changed. Please sign in again.')return NextResponse.json({error:error.message},{status:409});
    // Keep credentials and database details out of both the response and logs.
    const code=typeof (error as any)?.code==='string'&&(error as any).code.match(/^(P\d{4}|E[A-Z_]+)$/)?(error as any).code:'UNEXPECTED';
    console.error('Employee sign-in failed',{code});
    return NextResponse.json({error:'PoodleMeIn could not finish checking employee access. Wait a moment and try again. If this continues, ask PoodleMeIn support to check the sign-in service.',code:'SIGN_IN_UNAVAILABLE'},{status:503,headers:{'Cache-Control':'no-store'}});
  }
}

export async function DELETE(request: NextRequest) {
  const { tenantId, sessionId } = await getContext(request);
  if (tenantId && sessionId) await endEmployeeSession(tenantId, sessionId);
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, "", { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 0 });
  return response;
}

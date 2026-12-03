import {createHmac,timingSafeEqual} from 'node:crypto';
import {NextRequest} from 'next/server';
import {db} from './db';
import {requestLocation} from './request-location';
import {deviceApproved,deviceApprovalCookie} from './device-authorization';
import {isPlatformRole} from './roles';
import {workflowSettings} from './workflow-settings';
import {platformRestriction} from './platform-restrictions';
import {offlineAction,offlineTargetKey} from './offline-actions';
import {shiftMaterial,type ShiftGrant,type ShiftSignature} from './offline-pin-proof';


function secret(pinHash:string,device:string,g:ShiftGrant){
  return createHmac('sha256',pinHash).update(JSON.stringify(['shop PIN grant',device,g.tenantId,g.locationId,g.employeeId,g.role,g.issuedAt??g.expires,g.idleMinutes])).digest();
}
function matches(hex:unknown,bytes:Buffer){
  return typeof hex==='string' && /^[a-f0-9]{64}$/.test(hex) && timingSafeEqual(Buffer.from(hex,'hex'),bytes);
}
export async function issueShiftGrant(request:NextRequest,tenantId:string,device:string,user:{id:string;role:string;pinHash:string;locationId?:string|null}){
  if(isPlatformRole(user.role))return;
  const locationId=await requestLocation(request,tenantId);
  const settings=await workflowSettings(tenantId);
  if(!locationId || user.locationId && user.locationId!==locationId || settings.securityMode==='PER_ACTION')return;
  const grant={tenantId,locationId,employeeId:user.id,role:user.role,issuedAt:Date.now(),idleMinutes:settings.inactivityMinutes||30};
  return {grant,key:secret(user.pinHash,device,grant).toString('hex')};
}
async function lookup(request:NextRequest,tenantId:string,g:ShiftGrant){
  const device=request.cookies.get('groompro_device')?.value;
  if(!device || !g || g.tenantId!==tenantId || !Number.isSafeInteger(g.issuedAt??g.expires) ||
    typeof g.employeeId!=='string'|| typeof g.locationId!=='string'||g.locationId!==await requestLocation(request,tenantId))return;
  const user=await db.user.findFirst({where:{id:g.employeeId,tenantId,active:true},select:{id:true,tenantId:true,locationId:true,firstName:true,lastName:true,displayName:true,role:true,pinHash:true,active:true}});
  if(!user?.pinHash || user.role!==g.role || isPlatformRole(user.role) || user.locationId && user.locationId!==g.locationId ||
    !await deviceApproved(tenantId,device,request.cookies.get(deviceApprovalCookie)?.value||'') ||
    await platformRestriction(tenantId,user.id) || (await workflowSettings(tenantId)).securityMode==='PER_ACTION')return;
  const {pinHash,...identity}=user;
  return {device,user:identity,key:secret(pinHash,device,g)};
}
export async function checkPreparedPin(request:NextRequest,tenantId:string,g:ShiftGrant,proof:string){
  const actor=await lookup(request,tenantId,g);
  return !!actor && matches(proof,createHmac('sha256',actor.key).update('prepared-pin-access-check').digest());
}
export async function resumeShift(request:NextRequest,tenantId:string,g:ShiftGrant,key:string){
  const actor=await lookup(request,tenantId,g);
  return actor && matches(key,actor.key)?actor.user.id:null;
}
export async function replayShift(request:NextRequest,tenantId:string){
  let proof:ShiftSignature,meta:any;
  try{proof=JSON.parse(request.headers.get('x-pmi-shift')||'');meta=JSON.parse(decodeURIComponent(request.headers.get('x-groompro-offline')||''))}catch{return}
  if(!proof?.grant||!meta||meta.live||meta.employeeId!==proof.grant.employeeId||meta.locationId!==proof.grant.locationId||meta.tenantId!==tenantId||
    request.headers.has('x-groompro-approval')||request.headers.has('x-groompro-scheduling-overrides')||request.headers.has('x-groompro-attendance-choice'))return;
  const actor=await lookup(request,tenantId,proof.grant);
  if(!actor)return;
  const body=await request.clone().text(), url=request.nextUrl;
  let parsed;
  try{parsed=JSON.parse(body)}catch{return}
  const action=offlineAction(url,request.method,parsed);
  if(!action)return;
  const material=shiftMaterial(proof.grant,meta.id,request.method,url.pathname+url.search,body,meta.createdAt,proof.base,proof.follows);
  if(!matches(proof.signature,createHmac('sha256',actor.key).update(material).digest()))return;
  if((meta.version??null)!==proof.base){
    if(!action.target||!proof.follows)return;
    const receipt=await db.posOperation.findUnique({where:{tenantId_requestKey:{tenantId,requestKey:'offline:'+proof.follows}}});
    const versions=(receipt?.response as any)?.offlineVersions;
    if(!versions || versions[offlineTargetKey(action.target)]!==meta.version)return;
  }
  return {id:'offline:'+meta.id,deviceId:actor.device,userId:actor.user.id,user:actor.user};
}

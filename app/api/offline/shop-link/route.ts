import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/src/lib/db';
import { getActiveEmployeeSession } from '@/src/lib/employee-session';
import { requestLocation } from '@/src/lib/request-location';
import { withRequestPolicy } from '@/src/lib/request-policy';

type Signal = {from:string; description:RTCSessionDescriptionInit};
type Room = Map<string,{seen:number;device:string;mail:Signal[]}>;
const rooms = new Map<string,Room>();
const reply = (data:unknown,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'no-store'}});

async function link(request:NextRequest){
  const tenantId=request.headers.get('x-tenant-id')||request.cookies.get('groompro_tenant')?.value||process.env.GROOMPRO_DEV_TENANT_ID||'';
  const sid=request.cookies.get('groompro_session')?.value;
  const session=sid&&await getActiveEmployeeSession(tenantId,sid);
  if(!session)return reply({error:'Employee PIN is required.'},401);
  const locationId=await requestLocation(request,tenantId);
  if(!locationId)return reply({error:'Choose a shop location.'},400);
  const user=await db.user.findFirst({where:{id:session.user.id,tenantId,active:true},select:{locationId:true}});
  if(!user||(user.locationId&&user.locationId!==locationId&&!['ADMIN','PLATFORM_OWNER','DEVELOPER','MANAGER'].includes(session.user.role)))return reply({error:'Choose your assigned shop.'},403);
  const key='SHOP_HOST:'+locationId;
  const where={tenantId_settingKey:{tenantId,settingKey:key}};
  const data=await request.json();
  if(!data||typeof data.peer!=='string'||!/^[-a-f0-9]{36}$/.test(data.peer))return reply({error:'Invalid device link.'},400);
  if(data.chooseHost){
    if(!['PLATFORM_OWNER','DEVELOPER','ADMIN','MANAGER'].includes(session.user.role))return reply({error:'An owner or manager must choose the shop host.'},403);
    await db.tenantSetting.upsert({where,create:{tenantId,settingKey:key,value:session.deviceId},update:{value:session.deviceId}});
  }
  const hostDevice=(await db.tenantSetting.findUnique({where,select:{value:true}}))?.value;
  const roomKey=JSON.stringify([tenantId,locationId]),now=Date.now();
  for(const [id,room] of rooms){
    for(const [peer,record] of room)if(now-record.seen>60000)room.delete(peer);
    if(!room.size)rooms.delete(id);
  }
  const room=rooms.get(roomKey)||new Map();rooms.set(roomKey,room);
  const own=room.get(data.peer)||{device:session.deviceId,seen:now,mail:[]};
  if(own.device!==session.deviceId)return reply({error:'Device link expired.'},403);
  own.seen=now;room.set(data.peer,own);
  const host=[...room.entries()].find(([,entry])=>entry.device===hostDevice)?.[0]||null;
  if(data.to){
    const dest=room.get(data.to),desc=data.description;
    if(!dest||!(data.peer===host||data.to===host)||data.peer===data.to)return reply({error:'Shop host is unavailable.'},409);
    if(!desc||desc.type!==(data.peer===host?'answer':'offer')||typeof desc.sdp!=='string'||desc.sdp.length>20000)return reply({error:'Invalid connection offer.'},400);
    dest.mail=dest.mail.filter((m:Signal)=>m.from!==data.peer).slice(-63);
    dest.mail.push({from:data.peer,description:{type:desc.type,sdp:desc.sdp}});
    return reply({ok:true});
  }
  return reply({host,isHost:host===data.peer,mail:own.mail.splice(0)});
}
export const POST=withRequestPolicy(link,{feature:'TICKETS'});

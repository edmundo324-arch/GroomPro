import {scheduleWeekKey,scheduleSlotKey,shiftDetails} from '@/src/lib/schedule-reasons';
import {saveRosterValue} from '@/src/lib/schedule-reason-store';
import {employeeLocationContext,requireShiftLocation,saveShiftLocation,shiftLocationKey} from '@/src/lib/employee-shift-location';
import {offlineCreateId} from '@/src/lib/offline-transaction';
import {authorizeSchedule as authorize} from '@/src/lib/schedule-access';
import {validShift} from '@/src/lib/schedule-dates';
import {hidePlatformOwners,withRequestPolicy} from '@/src/lib/request-policy';
import {reconcileEmployeeAssignments} from '@/src/lib/groomer-assignment';
import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import {getActiveEmployeeSession} from "@/src/lib/employee-session";
import { db } from "@/src/lib/db";
function tenantIdFrom(r:NextRequest){return r.headers.get("x-tenant-id")||r.cookies.get("groompro_tenant")?.value||process.env.GROOMPRO_DEV_TENANT_ID||null;}
async function handlePolicyGET(r:NextRequest){const tenantId=tenantIdFrom(r);if(!tenantId)return NextResponse.json({error:"Tenant context is required."},{status:401});const rows=await db.$queryRaw<Array<Record<string,unknown>>>`SELECT s.id,s.userId,s.dayOfWeek,s.startTime,s.endTime,s.active,u.locationId AS assignedLocationId,u.firstName,u.lastName,u.role FROM EmployeeSchedule s JOIN User u ON u.id=s.userId WHERE s.tenantId=${tenantId} AND (${await hidePlatformOwners(r,tenantId)}=0 OR u.role<>'PLATFORM_OWNER') ORDER BY u.lastName,u.firstName,s.dayOfWeek`;const context=await employeeLocationContext(db,tenantId);return NextResponse.json({schedules:rows.map((row:any)=>({...row,locationId:context.shift(row.id,row.assignedLocationId)})),locations:context.locations});}
async function handlePolicyPUT(r:NextRequest){const tenantId=tenantIdFrom(r);if(!tenantId)return NextResponse.json({error:"Tenant context is required."},{status:401});const denied=await authorize(r,tenantId);if(denied)return denied;const b=await r.json();const userId=String(b.userId||"");const day=Number(b.dayOfWeek);const start=String(b.startTime||"");const end=String(b.endTime||"");if(!userId||!Number.isInteger(day)||day<0||day>6||!validShift(start,end))return NextResponse.json({error:"Valid employee, day, start time, and end time are required."},{status:400});if(start>=end)return NextResponse.json({error:"Start time must be before end time."},{status:400});const user=await db.user.findFirst({where:{id:userId,tenantId}});if(!user)return NextResponse.json({error:"Employee not found."},{status:404});try{await db.$transaction(async tx=>{await tx.$queryRaw`SELECT id FROM User WHERE tenantId=${tenantId} AND id=${userId} FOR UPDATE`;const context=await employeeLocationContext(tx,tenantId);let id=String(b.id||''),updating=!!id;if(id){const existing=await tx.$queryRaw<{id:string}[]>`SELECT id FROM EmployeeSchedule WHERE id=${id} AND userId=${userId} AND dayOfWeek=${day} AND tenantId=${tenantId} LIMIT 1`;if(!existing.length)throw Error('Schedule not found.');}else{const same=await tx.$queryRaw<{id:string}[]>`SELECT id FROM EmployeeSchedule WHERE tenantId=${tenantId} AND userId=${userId} AND dayOfWeek=${day} AND startTime=${start} AND endTime=${end} LIMIT 1`;updating=!!same[0];id=same[0]?.id||offlineCreateId()||randomUUID();}const locationId=requireShiftLocation(b.shiftLocationId,context.shift(id,user.locationId),context.locations);if(updating)await tx.$executeRaw`UPDATE EmployeeSchedule SET startTime=${start},endTime=${end},active=1 WHERE tenantId=${tenantId} AND userId=${userId} AND id=${id}`;else await tx.$executeRaw`INSERT INTO EmployeeSchedule (id,tenantId,userId,dayOfWeek,startTime,endTime,active) VALUES (${id},${tenantId},${userId},${day},${start},${end},1)`;await saveShiftLocation(tx,tenantId,shiftLocationKey(id),locationId);
await tx.tenantSetting.deleteMany({where:{tenantId,settingKey:scheduleWeekKey(userId,day)}});
if(b.details)await saveRosterValue(tx,tenantId,scheduleSlotKey(id),shiftDetails(b.details,false));});await reconcileEmployeeAssignments(tenantId);return NextResponse.json({ok:true});}catch(e){return NextResponse.json({error:(e as Error).message},{status:400});}}

async function handlePolicyDELETE(r:NextRequest){const tenantId=tenantIdFrom(r);if(!tenantId)return NextResponse.json({error:"Tenant context is required."},{status:401});const denied=await authorize(r,tenantId);if(denied)return denied;const b=await r.json();if(b.userId!==undefined){const day=Number(b.dayOfWeek);if(!Number.isInteger(day)||day<0||day>6)return NextResponse.json({error:"Choose a valid weekday."},{status:400});const userId=String(b.userId);
try{await db.$transaction(async tx=>{
 const users=await tx.$queryRaw<{id:string}[]>`SELECT id FROM User WHERE tenantId=${tenantId} AND id=${userId} FOR UPDATE`;
 if(!users.length)throw Error('Employee not found.');
 const slots=await tx.$queryRaw<{id:string}[]>`SELECT id FROM EmployeeSchedule WHERE tenantId=${tenantId} AND userId=${userId} AND dayOfWeek=${day}`;
 await tx.$executeRaw`DELETE FROM EmployeeSchedule WHERE userId=${userId} AND dayOfWeek=${day} AND tenantId=${tenantId}`;
 await tx.tenantSetting.deleteMany({where:{tenantId,settingKey:{in:[scheduleWeekKey(userId,day),...slots.map(s=>scheduleSlotKey(s.id))]}}});
 if(b.details)await saveRosterValue(tx,tenantId,scheduleWeekKey(userId,day),shiftDetails(b.details,true));
})}catch(e){return NextResponse.json({error:(e as Error).message},{status:400})}await reconcileEmployeeAssignments(tenantId);return NextResponse.json({ok:true});}const id=String(b.id||"");
await db.$transaction(async tx=>{
 await tx.$executeRaw`DELETE FROM EmployeeSchedule WHERE id=${id} AND tenantId=${tenantId}`;
 await tx.tenantSetting.deleteMany({where:{tenantId,settingKey:scheduleSlotKey(id)}});
});await reconcileEmployeeAssignments(tenantId);return NextResponse.json({ok:true});}

export const GET=withRequestPolicy(handlePolicyGET, {});
export const PUT=withRequestPolicy(handlePolicyPUT, {});
export const DELETE=withRequestPolicy(handlePolicyDELETE, {});

import {employeeLocationContext} from './employee-shift-location';
import {localToInstant,zonedParts} from './operating-hours';
import type {ClockShift} from './time-clock';

type Hours={id?:string;startTime:string|null;endTime:string|null;dayOff?:boolean};
export function endForDay(start:string,zone:string,hours:Hours[],override?:Hours){
 const at=Date.parse(start),date=zonedParts(new Date(start),zone).date;
 const choices=(override?[override]:hours).flatMap(h=>{
  if(h.dayOff||!h.startTime||!h.endTime||h.startTime>=h.endTime)return [];
  const from=+localToInstant(date+'T'+h.startTime,zone),end=+localToInstant(date+'T'+h.endTime,zone);
  return end>at?[{from,end}]:[];
 }).sort((a,b)=>a.from-b.from);
 const match=choices.find(h=>h.from<=at)||choices[0];
 return match?new Date(match.end).toISOString():undefined;
}
export async function resolveScheduledEnd(tx:any,tenantId:string,userId:string,s:ClockShift){
 const context=await employeeLocationContext(tx,tenantId);
 const shop=context.locations.find((v:{id:string})=>v.id===s.locationId);
 if(!shop)return;
 const date=zonedParts(new Date(s.start),shop.timezone).date;
 const user=await tx.user.findFirst({where:{tenantId,id:userId},select:{locationId:true}});
 if(!user)return;
 const change=await tx.scheduleOverride.findFirst({where:{tenantId,resourceKind:'employee',resourceId:userId,date}});
 if(change)return context.date(userId,date,user.locationId)===s.locationId?endForDay(s.start,shop.timezone,[],change):undefined;
 const day=new Date(date+'T00:00Z').getUTCDay();
 const hours:Hours[]=await tx.$queryRaw`SELECT id,startTime,endTime FROM EmployeeSchedule WHERE tenantId=${tenantId} AND userId=${userId} AND active=1 AND dayOfWeek=${day}`;
 return endForDay(s.start,shop.timezone,hours.filter(h=>h.id&&context.shift(h.id,user.locationId)===s.locationId));
}

type CachedHours=Hours & {locationId:string|null;date?:string;dayOfWeek?:number};
export async function ownHours(tx:any,tenantId:string,userId:string,assigned?:string|null):Promise<CachedHours[]>{
 const context=await employeeLocationContext(tx,tenantId);
 const weekly=await tx.$queryRaw`SELECT id,dayOfWeek,startTime,endTime FROM EmployeeSchedule WHERE tenantId=${tenantId} AND userId=${userId} AND active=1`;
 const dates=await tx.scheduleOverride.findMany({where:{tenantId,resourceKind:'employee',resourceId:userId},select:{date:true,startTime:true,endTime:true,dayOff:true}});
 return [...weekly.map(({id,dayOfWeek,startTime,endTime}:any)=>({dayOfWeek,startTime,endTime,locationId:context.shift(id,assigned)})),
  ...dates.map((d:any)=>({...d,locationId:context.date(userId,d.date,assigned)}))];
}
export function cachedEnd(rows:CachedHours[],at:string,zone:string,locationId:string){
 const date=zonedParts(new Date(at),zone).date;
 const change=rows.find(r=>r.date===date);
 if(change)return change.locationId===locationId?endForDay(at,zone,[],change):undefined;
 const day=new Date(date+'T00:00Z').getUTCDay();
 return endForDay(at,zone,rows.filter(r=>r.dayOfWeek===day&&r.locationId===locationId));
}

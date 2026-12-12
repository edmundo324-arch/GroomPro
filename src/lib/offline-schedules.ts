import {requireShiftLocation,resolveShiftLocation} from './employee-shift-location';
import {parseDate,selectedScheduleDates,validShift} from './schedule-dates';
import {reasonKey,scheduleColorKey,scheduleDateKey,scheduleSlotKey,scheduleWeekKey,shiftDetails} from './schedule-reasons';
export function editOfflineSchedule(data:any,path:string,method:string,b:any,id:string){
 const roster=data.rosterDetails??={};
 if(path==='/api/schedule-overrides'){
  if(method==='PUT'&&b.colorReason!==undefined){
   if(!reasonKey(b.colorReason)||typeof b.color!=='string'||!/^#[0-9a-f]{6}$/i.test(b.color))throw Error('Choose a valid schedule color.');
   roster[scheduleColorKey(b.colorReason)]=b.color.toLowerCase();
   return {ok:true};
  }
  const kind=String(b.resourceKind||''),resourceId=String(b.resourceId||''),date=String(b.date||b.startDate||'');parseDate(date);
  if(!['employee','asset'].includes(kind)||!resourceId)throw Error('Choose an employee or booking asset.');
  const dates=method==='DELETE'?[date]:b.startDate?selectedScheduleDates(String(b.startDate),String(b.endDate),b.weekdays):[date];
  if(method!=='DELETE'&&(typeof b.dayOff!=='boolean'||!b.dayOff&&!validShift(String(b.startTime||''),String(b.endTime||''))))throw Error('Enter valid working hours or choose off.');
  if(b.absence==='SICK'&&(kind!=='employee'||!b.dayOff||dates.length!==1))throw Error('A sick call applies to one employee and date.');
  const shiftLocation=kind==='employee'&&method!=='DELETE'&&!b.dayOff?requireShiftLocation(b.shiftLocationId,resolveShiftLocation(data.overrides.find((r:any)=>r.resourceId===resourceId&&r.date===date)?.locationId,data.employeeLocations?.[resourceId],data.locations||[]),data.locations||[]):null;
  const details=kind==='employee'&&method!=='DELETE'&&(b.details||b.absence==='SICK')
   ?shiftDetails(b.absence==='SICK'?{title:'',notes:'',...b.details,reason:'illness'}:b.details,b.dayOff):null;
  for(const day of dates){
   const key=scheduleDateKey(resourceId,day);
   if(kind==='employee'){if(method==='DELETE')delete roster[key];else if(details)roster[key]=details;}
   data.overrides=data.overrides.filter((r:any)=>!(r.resourceKind===kind&&r.resourceId===resourceId&&r.date===day));if(method!=='DELETE')data.overrides.push({id:id+'-'+day,resourceKind:kind,resourceId,date:day,locationId:shiftLocation,dayOff:b.dayOff,startTime:b.dayOff?null:b.startTime,endTime:b.dayOff?null:b.endTime});}
 }else{
  const employee=path==='/api/employee-schedules',key=employee?'userId':'assetId',rows=employee?data.schedules:data.assetSchedules;
  const old=b.id?rows.find((r:any)=>r.id===b.id):null;
  if(b.id&&!old)throw Error('This shift is not available on this device.');
  const resourceId=b[key]||old?.[key],day=Number(b.dayOfWeek??old?.dayOfWeek);
  if(!resourceId||!Number.isInteger(day)||day<0||day>6)throw Error('Choose a resource and weekday.');
  if(method==='DELETE'){const kept=rows.filter((r:any)=>b[key]!==undefined?!(r[key]===resourceId&&Number(r.dayOfWeek)===day):r.id!==b.id);if(employee){
   if(b.details)roster[scheduleWeekKey(resourceId,day)]=shiftDetails(b.details,true);
   for(const removed of rows.filter((r:any)=>!kept.includes(r)))delete roster[scheduleSlotKey(removed.id)];
   data.schedules=kept;
  }else data.assetSchedules=kept;}
  else {if(!validShift(String(b.startTime||''),String(b.endTime||'')))throw Error('Enter valid hours with start before end.');if(old&&(old[key]!==resourceId||Number(old.dayOfWeek)!==day))throw Error('This shift belongs to a different resource or weekday.');const locationId=employee?requireShiftLocation(b.shiftLocationId,resolveShiftLocation(old?.locationId,data.employeeLocations?.[resourceId],data.locations||[]),data.locations||[]):null;const row={locationId,id:old?.id||id,[key]:resourceId,dayOfWeek:day,startTime:b.startTime,endTime:b.endTime,active:true};if(employee){
   if(b.details)roster[scheduleSlotKey(row.id)]=shiftDetails(b.details,false);
   delete roster[scheduleWeekKey(resourceId,day)];
  }if(old)Object.assign(old,row);else rows.push(row);}
 }
 return {ok:true};
}

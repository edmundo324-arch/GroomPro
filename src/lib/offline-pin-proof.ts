import type {OfflineScope} from './offline-actions';

export type ShiftGrant = OfflineScope & {issuedAt?:number; expires?:number; role:string; idleMinutes:number};
export type ShiftSignature = {grant:ShiftGrant; signature:string; base:string|null; follows?:string};
export function shiftMaterial(grant:ShiftGrant, id:string, method:string, path:string, body:string, time:number, base:string|null, follows?:string) {
  return JSON.stringify(['offline-shift-v1',grant.tenantId,grant.locationId,grant.employeeId,grant.issuedAt??grant.expires,grant.role,id,method,path,body,time,base,follows||'']);
}

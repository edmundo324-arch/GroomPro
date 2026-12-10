import type {TicketLineRole} from '@prisma/client';

type Item={packageId:string;serviceId:string|null;quantity:number;role:TicketLineRole};
type Line=Omit<Item,'packageId'>&{id:string;packageId:string|null;packageGroupKey:string|null;petId:string|null;lineType:string};

// Return a projection only. A board read must never edit a ticket.
export function recoverPackageRoles<T extends Line>(lines:T[],items:Item[]):T[]{
 const groups=new Map<string,T[]>();
 for(const line of lines){
  if(!line.petId||!line.packageId)continue;
  const key=JSON.stringify([line.petId,line.packageId,line.packageGroupKey]);
  const group=groups.get(key)??[];
  group.push(line);groups.set(key,group);
 }
 const roles=new Map<string,TicketLineRole>();
 for(const group of groups.values()){
  if(group.length<2||group.some(l=>l.role!=='ADD_ON'||l.lineType!=='SERVICE'||!l.serviceId))continue;
  const catalog=items.filter(i=>i.packageId===group[0].packageId);
  if(catalog.length!==group.length||new Set(catalog.map(i=>i.serviceId)).size!==catalog.length||
     new Set(group.map(l=>l.serviceId)).size!==group.length)continue;
  const byService=new Map(catalog.map(i=>[i.serviceId,i]));
  if(!catalog.some(i=>i.role==='PREP')||!catalog.some(i=>i.role==='BATH')||
     !group.every(l=>byService.get(l.serviceId)?.quantity===l.quantity))continue;
  for(const line of group)roles.set(line.id,byService.get(line.serviceId)!.role);
 }
 return lines.map(l=>roles.has(l.id)?{...l,role:roles.get(l.id)!}:l);
}

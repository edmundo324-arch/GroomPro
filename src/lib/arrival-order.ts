import type {Prisma} from '@prisma/client';
import {localToInstant,zonedParts} from './operating-hours';

export function arrivalDay(at:Date,zone:string){
 const date=zonedParts(at,zone).date;
 const next=new Date(date+'T12:00:00Z');
 next.setUTCDate(next.getUTCDate()+1);
 return {gte:localToInstant(date+'T00:00',zone),lt:localToInstant(next.toISOString().slice(0,10)+'T00:00',zone)};
}

export function arrivalScope(tenantId:string,locationId:string,day:{gte:Date;lt:Date}){
 return {tenantId,locationId,OR:[{scheduledStart:day},{scheduledStart:null,checkedInAt:day}]};
}

export async function lockArrivalShop(tx:Prisma.TransactionClient,tenantId:string,locationId:string){
 await tx.$queryRaw`SELECT id FROM Location WHERE id=${locationId} AND tenantId=${tenantId} FOR UPDATE`;
}

// Keep the first arrival at each existing number. Preserve every uncontested number.
export function repeatedArrivals(tickets:{id:string;arrivalPriority:number|null;checkedInAt:Date|null;orderNumber:number}[]){
 const numbered=tickets.filter(t=>t.arrivalPriority!=null);
 const seen=new Set<number>();
 let last=numbered.reduce((max,t)=>Math.max(max,t.arrivalPriority!),0);
 const changes:{id:string;arrivalPriority:number}[]=[];
 for(const ticket of numbered.sort((a,b)=>(a.checkedInAt?.getTime()??Infinity)-(b.checkedInAt?.getTime()??Infinity)||a.orderNumber-b.orderNumber||a.id.localeCompare(b.id))){
  const number=ticket.arrivalPriority!;
  if(seen.has(number))changes.push({id:ticket.id,arrivalPriority:++last});
  else seen.add(number);
 }
 return changes;
}

import {ticketStatusLabel} from './ticket-status-label';
import {ticketDaycareLabel} from './ticket-daycare';
import {popupFields} from './calendar-popup-layout';
import {petVipStatus} from './pet-vip-status';
import {employeeName} from './employee-name';
import {calendarHoverFields} from './calendar-hover-fields';
export type HoverDetail={key:string;label:string;value:string;petId?:string;lineId?:string};
export function friendlyHoverLabel(key:string){if(key==='todayNotes')return 'Today’s Grooming Notes';if(key==='notes'||key==='pet.groomingNotes')return 'Earlier free-text instructions';if(key==='ticket.notes')return 'Ticket notes';if(key==='customer.notes')return 'Customer notes';const field=key.split('.').pop()||key;return ({vipEligible:'VIP status',notes:'Permanent notes',name:'Name',weightLbs:'Weight',weightDescription:'Weight',packageName:'Services',description:'Services',unitPriceCents:'Price',totalCents:'Total',balanceCents:'Balance',creditCents:'Credit',durationMin:'Duration'} as Record<string,string>)[field]||(calendarHoverFields[key]||field).replace(/^(Ticket|Customer|Pet|Service line) — /,'').replace(/([a-z])([A-Z])/g,'$1 $2').replace(/ Cents$/i,'').replace(/^./,s=>s.toUpperCase());}
export function hoverValue(key:string,v:any):string{
 if(v==null||v==='')return '';
 if(key.endsWith('totalVisits'))return v+' visits';
 if(key.endsWith('loyaltyPoints'))return v+' points';
 if(/Cents$/.test(key))return '$'+(Number(v)/100).toFixed(2);
 if(key.endsWith('weightLbs'))return Number(v)+' lb';
 if(key.endsWith('durationMin'))return v+' min';
 if(v instanceof Date)return v.toLocaleDateString('en-US',{timeZone:'UTC',month:'short',day:'numeric',year:'numeric'});
 if(typeof v==='boolean')return v?'Yes':'No';
 if(Array.isArray(v))return v.map(x=>hoverValue(key,x)).filter(Boolean).join(', ');
 if(typeof v==='object')return Object.entries(v).filter(([,x])=>x).map(([k,x])=>x===true?k:k+': '+x).join(', ');
 return String(v);
}
export function buildHoverDetails(ticket:any,fields:string[]):HoverDetail[]{
 const result:HoverDetail[]=[];
 const add=(key:string,v:any,petId?:string,lineId?:string)=>{const value=hoverValue(key,v);if(value)result.push({key,label:friendlyHoverLabel(key),value,petId,lineId});};
 for(const key of popupFields(fields)){if(!Object.hasOwn(calendarHoverFields,key))continue;const [group,field]=key.split('.');
 if(key==='date'&&ticket.scheduledStart){
  const start=new Date(ticket.scheduledStart);
  if(Number.isFinite(+start))add(key,start.toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric',timeZone:ticket.appointmentTimezone||'UTC'}));
 }
 if(group==='ticket')add(key,field==='status'?ticketStatusLabel(ticket):field==='daycareStatus'?ticketDaycareLabel(ticket):field==='arrivalPriority'?(ticket.arrivalPriority||(ticket.arrivalPriorityPending?ticket.localArrivalOrder:null)):ticket[field]);
 if(group==='customer'&&field&&ticket.customer)add(key,field==='phones'?(ticket.customer.phones||[]).map((p:any)=>p.number).join(' · '):ticket.customer[field]);
 if(group==='pet')for(const pet of (ticket.pets||[]).map((item:any)=>item.pet||item))add(key,field==='vipEligible'?petVipStatus(pet).label:field==='vaccinations'?(pet.vaccinations||[]).map((v:any)=>v.vaccineName+(v.expiresAt?' ('+hoverValue('date',v.expiresAt)+')':'')).join(', '):pet[field],pet.id);
 if(group==='line')for(const line of ticket.lines||[])add(key,line[field],line.petId||undefined,line.id);
 if(key==='payments')add(key,(ticket.payments||[]).map((p:any)=>p.paymentType+' $'+Number(p.amount).toFixed(2)).join(' · '));
 if(key==='assignments')add(key,[...new Set((ticket.assignments||[]).map((a:any)=>employeeName(a.user)).filter(Boolean))].join(' · '));
 }return result;
}

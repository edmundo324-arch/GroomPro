import {PetTint,usePetAppearance} from './family-pet-color';
import {Fragment} from 'react';
import {appointmentDisplay,appointmentDetailValue} from '../lib/appointment-display';
import './appointment-summary.css';

const compactHeaderFields=new Set(['customer','pet.name','pet.weightLbs','pet.breed','ticket.arrivalPriority','ticket.status']);
export function AppointmentSummary({ticket,settings,hideServices=false,area="calendar",compactHeader=false}:{compactHeader?:boolean;area?:"calendar"|"history";ticket:any;settings?:any;hideServices?:boolean}){
 const appearance=usePetAppearance();
 function detail(field:{key:string;value:string}){
  if(!appearance.areas[area]||field.key!=='pet.name'||!ticket.pets?.length)return field.value;
  return ticket.pets.map((entry:any,i:number)=>{const pet=entry.pet||entry;return <Fragment key={entry.petId||pet.id||i}>{i?', ':''}<PetTint area={area} id={entry.petId||pet.id}>{pet.name}</PetTint></Fragment>});
 }
 const rows=new Map<number,{key:string;value:string;bold:boolean}[]>();
 for(const field of appointmentDisplay(settings).fields){
  if(compactHeader&&compactHeaderFields.has(field.key))continue;
  if(hideServices&&field.key==='package')continue;
  const value=appointmentDetailValue(ticket,field.key);if(!value)continue;
  rows.set(field.row,[...(rows.get(field.row)||[]),{key:field.key,value,bold:field.bold}]);
 }
 if(compactHeader&&!rows.size)return null;
 return <span className="gp-appointment-summary">{rows.size?[...rows].map(([row,fields])=><span className="gp-appointment-summary-row" key={row}>{fields.map((field,index)=><Fragment key={field.key}>{index>0?' · ':null}{field.bold?<b className="gp-appointment-detail" data-appointment-field={field.key}>{detail(field)}</b>:<span className="gp-appointment-detail" data-appointment-field={field.key}>{detail(field)}</span>}</Fragment>)}</span>):<span className="gp-appointment-summary-row">Appointment{ticket.orderNumber!=null?' #'+ticket.orderNumber:''}</span>}</span>;
}

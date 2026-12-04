import {appointmentServiceType,presentationKey} from './calendar-presentation';

export const mobileTicketMedia='(max-width:700px), (pointer:coarse) and (max-width:1400px), (min-width:701px) and (max-width:1024px)';

export function mobileVisitStatus(ticket:Parameters<typeof presentationKey>[0]){
 const stage=presentationKey(ticket);
 switch(stage){
  case 'ACCEPTED':case 'SCHEDULED':return {label:'Accepted',color:'#fff2cb'};
  case 'CONFIRMED':return {label:'Confirmed',color:'#e0edfb'};
  case 'CHECKED_IN':return {label:'Checked in',color:'#dfefdf'};
  case 'READY':return {label:'Ready for pickup',color:'#eee4f6'};
  case 'CONTACTED':return {label:'Ready · contacted',color:'#eee4f6'};
  default:return {label:String(stage).replaceAll('_',' ').toLowerCase(),color:undefined};
 }
}

export function mobileStageColor(ticket:Parameters<typeof presentationKey>[0],settings:any){
 const stage=presentationKey(ticket), type=appointmentServiceType(ticket);
 const category=stage+'|'+(type==='FFT VIP'?'GR/FFT VIP':type);
 if([settings?.manufacturerStyles?.[category],settings?.statusStyles?.[stage],settings?.statusStyles?.[category]].some(style=>style&&Object.keys(style).length))return undefined;
 return mobileVisitStatus(ticket).color;
}

"use client";
import {useCallback,useEffect,useRef,useState} from 'react';
import {repairArrivalOrder} from '../lib/repair-arrival-order';
import {employeeFetch} from '../lib/employee-fetch';
import {popupPosition} from '../lib/calendar-interaction';
import {buildHoverDetails,type HoverDetail} from '../lib/calendar-hover-details';

export type AppointmentPreview={ticket:any;anchor?:HTMLElement;showVip?:boolean;x:number;y:number;width:number;touch?:boolean};
export function useAppointmentPreview(settings:any,enabled=true){
 const [hover,setHover]=useState<AppointmentPreview|null>(null),[details,setDetails]=useState<HoverDetail[]>([]);
 const fields=JSON.stringify(settings?.hoverFields||[]);
 const hide=useCallback(()=>{setHover(null);setDetails([])},[]);
 const closeTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
 const stay=useCallback(()=>clearTimeout(closeTimer.current),[]);
 const leave=useCallback(()=>{stay();closeTimer.current=setTimeout(hide,220)},[hide,stay]);
 useEffect(()=>stay,[stay]);
 const show=useCallback((ticket:any,element:HTMLElement,touch=false)=>{
  stay();if(!enabled)return;
  const pos=popupPosition(element.getBoundingClientRect(),window.innerWidth,window.innerHeight);
  // Wide list rows may leave no adjacent room; keep the same popup usable.
  const width=pos.width;
  // Pointer entry followed by keyboard focus can show the same appointment
  // twice. Keep its loaded family and details while moving the popup.
  if(!ticket.id||hover?.ticket.id!==ticket.id)setDetails([]);
  setHover(current=>({ticket:ticket.id&&current&&current.ticket.id===ticket.id?current.ticket:ticket,anchor:element,x:pos.left,y:pos.top,width,touch}));
 },[enabled,hover?.ticket.id,stay]);
 useEffect(()=>{if(!enabled)hide()},[enabled,hide]);
 useEffect(()=>{const opened=(event:Event)=>{if((event as CustomEvent).detail?.active)hide()};window.addEventListener('groompro:ticket-window-active',opened);return()=>window.removeEventListener('groompro:ticket-window-active',opened)},[hide]);
 useEffect(()=>{
  if(!enabled||!hover)return;
  const ticket=hover.ticket,selected=JSON.parse(fields);
  setDetails(buildHoverDetails({...ticket,customer:{...ticket.customer,phones:ticket.customer?.phones||[]},pets:(ticket.pets||[]).map((entry:any)=>({...entry,pet:{...entry.pet,vaccinations:entry.pet?.vaccinations||[]}})),lines:ticket.lines||[],assignments:ticket.assignments||[],payments:ticket.payments||[]},selected));
  if(!ticket.id||ticket.status==='DRAFT')return;
  const controller=new AbortController();
  employeeFetch('/api/calendar/details?id='+encodeURIComponent(ticket.id),{signal:controller.signal,cache:'no-store'}).then(async response=>{
   if(!response.ok)return;const data=await response.json();if(controller.signal.aborted)return;
   const full=data.ticket;
   if(full&&navigator.onLine&&!ticket.arrivalPriorityPending&&!full.arrivalPriority&&full.checkedInAt&&['CHECKED_IN','READY','IN_PROGRESS'].includes(full.status)&&selected.includes('ticket.arrivalPriority')){
    const number=await repairArrivalOrder(ticket.id).catch(()=>null);
    if(controller.signal.aborted)return;
    if(number){
     full.arrivalPriority=number;
     data.details=[...(data.details||[]).filter((d:HoverDetail)=>d.key!=='ticket.arrivalPriority'),{key:'ticket.arrivalPriority',label:'Arrival Order',value:String(number)}];
    }
   }
   setDetails(data.details||[]);
   if(data.ticket)setHover(current=>current&&current.ticket.id===ticket.id?{...current,showVip:data.showVip,ticket:{...current.ticket,...data.ticket,arrivalPriority:data.ticket.arrivalPriority??current.ticket.arrivalPriority}}:current);
  }).catch(()=>{});
  return()=>controller.abort();
 },[hover?.ticket.id,enabled,fields]);
 return {hover,details,show,hide,setHover,stay,leave};
}

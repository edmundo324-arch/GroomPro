"use client";
// CALENDAR WORKSPACE STARTS HERE
import {readCalendarHours} from '../lib/calendar-hours-read';
import {useAppointmentAppearance} from './use-appointment-appearance';
import {preparedCalendar} from "../lib/offline-device";
import {watchVisibleView} from "../lib/visible-sync";
import {helpfulError} from '../lib/human-communication';
import {DismissButton} from './dismiss-button';
import {CalendarCoverage} from './calendar-coverage';
import {coverageManagerRoles} from '../lib/calendar-coverage';
import {calendarPetCards,calendarHoverTicket} from '../lib/calendar-pet-cards';
import {petSchedule,responsibleEmployee} from '../lib/pet-scheduling';
import {InstallGroomPro} from "./install-groompro";
import {usePreferenceScope} from "./floating-editor-window";
import {useCalendarWidth} from "./use-calendar-width";
import {CalendarSidebar} from './calendar-sidebar';
import {ticketWorkspace} from '../lib/pos-layout';
import {plannedCalendarCard,PlannedPackage} from '../lib/planned-package-rules';
import {employeeName} from "../lib/employee-name";
import {CalendarHover} from './calendar-hover';
import {AppointmentSummary} from './appointment-summary';
import {useAppointmentPreview} from './use-appointment-preview';
import {useModuleRefresh} from "./module-view";
import {createPortal} from "react-dom";
import {popupPosition,slotMinute,CalendarBlock,DEFAULT_CALENDAR_PIXELS_PER_MINUTE} from '../lib/calendar-interaction';
import {mobileStageColor,mobileVisitStatus} from '../lib/mobile-ticket-display';
import {appointmentStyle,petServiceType,presentationKey} from "../lib/calendar-presentation";
import {useEffect,useLayoutEffect,useMemo,useState,useRef} from "react";
import {DateOverride,effectiveShift} from "../lib/schedule-dates";
import {employeeFetch} from "../lib/employee-fetch";
import {defaultHours,localToInstant,wallTime,type DayHours} from "../lib/operating-hours";
import {appointmentLayout,clockMinutes,minutesAt} from "../lib/calendar-layout";
type Employee={id:string;firstName:string;lastName:string;role:string;active:boolean};
type Asset={id:string;name:string;category:string;active:boolean};
type Schedule={userId?:string;assetId?:string;dayOfWeek:number;startTime:string;endTime:string};
type Ticket={arrivalPriorityPending?:boolean;localArrivalOrder?:number|null;arrivalPriority?:number|null;petServiceTypes?:Record<string,string>;legacyPlannedUserId?:string|null;calendarDragLocked?:boolean;timingMode?:string;lineStarts?:Record<string,string>;calendarPetId?:string;plannedAssignments?:PlannedPackage[];checkedInAt?:any;bookingAssetId?:string|null;needsAssignment?:boolean;id:string;orderNumber:number;scheduledStart:string|null;durationMin:number;status:string;customer:{firstName:string;lastName:string;_count?:{tickets:number}};pets:{pet:{id?:string;name:string;breed?:string|null;weightLbs?:number|string|null;groomingNotes?:string|null}}[];lines:{description:string;packageName?:string|null;petId?:string|null}[];assignments:{user:{id:string};role:string}[]};
import { CalendarMap } from './calendar-map';

type Resource={id:string;name:string;kind:"employee"|"asset"|"unassigned";schedules:Schedule[]};
const calendarWall=(t:Ticket,zone:string):Ticket=>({...t,scheduledStart:t.scheduledStart?wallTime(new Date(t.scheduledStart),zone):null,lineStarts:Object.fromEntries(Object.entries(t.lineStarts||{}).map(([id,start])=>[id,wallTime(new Date(start),zone)]))});
const dayStart=(d:Date)=>{const x=new Date(d);x.setHours(0,0,0,0);return x};
const dayText=(d:Date)=>d.toLocaleDateString(undefined,{weekday:"long",month:"long",day:"numeric",year:"numeric"});
const dateInput=(d:Date)=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
const timeLabel=(m:number)=>new Date(2000,0,1,0,m).toLocaleTimeString([],{hour:"numeric",minute:"2-digit"});
export function CalendarWorkspace({activeTicketId,onSlot,onNewTicket,onOpenTicket,refreshKey=0,requestedDate,onWhiteboardPrepared,viewShortcut,employeeRole}:{activeTicketId?:string;employeeRole?:string;viewShortcut?:{view:'Day'|'Week'|'Map'};onSlot?:(date:Date,resource:{id:string;kind:string;name:string})=>boolean;onNewTicket:(date:Date,employeeId?:string)=>void;onOpenTicket:(id:string,petId?:string)=>void;refreshKey?:number;requestedDate?:string;onWhiteboardPrepared?:(date:string)=>void}){
 const [mapOpen,setMapOpen]=useState(false);
 const [coverageOpen,setCoverageOpen]=useState(false),[coverageMessage,setCoverageMessage]=useState('');
 const [dayList,setDayList]=useState(false);
 const [pixelsPerMinute,setPixelsPerMinute]=useState(DEFAULT_CALENDAR_PIXELS_PER_MINUTE);
 const gridScroll=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  if(!viewShortcut)return;
  setHover(null);
  setMapOpen(viewShortcut.view==='Map');
  if(viewShortcut.view!=='Map')setView(viewShortcut.view);
 },[viewShortcut]);
 useEffect(()=>{const navigate=(event:Event)=>{const value=(event as CustomEvent).detail?.date;if(/^\d{4}-\d{2}-\d{2}$/.test(value||'')){setDate(dayStart(new Date(value+'T12:00:00')));setView('Day')}};window.addEventListener('groompro:calendar-date',navigate);return()=>window.removeEventListener('groompro:calendar-date',navigate)},[]);
 const {visible,revision:moduleRevision}=useModuleRefresh(['/api/employee','/api/staff','/api/booking','/api/operating-hours','/api/whiteboard','/api/calendar/blocks','/api/workflow-settings']);
 const scope=usePreferenceScope();
 const [savedPresentation,setSavedPresentation]=useState<any>({hoverFields:['time','pet','package','notes','customer'],statusStyles:{}});
 const [previewAppearance,setPreviewAppearance]=useState<any>(null);
 useAppointmentAppearance(setSavedPresentation,true,scope);
 useEffect(()=>{
  if(!visible){setPreviewAppearance(null);return}
  function preview(event:Event){
   const change=(event as CustomEvent).detail;
   if(change?.module!=='Calendar')return;
   if(change.clear)setPreviewAppearance(null);
   else if(change.appearance)setPreviewAppearance(change.appearance);
  }
  window.addEventListener('groompro:module-appearance-preview',preview);
  return ()=>window.removeEventListener('groompro:module-appearance-preview',preview);
 },[visible]);
 const presentation=useMemo(()=>previewAppearance?{...savedPresentation,...previewAppearance}:savedPresentation,[savedPresentation,previewAppearance]);

 const [width,changeWidth]=useCalendarWidth(scope,JSON.stringify(presentation.posLayout?.calendarPreferences||{}));
 const[optionsOpen,setOptionsOpen]=useState(false);const calendarRoot=useRef<HTMLElement>(null);
 const showCalendarOptions=()=>{
  const menuButton=calendarRoot.current?.querySelector<HTMLButtonElement>('.gp-calendar-overflow');
  if(menuButton?.getClientRects().length)setOptionsOpen(value=>!value);
  else calendarRoot.current?.querySelector<HTMLSelectElement>('[aria-label="Show calendar resources"]')?.focus();
 };
 const [searchOpen,setSearchOpen]=useState(false);
 const searchInput=useRef<HTMLInputElement>(null),searchButton=useRef<HTMLButtonElement>(null);
 const focusSearch=()=>{setSearchOpen(true);setOptionsOpen(false);requestAnimationFrame(()=>searchInput.current?.focus())};
 const closeSearch=()=>{setSearchOpen(false);searchButton.current?.focus()};
 const {hover,setHover,details:hoverDetails,show:showPreview,stay,leave}=useAppointmentPreview(presentation,visible);
 function cardStyle(t:Ticket){
  const full=calendarHoverTicket(t,tickets);
  const type=t.calendarPetId&&full.petServiceTypes?.[t.calendarPetId]&&petServiceType(full,t.calendarPetId);
  const card={...full,scheduledStart:t.scheduledStart,...(type?{presentationCategory:type}:{})};
  const pastel=mobileStageColor(card,presentation);
  return {...(pastel?{"--pmi-stage-color":pastel}:{}),...appointmentStyle(card,presentation)};
 }
 const [compactCards,setCompactCards]=useState(false);
 useEffect(()=>{
  const media=window.matchMedia('(max-width:1024px), (pointer:coarse) and (max-width:1400px)');
  const sync=()=>setCompactCards(media.matches);
  sync();media.addEventListener('change',sync);
  return()=>media.removeEventListener('change',sync);
 },[]);
 const[touchInput,setTouchInput]=useState(false);useEffect(()=>{setTouchInput(window.matchMedia('(any-pointer:coarse)').matches)},[]);
 const longPressed=useRef(false),pointerKind=useRef('mouse'),hold=useRef<ReturnType<typeof setTimeout>|null>(null),touchStart=useRef<{x:number;y:number}|null>(null),ignoreClickUntil=useRef(0),ticketOpen=useRef(false),touchMove=useRef<{pointerId:number;x:number;y:number;offsetY:number;moved:boolean}|null>(null);const[touchGhost,setTouchGhost]=useState<{x:number;y:number;ticket:Ticket;destination?:string}|null>(null);
 function clearHold(){if(hold.current)clearTimeout(hold.current);hold.current=null;}
 function showHover(t:Ticket,el:HTMLElement,touch=false){if(ticketOpen.current)return;showPreview(calendarHoverTicket(t,tickets),el,touch);}
 function openAppointment(t:Ticket,explicit=false){if(!explicit&&Date.now()<ignoreClickUntil.current)return;clearHold();setHover(null);ticketOpen.current=true;onOpenTicket(t.id,t.calendarPetId);}
 useEffect(()=>{const opened=(e:Event)=>{ticketOpen.current=!!(e as CustomEvent).detail?.active;if(ticketOpen.current){clearHold();setHover(null)}};window.addEventListener('groompro:ticket-window-active',opened);return()=>{clearHold();window.removeEventListener('groompro:ticket-window-active',opened)}},[]);
 useEffect(()=>{if(!visible){clearHold();setHover(null);touchMove.current=null;setTouchGhost(null)}},[visible]);
 function beginHold(t:Ticket,card:HTMLElement,x:number,y:number){
  clearHold();longPressed.current=false;ignoreClickUntil.current=0;
  touchStart.current={x,y};
  hold.current=setTimeout(()=>{
   longPressed.current=true;ignoreClickUntil.current=Date.now()+700;
   showHover(t,card,true);
  },600);
 }
 function touchDown(e:React.PointerEvent<HTMLButtonElement>,t:Ticket){
  pointerKind.current=e.pointerType;setTouchInput(e.pointerType!=='mouse');
  if(e.pointerType==='mouse'){clearHold();ignoreClickUntil.current=0;return;}
  beginHold(t,e.currentTarget,e.clientX,e.clientY);
 }
 function finishTouch(){clearHold();touchStart.current=null;if(longPressed.current)ignoreClickUntil.current=Date.now()+700;}
 function touchMotion(e:React.PointerEvent){if(touchStart.current&&Math.hypot(e.clientX-touchStart.current.x,e.clientY-touchStart.current.y)>8)clearHold();}
 async function moveCalendarPet(t:Ticket,start:Date,employeeId?:string|null){if(t.calendarDragLocked||movingIds.current.has(t.id))return;movingIds.current.add(t.id);try{const full=tickets.find(v=>v.id===t.id)||t,petStart=petSchedule(full,t.calendarPetId||'').start,expected=localToInstant(localInputDate(petStart),timezone),blockStart=localToInstant(localInputDate(new Date(t.scheduledStart!)),timezone),target=new Date(+expected+(+start-+blockStart));const r=await employeeFetch('/api/calendar/move-pet',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({ticketId:t.id,petId:t.calendarPetId,scheduledStart:target.toISOString(),expectedStart:expected.toISOString(),...(employeeId!==undefined?{employeeId}:{})})}),d=await r.json();if(!r.ok)throw Error(d.error||'Appointment could not move.');setHover(null);window.dispatchEvent(new CustomEvent('groompro:ticket-changed',{detail:{ticketId:t.id,calendarMove:true,scheduledStart:d.ticket?.scheduledStart}}))}catch(e){setError((e as Error).message)}finally{movingIds.current.delete(t.id)}}
 function touchDestination(t:Ticket,x:number,y:number,offsetY:number){
  const target=document.elementFromPoint(x,y);
  const column=target?.closest<HTMLElement>('.gp-day-column');
  const resource=column&&resources.find(r=>r.id===column.dataset.resourceId);
  if(column&&resource){
   const rect=column.getBoundingClientRect();
   const start=slotDate({clientY:y-offsetY},column);
   return {start,resource,label:resource.name,left:rect.left+2,top:rect.top+(minutesAt(start)-firstMinute)*pixelsPerMinute};
  }
  const day=target?.closest<HTMLElement>('.gp-week-day');
  if(!day?.dataset.date||!t.scheduledStart)return;
  const start=new Date(t.scheduledStart),next=new Date(day.dataset.date+'T12:00');
  start.setFullYear(next.getFullYear(),next.getMonth(),next.getDate());
  return {start,resource:undefined,label:next.toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'}),left:day.getBoundingClientRect().left+2,top:y-offsetY};
 }
 function touchHandle(t:Ticket){
  if(!touchInput||t.calendarDragLocked||['CLOSED','CANCELLED','NO_SHOW'].includes(t.status))return null;
  return <span aria-hidden="true" data-pet-drag-handle className="gp-touch-drag-handle"
   onClick={e=>{e.stopPropagation();e.preventDefault()}}
   onPointerDown={e=>{
    if(e.pointerType==='mouse')return;
    e.preventDefault();e.stopPropagation();
    pointerKind.current=e.pointerType;
    const card=e.currentTarget.closest<HTMLElement>('.gp-day-appointment,.gp-week-appointment');
    if(!card)return;
    setHover(null);beginHold(t,card,e.clientX,e.clientY);
    touchMove.current={pointerId:e.pointerId,x:e.clientX,y:e.clientY,offsetY:e.clientY-card.getBoundingClientRect().top,moved:false};
    e.currentTarget.setPointerCapture(e.pointerId);
   }}
   onPointerMove={e=>{
    const motion=touchMove.current;
    if(motion?.pointerId!==e.pointerId||longPressed.current)return;
    motion.moved=motion.moved||Math.hypot(e.clientX-motion.x,e.clientY-motion.y)>8;
    if(!motion.moved)return;
    clearHold();
    const target=touchDestination(t,e.clientX,e.clientY,motion.offsetY);
    const destination=target?'Drop at '+target.label+' · '+timeLabel(minutesAt(target.start)):'Move over a Calendar slot';
    setTouchGhost({
     x:Math.max(4,Math.min(target?.left??e.clientX+8,window.innerWidth-160)),
     y:Math.max(4,Math.min(target?.top??e.clientY-motion.offsetY,window.innerHeight-96)),
     ticket:t,destination,
    });
   }}
   onPointerUp={e=>{
    const motion=touchMove.current;
    if(motion?.pointerId!==e.pointerId)return;
    e.preventDefault();e.stopPropagation();
    const held=longPressed.current;
    const moved=motion.moved||Math.hypot(e.clientX-motion.x,e.clientY-motion.y)>8;
    finishTouch();touchMove.current=null;setTouchGhost(null);
    ignoreClickUntil.current=Date.now()+700;
    if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);
    if(held)return;
    if(!moved){openAppointment(t,true);return}
    const target=touchDestination(t,e.clientX,e.clientY,motion.offsetY);
    if(!target)return;
    const start=localToInstant(localInputDate(target.start),timezone);
    if(target.resource)void moveToResource(t,start,target.resource);
    else void moveCalendarPet(t,start);
   }}
   onPointerCancel={e=>{if(touchMove.current?.pointerId===e.pointerId){finishTouch();touchMove.current=null;setTouchGhost(null)}}}>⠿</span>;
 }

 const[blocks,setBlocks]=useState<CalendarBlock[]>([]),[blockEdit,setBlockEdit]=useState<CalendarBlock|null>(null),[blockBusy,setBlockBusy]=useState(false);
 const[blockMenu,setBlockMenu]=useState<{x:number;y:number;block?:CalendarBlock;slot?:Date;resource?:Resource;ticket?:Ticket}|null>(null);
 const [appointmentClipboard,setAppointmentClipboard]=useState<{ticket:Ticket;mode:'COPY'|'CUT';scope:string}|null>(null),[pasteBusy,setPasteBusy]=useState(false);
 const pastePending=useRef(false),pasteKeys=useRef(new Map<string,string>());
 useEffect(()=>{setAppointmentClipboard(null);setBlockMenu(null);pasteKeys.current.clear()},[scope]);
 function appointmentMenu(e:React.MouseEvent,t:Ticket,resource?:Resource){e.preventDefault();e.stopPropagation();setHover(null);setBlockMenu({x:e.clientX,y:e.clientY,ticket:calendarHoverTicket(t,tickets),slot:t.scheduledStart?new Date(t.scheduledStart):undefined,resource});}
 async function pasteAppointment(){
  const clip=appointmentClipboard,target=blockMenu;if(!clip||clip.scope!==scope||!target?.slot||pastePending.current)return;
  setBlockMenu(null);pastePending.current=true;setPasteBusy(true);setError('');
  try{
   const start=localToInstant(localInputDate(target.slot),timezone),t=clip.ticket;
   if(clip.mode==='CUT'){
    if(target.resource&&target.resource.kind!=='unassigned'){
     const moved=await moveToResource({...t,calendarPetId:undefined},start,target.resource);if(!moved)return;
    }else{
     const response=await employeeFetch('/api/tickets',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({ticketId:t.id,scheduledStart:start.toISOString(),expectedStart:t.scheduledStart?localToInstant(t.scheduledStart,timezone).toISOString():undefined})}),result=await response.json();if(!response.ok)throw Error(result.error||'Appointment could not move.');
     window.dispatchEvent(new CustomEvent('groompro:ticket-changed',{detail:{ticketId:t.id,calendarMove:true,scheduledStart:result.ticket?.scheduledStart}}));
    }
    setAppointmentClipboard(null);
   }else{
    const details={copyAssignments:true,scheduledStart:start.toISOString(),...(target.resource?.kind==='employee'?{groomerId:target.resource.id}:{}),...(target.resource?.kind==='asset'?{bookingAssetId:target.resource.id}:{})};
    const signature=JSON.stringify([t.id,details]);let requestKey=pasteKeys.current.get(signature);if(!requestKey){requestKey=crypto.randomUUID();pasteKeys.current.set(signature,requestKey)}
    const response=await employeeFetch('/api/pos-operation',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind:'REBOOK',ticketId:t.id,details,requestKey})}),result=await response.json();if(!response.ok)throw Error(result.error||'Appointment could not copy.');
    window.dispatchEvent(new CustomEvent('groompro:ticket-changed',{detail:{ticketId:result.ticket?.id}}));onOpenTicket(result.ticket.id);
   }
   setReload(v=>v+1);
  }catch(e){setError((e as Error).message)}finally{pastePending.current=false;setPasteBusy(false)}
 }
 useEffect(()=>{
  if(!blockMenu)return;
  const close=()=>setBlockMenu(null);
  const escape=(event:KeyboardEvent)=>{if(event.key==='Escape')close()};
  window.addEventListener('click',close);
  window.addEventListener('keydown',escape);
  return()=>{window.removeEventListener('click',close);window.removeEventListener('keydown',escape)};
 },[blockMenu]);
 function newBlock(slot:Date,resource:Resource){
  if(resource.kind==='unassigned')return;
  const start=localToInstant(localInputDate(slot),timezone);
  setBlockEdit({id:crypto.randomUUID(),resourceKind:resource.kind,resourceId:resource.id,start:start.toISOString(),end:new Date(+start+30*60000).toISOString(),label:'Time block',revision:0});
 }
 const drag=useRef<{ticket?:Ticket;block?:CalendarBlock;offsetY?:number}|null>(null),movingIds=useRef(new Set<string>());
 function slotDate(e:{clientY:number},el:HTMLElement){const d=new Date(date);d.setHours(0,slotMinute(e.clientY,el.getBoundingClientRect().top,firstMinute,pixelsPerMinute),0,0);return d}
 function activateCalendarCell(event:React.MouseEvent) {
  const pointer=(event.nativeEvent as PointerEvent).pointerType;
  if(event.detail===0 || pointer==='touch' || pointer==='pen')return true;
  return event.detail===2 || (!pointer && window.matchMedia('(pointer: coarse)').matches);
 }
 function emptySlot(e:React.MouseEvent<HTMLDivElement>,r:Resource){if((e.target as HTMLElement).closest('button,input,select'))return;const d=slotDate(e,e.currentTarget);if(onSlot?.(d,r))return;else if(r.kind==='employee')onNewTicket(d,r.id)}
 function localInputDate(d:Date){return `${dateInput(d)}T${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`}
 async function saveBlock(block:CalendarBlock,remove=false){if(blockBusy)return;setBlockBusy(true);try{const r=await employeeFetch('/api/calendar/blocks',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...block,remove})}),d=await r.json();if(!r.ok)throw Error(d.error);setBlocks(d.blocks);setBlockEdit(null)}catch(e){setError((e as Error).message)}finally{setBlockBusy(false)}}
 async function moveToResource(t:Ticket,start:Date,resource:Resource){
  if(movingIds.current.has(t.id)||t.calendarDragLocked)return;
  const full=calendarHoverTicket(t,tickets);
  if(t.calendarPetId&&resource.kind!=='asset'&&!full.bookingAssetId){
   await moveCalendarPet(t,start,resource.kind==='employee'?resource.id:null);
   return;
  }
  if(full.pets.some(p=>responsibleEmployee(full.lines,p.pet.id||''))){
   setError('Change actual employee assignments in POS or Whiteboard before moving this whole ticket.');
   return;
  }
  movingIds.current.add(t.id);
  try{
   const groomerId=resource.kind==='employee'?resource.id:null;
   const expectedStart=full.scheduledStart?localToInstant(localInputDate(new Date(full.scheduledStart)),timezone):undefined;
   const cardStart=t.scheduledStart?localToInstant(localInputDate(new Date(t.scheduledStart)),timezone):undefined;
   const scheduledStart=expectedStart&&cardStart?new Date(+expectedStart+(+start-+cardStart)):start;
   const changes=resource.kind==='asset'
    ? {bookingAssetId:resource.id}
    : {bookingAssetId:null,...(full.plannedAssignments?.length?{plannedAssignments:full.plannedAssignments.map(p=>({...p,userId:groomerId}))}:{groomerId})};
   const response=await employeeFetch('/api/tickets',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({ticketId:t.id,scheduledStart:scheduledStart.toISOString(),expectedStart:expectedStart?.toISOString(),...changes})});
   const result=await response.json();
   if(!response.ok)throw Error(result.error||'Appointment could not move.');
   setHover(null);
   window.dispatchEvent(new CustomEvent('groompro:ticket-changed',{detail:{ticketId:t.id,calendarMove:true,scheduledStart:result.ticket?.scheduledStart}}));
   return true;
  }catch(error){setError((error as Error).message)}
  finally{movingIds.current.delete(t.id)}
 }
 async function drop(e:React.DragEvent<HTMLDivElement>,resource:Resource){
  e.preventDefault();const item=drag.current;drag.current=null;if(!item)return;
  const start=localToInstant(localInputDate(slotDate({clientY:e.clientY-(item.offsetY||0)},e.currentTarget)),timezone);
  if(item.block&&resource.kind!=='unassigned'){
   await saveBlock({...item.block,resourceKind:resource.kind,resourceId:resource.id,start:start.toISOString(),end:new Date(+start+(+new Date(item.block.end)-+new Date(item.block.start))).toISOString()});
  }else if(item.ticket)await moveToResource(item.ticket,start,resource);
 }
 function resizeBlock(e:React.PointerEvent,block:CalendarBlock,edge:'start'|'end'){e.stopPropagation();e.preventDefault();const y=e.clientY;const element=e.currentTarget as HTMLElement;element.setPointerCapture(e.pointerId);const finish=(ev:PointerEvent)=>{element.removeEventListener('pointerup',finish);const delta=Math.round((ev.clientY-y)/pixelsPerMinute/5)*5*60000;const next={...block,[edge]:new Date(+new Date(block[edge])+delta).toISOString()};if(+new Date(next.end)>+new Date(next.start)&&delta)void saveBlock(next)};element.addEventListener('pointerup',finish,{once:true})}

 const[pushing,setPushing]=useState(false),[pushMessage,setPushMessage]=useState(""),[pushError,setPushError]=useState("");
 async function pushSelectedDate(){const selectedDate=dateInput(date);setPushing(true);setPushMessage("");setPushError("");try{const r=await employeeFetch("/api/whiteboard",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({date:selectedDate})});const result=await r.json();if(!r.ok)throw new Error(result.error||"Whiteboard could not be prepared.");onWhiteboardPrepared?.(selectedDate);setPushMessage(`${result.ticketCount} appointments pushed to Whiteboard for ${selectedDate}.`)}catch(e){setPushError(e instanceof Error?e.message:"Whiteboard could not be prepared.")}finally{setPushing(false)}}
 const[overrides,setOverrides]=useState<DateOverride[]>([]);
 const [shopHours,setShopHours]=useState<{hours:DayHours[];specialHours?:Array<{date:string;closed:boolean;open:string;close:string}>}>({hours:defaultHours()});
 const[timezone,setTimezone]=useState("America/Chicago");
 const ticketRevision=useRef(0),changedTickets=useRef(new Map<string,number>());const loadedRange=useRef('');const[date,setDate]=useState(()=>dayStart(new Date())),[view,setView]=useState<"Day"|"Week">("Day"),[employees,setEmployees]=useState<Employee[]>([]),[tickets,setTickets]=useState<Ticket[]>([]),[assets,setAssets]=useState<Asset[]>([]),[employeeSchedules,setEmployeeSchedules]=useState<Schedule[]>([]),[assetSchedules,setAssetSchedules]=useState<Schedule[]>([]),[loading,setLoading]=useState(true),[error,setErrorState]=useState(""),[workingOnly,setWorkingOnly]=useState(false),[query,setQuery]=useState(""),[show,setShow]=useState("all"),[reload,setReload]=useState(0),[now,setNow]=useState(()=>new Date());

 useEffect(()=>{if(!optionsOpen)return;const outside=(e:PointerEvent)=>{if(!(e.target as Element).closest('.gp-calendar-tools'))setOptionsOpen(false)},escape=(e:KeyboardEvent)=>{if(e.key==='Escape'){setOptionsOpen(false);calendarRoot.current?.querySelector<HTMLButtonElement>('.gp-calendar-overflow')?.focus()}};document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape);return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape)}},[optionsOpen]);
 function setError(message:string){setErrorState(message);if(message&&message!=='Error'&&!/^(Error: )?Action cancelled\.$/.test(message))window.dispatchEvent(new CustomEvent('groompro:save-error',{detail:{message}}))}

 useEffect(()=>{if(!visible)return;const timer=setInterval(()=>setNow(new Date()),30000);return()=>clearInterval(timer)},[visible]);
 useEffect(()=>{const changed=(event:Event)=>{if((event as CustomEvent).detail?.ticketIds?.length)setReload(value=>value+1)};window.addEventListener('groompro:catalog-synced',changed);return()=>window.removeEventListener('groompro:catalog-synced',changed)},[]);
 const calendarSync=useRef<{refresh:()=>Promise<void>;shared:()=>Promise<void>}|null>(null);
 const dayKey=dateInput(date);
 useEffect(()=>{
  const controller=new AbortController(), {signal}=controller;
  const rangeKey=scope+':'+dateInput(date)+':'+view;
  const end=new Date(date);end.setDate(end.getDate()+(view==="Week"?7:1));
  const range=(zone:string)=>new URL(`/api/calendar?start=${encodeURIComponent(localToInstant(`${dateInput(date)}T00:00`,zone).toISOString())}&end=${encodeURIComponent(localToInstant(`${dateInput(end)}T00:00`,zone).toISOString())}`,window.location.origin);
  function display(d:any,zone:string,readRevision:number){
   if(signal.aborted)return;
   loadedRange.current=rangeKey;setEmployees(d.employees||[]);setBlocks(d.blocks||[]);setTickets(previous=>{const byId=new Map(previous.map(t=>[t.id,t]));const incoming=(d.tickets||[]).filter((t:Ticket)=>(changedTickets.current.get(t.id)||0)<=readRevision);return [...incoming.map((t:Ticket)=>{const next=calendarWall(t,zone);const old=byId.get(t.id);return old&&JSON.stringify(old)===JSON.stringify(next)?old:next}),...previous.filter(t=>(changedTickets.current.get(t.id)||0)>readRevision)]});setAssets(d.assets||[]);setOverrides(d.scheduleOverrides||[]);setEmployeeSchedules(d.employeeSchedules||[]);setAssetSchedules(d.assetSchedules||[])
   setLoading(false);
  }
  let reading=false,received=false;
  async function refresh(){
   if(reading||signal.aborted)return;
   reading=true;
   const readRevision=ticketRevision.current;
   try{
    const config=await readCalendarHours(()=>employeeFetch('/api/operating-hours',{cache:'no-store'}),signal);
    if(signal.aborted)return;
    const zone=config.timezone;
    if(!signal.aborted&&Array.isArray(config.hours))setShopHours(config);
    const url=range(zone);
    const response=await employeeFetch(url.pathname+url.search,{cache:'no-store',signal});
    const data=await response.json();
    if(!response.ok){
     if(!signal.aborted&&[401,403].includes(response.status)){
      loadedRange.current='';setTickets([]);setBlocks([]);setEmployees([]);setAssets([]);
     }
     throw Error(data.error||'Calendar could not load.');
    }
    if(!signal.aborted){received=true;setTimezone(zone);display(data,zone,readRevision);setError('');}
   }catch(e){if(!signal.aborted && loadedRange.current!==rangeKey){setLoading(false);setError((e as Error).message);}}finally{reading=false}
  }
  function usablePrepared(data:any){
   // Online, refresh older device copies that predate the calendar's color facts.
   return data&&(!navigator.onLine||(data.tickets||[]).every((t:any)=>typeof t.isNewCustomer==='boolean'));
  }
  async function open(){
   if(loadedRange.current!==rangeKey){
    setLoading(true);
    const version=ticketRevision.current;
    const local=await preparedCalendar(scope,range).catch(()=>undefined);
    if(!received&&!signal.aborted&&local&&usablePrepared(local.data)){setTimezone(local.zone);if(Array.isArray(local.hours?.hours))setShopHours(local.hours);display(local.data,local.zone,version);}
   }

  }
  async function shared(){
   const version=ticketRevision.current;
   const local=await preparedCalendar(scope,range).catch(()=>undefined);
   if(local&&version===ticketRevision.current){if(usablePrepared(local.data))display(local.data,local.zone,version);else if(!signal.aborted)await refresh();}
  }
  calendarSync.current={refresh,shared};
  void open();
  void refresh();
  return()=>{controller.abort();calendarSync.current=null};
 },[dayKey,view,reload,moduleRevision,scope]);
 useEffect(()=>{
  const shared=()=>void calendarSync.current?.shared();
  const stop=visible?watchVisibleView(async()=>{await calendarSync.current?.refresh()},{refreshOnFocus:false}):undefined;
  window.addEventListener('groompro:shop-ticket',shared);
  return()=>{stop?.();window.removeEventListener('groompro:shop-ticket',shared)};
 },[visible]);
 useEffect(()=>{
  const repaired=(event:Event)=>{
   const {ticketId,arrivalPriority,locationId,tenantId}=(event as CustomEvent).detail;
   const matches=(t:any)=>t.id===ticketId&&(!locationId||t.locationId===locationId)&&(!tenantId||t.tenantId===tenantId);
   setTickets(current=>current.map(t=>matches(t)?{...t,arrivalPriority}:t));
   setHover(current=>current&&matches(current.ticket)?{...current,ticket:{...current.ticket,arrivalPriority}}:current);
  };
  window.addEventListener('groompro:arrival-repaired',repaired);
  return()=>window.removeEventListener('groompro:arrival-repaired',repaired);
 },[setHover]);
 useEffect(()=>{const controllers=new Map<string,AbortController>();const changed=(event:Event)=>{const id=(event as CustomEvent).detail?.ticketId;if(!id)return;changedTickets.current.set(id,++ticketRevision.current);controllers.get(id)?.abort();const controller=new AbortController();controllers.set(id,controller);const end=new Date(date);end.setDate(end.getDate()+(view==='Week'?7:1));const params=new URLSearchParams({ticketId:id,start:localToInstant(`${dateInput(date)}T00:00`,timezone).toISOString(),end:localToInstant(`${dateInput(end)}T00:00`,timezone).toISOString()});employeeFetch(`/api/calendar?${params}`,{signal:controller.signal}).then(async r=>{const d=await r.json();if(!r.ok)throw Error(d.error);if(controller.signal.aborted)return;setTickets(previous=>[...previous.filter(t=>t.id!==id),...(d.tickets||[]).map((t:Ticket)=>calendarWall(t,timezone))])}).catch(e=>{if(!controller.signal.aborted)setError(e.message)}).finally(()=>{if(controllers.get(id)===controller)controllers.delete(id)})};window.addEventListener('groompro:ticket-changed',changed);return()=>{window.removeEventListener('groompro:ticket-changed',changed);controllers.forEach(c=>c.abort())}},[dayKey,view,timezone]);
 const filtered=useMemo(()=>{const q=query.trim().toLowerCase();return q?tickets.filter(t=>`${t.customer.firstName} ${t.customer.lastName} ${t.pets.map(p=>p.pet.name).join(" ")} ${t.lines.map(l=>l.description).join(" ")} ${t.orderNumber}`.toLowerCase().includes(q)):tickets},[tickets,query]);
 function schedulesFor(kind:'employee'|'asset',id:string){const rows=(kind==='employee'?employeeSchedules:assetSchedules).filter(s=>kind==='employee'?s.userId===id:s.assetId===id);const match=overrides.find(o=>o.resourceKind===kind&&o.resourceId===id&&o.date===dateInput(date));if(!match)return rows.filter(s=>s.dayOfWeek===date.getDay());const resolved=effectiveShift(rows,overrides,kind,id,dateInput(date));return resolved?[{...resolved,dayOfWeek:date.getDay()}]:[]}
 const visibleEmployees=employees.filter(e=>e.active&&(!workingOnly||schedulesFor('employee',e.id).length>0||tickets.some(t=>t.plannedAssignments?.some(p=>p.userId===e.id&&p.calendarAvailabilityApproved&&dateInput(petSchedule(t,p.petId).start)===dateInput(date)))));
 const employeeIds=new Set(visibleEmployees.map(e=>e.id));
 const visibleAssetIds=new Set(show==='employees'?[]:assets.filter(a=>!workingOnly||schedulesFor('asset',a.id).length>0).map(a=>a.id));
 function planFits(ticket:Ticket,userId:string,petId:string){
  const {start,durationMin}=petSchedule(ticket,petId);
  const end=new Date(+start+durationMin*60000),day=dateInput(start);
  if(!Number.isFinite(+start)||dateInput(end)!==day)return false;
  const special=overrides.find(o=>o.resourceKind==='employee'&&o.resourceId===userId&&o.date===day);
  const hours=special?(special.dayOff?[]:[special]):employeeSchedules.filter(s=>s.userId===userId&&Number(s.dayOfWeek)===start.getDay());
  return hours.some(s=>s.startTime&&s.endTime&&minutesAt(start)>=clockMinutes(s.startTime)&&minutesAt(end)<=clockMinutes(s.endTime));
 }
 const workspace=ticketWorkspace(presentation.posLayout);
 const resources:Resource[]=[
  ...(show!=='assets'?[{id:'unassigned',name:'Unassigned',kind:'unassigned' as const,schedules:[]}]:[]),
  ...(show!=='assets'?visibleEmployees.map(e=>({id:e.id,name:employeeName(e),kind:'employee' as const,schedules:schedulesFor('employee',e.id)})):[]),
  ...(show!=='employees'?assets.filter(a=>!workingOnly||schedulesFor('asset',a.id).length>0).map(a=>({id:a.id,name:a.name,kind:'asset' as const,schedules:schedulesFor('asset',a.id)})):[])
 ];
 const positions=new Map(workspace.calendarResourceOrder.map((id,index)=>[id,index]));
 resources.sort((a,b)=>(positions.get(a.id)??Infinity)-(positions.get(b.id)??Infinity));
 const localNow=new Date(wallTime(now,timezone));
 const layout=appointmentLayout(calendarPetCards(filtered),date);
 const weekThrough=new Date(date);weekThrough.setDate(weekThrough.getDate()+6);
 const agenda=view==='Day'?layout:Array.from({length:7},(_,i)=>{const day=new Date(date);day.setDate(day.getDate()+i);return appointmentLayout(calendarPetCards(filtered),day)}).flat();
 const hoursForDate=shopHours.specialHours?.find(h=>h.date===dateInput(date))??shopHours.hours.find(h=>h.day===date.getDay());
 const openMinute=hoursForDate&&!hoursForDate.closed?clockMinutes(hoursForDate.open):480;
 const closeMinute=hoursForDate&&!hoursForDate.closed?clockMinutes(hoursForDate.close):1020;
 const fullDay=closeMinute<=openMinute||closeMinute-openMinute>=1439;
 const firstMinute=fullDay?0:Math.max(0,Math.floor((openMinute-30)/30)*30);
 // The last labeled slot starts half an hour after closing.
 const lastMinute=fullDay?1440:Math.min(1440,Math.ceil((closeMinute+30)/30)*30+30);
 const visibleMinutes=lastMinute-firstMinute;
 const dayGridVisible=visible&&!mapOpen&&view==="Day"&&!dayList;
 useLayoutEffect(()=>{
  const scroll=gridScroll.current;
  if(!dayGridVisible||!scroll)return;
  const desktop=window.matchMedia('(min-width:1101px), (min-width:701px) and (hover:hover) and (pointer:fine)');
  const heading=scroll.querySelector<HTMLElement>('.gp-day-corner');
  const legend=scroll.querySelector<HTMLElement>('.gp-calendar-legend');
  const measure=()=>{
   scroll.style.setProperty('--pmi-grid-top',scroll.getBoundingClientRect().top+'px');
   const hasSheet=!!document.documentElement.style.getPropertyValue('--pmi-ticket-sheet-top');
   const available=scroll.clientHeight-(heading?.offsetHeight??0)-(legend?.offsetHeight??0);
   setPixelsPerMinute(desktop.matches||width==="all"||width==="fit"
    ? Math.max(hasSheet?DEFAULT_CALENDAR_PIXELS_PER_MINUTE:0.15,Math.floor(available)/visibleMinutes)
    : DEFAULT_CALENDAR_PIXELS_PER_MINUTE);
  };
  const observer=new ResizeObserver(measure);
  observer.observe(scroll);
  if(heading)observer.observe(heading);
  if(legend)observer.observe(legend);
  desktop.addEventListener('change',measure);
  measure();
  return()=>{observer.disconnect();desktop.removeEventListener('change',measure)};
 },[dayGridVisible,visibleMinutes,width]);
 useEffect(()=>{
  if(!pushMessage)return;
  const timer=window.setTimeout(()=>setPushMessage(""),6500);
  return ()=>window.clearTimeout(timer);
 },[pushMessage]);
 const height=visibleMinutes*pixelsPerMinute;
 useEffect(()=>{if(requestedDate)setDate(dayStart(new Date(requestedDate+"T12:00:00")))},[requestedDate]);
 useLayoutEffect(()=>{
  const grid=gridScroll.current;
  if(width!=="all"||!dayGridVisible||!grid)return;

  for(const column of grid.querySelectorAll<HTMLElement>(".gp-day-column")){
   let track=140;
   for(const card of column.querySelectorAll<HTMLElement>("[data-lanes]")){
    const content=card.querySelector<HTMLElement>(".pmi-card-content");
    if(!content)continue;
    track=Math.max(track,(content.offsetWidth+18)*Number(card.dataset.lanes));

   }
   column.style.setProperty("--pmi-show-width",track+"px");
  }

 });
 const move=(n:number)=>{const d=new Date(date);d.setDate(d.getDate()+n);setDate(d)};
 const describe=(t:Ticket)=>`${t.pets.map(p=>p.pet.name).join(", ")||"Appointment"} · ${t.customer.firstName} ${t.customer.lastName} · #${t.orderNumber} · ${t.scheduledStart?new Date(t.scheduledStart).toLocaleTimeString([],{hour:"numeric",minute:"2-digit"}):""} · ${t.lines.map(l=>l.description).join(", ")}`;
 const renderCard=(t:Ticket)=>{
  const full=calendarHoverTicket(t,tickets),state=mobileVisitStatus(full);
  const pets=t.calendarPetId?full.pets.filter(p=>p.pet.id===t.calendarPetId):t.pets;
  const order=full.arrivalPriority??(full.arrivalPriorityPending?full.localArrivalOrder:null);
  return <><span className="pmi-mobile-card"><strong>{order?'#'+order+' · ':''}{state.label}</strong>{pets.map(({pet})=><span key={pet.id||pet.name}><b>{pet.name}</b> · {pet.breed||'Breed unknown'} · {pet.weightLbs!=null?Number(pet.weightLbs)+' lb':'Weight unknown'}</span>)}<span>{full.customer.firstName} {full.customer.lastName}</span></span><AppointmentSummary ticket={t} settings={presentation} compactHeader={compactCards}/></>;
 };
 return <section ref={calendarRoot} className={"gp-calendar gp-calendar-dense gp-adaptive-calendar"+(optionsOpen?" gp-calendar-options-open":"")}><CalendarSidebar date={date} onDate={d=>{setDate(d);setView("Day")}} settings={ticketWorkspace(presentation.posLayout)} onFilters={showCalendarOptions} onSearch={focusSearch} onWhiteboard={()=>void pushSelectedDate()}/><div className="gp-calendar-primary"><div className="gp-calendar-compact-controls">
 {(ticketWorkspace(presentation.posLayout).showCalendarHeading||ticketWorkspace(presentation.posLayout).showNewPosTicket)&&<div className="gp-calendar-head">{ticketWorkspace(presentation.posLayout).showCalendarHeading&&<h1 className="gp-title">Calendar</h1>}{ticketWorkspace(presentation.posLayout).showNewPosTicket&&<button className="gp-btn primary" onClick={()=>onNewTicket(date)}>New POS Ticket</button>}</div>}
 <div className={"gp-calendar-commandbar"+(searchOpen?" gp-calendar-search-open":"")}><div className="gp-calendar-date-controls"><button className="gp-btn" aria-label="Previous date" onClick={()=>move(view==="Week"?-7:-1)}>‹</button><button className="gp-btn" onClick={()=>setDate(dayStart(new Date(wallTime(new Date(),timezone))))}>Today</button><button className="gp-btn" aria-label="Next date" onClick={()=>move(view==="Week"?7:1)}>›</button><input aria-label="Calendar date" type="date" value={dateInput(date)} onChange={e=>{if(e.target.value)setDate(dayStart(new Date(`${e.target.value}T12:00:00`)))}}/><strong className="gp-date">{view==="Week"?"Week of ":""}{dayText(date)}</strong></div>
 <button ref={searchButton} type="button" className="gp-btn gp-calendar-search-toggle" aria-label="Search calendar" aria-expanded={searchOpen} aria-controls="gp-calendar-search" data-filtering={Boolean(query)} onClick={searchOpen?closeSearch:focusSearch}>
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg>
 </button>
 <div id="gp-calendar-search" className="gp-calendar-search-controls" onKeyDown={event=>{if(event.key==='Escape'&&searchOpen)closeSearch()}}>
  <input ref={searchInput} aria-label="Search calendar" className="gp-search-input" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search calendar"/>
  <button type="button" className="gp-btn" onClick={()=>{setQuery('');searchInput.current?.focus()}}><svg className="gp-calendar-command-icon" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m4 15 9-10 7 7-7 8H9zm5-5 7 7M13 20h7"/></svg>Clear</button>
 </div>
 {!mapOpen&&<div className="gp-calendar-view-switch"><button className="gp-btn" aria-pressed={dayList} onClick={()=>setDayList(true)}><svg className="gp-calendar-command-icon" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 6h11M9 12h11M9 18h11M4 6h1m-1 6h1m-1 6h1"/></svg>List</button><button className="gp-btn" aria-pressed={!dayList} onClick={()=>setDayList(false)}><svg className="gp-calendar-command-icon" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 6h18v15H3zM7 3v6m10-6v6M3 11h18m-13 5h2m4 0h2"/></svg>Calendar</button></div>}
 <div className="gp-calendar-tools"><button type="button" className="gp-btn gp-calendar-overflow" aria-label="Calendar options" aria-expanded={optionsOpen} aria-controls="gp-calendar-options" onClick={()=>{setSearchOpen(false);setOptionsOpen(v=>!v)}}>⋮</button><div id="gp-calendar-options" className="gp-calendar-options"><button className="gp-btn gp-cal-whiteboard" onClick={()=>{void pushSelectedDate();setOptionsOpen(false)}} disabled={pushing} title={`Prepare Whiteboard for ${dateInput(date)}`}>{pushing?"Loading…":"Push to whiteboard"}</button><div className="gp-view-toggle">{(["Day","Week"] as const).map(v=><button key={v} className={!mapOpen&&view===v?"selected":""} onClick={()=>{setMapOpen(false);setView(v);setOptionsOpen(false)}}>{v}</button>)}</div><label className="gp-cal-show">Show <select aria-label="Show calendar resources" value={show} onChange={e=>{setShow(e.target.value);setOptionsOpen(false)}} disabled={view==="Week"}><option value="all">Employees + assets</option><option value="employees">Employees</option><option value="assets">Assets</option></select></label><label className="gp-cal-working-only"><input type="checkbox" checked={workingOnly} disabled={view==="Week"} onChange={e=>{setWorkingOnly(e.target.checked);setOptionsOpen(false)}}/> Working only</label><label className="gp-cal-columns">Columns <select aria-label="Calendar column width" value={width} onChange={e=>{changeWidth(e.target.value);setOptionsOpen(false)}} disabled={view==="Week"}><option value="fit">Fit all</option><option value="all">Show All</option><option value="100">100 px</option><option value="160">160 px</option><option value="220">220 px</option></select></label><div className="gp-cal-install"><InstallGroomPro/></div>{employeeRole&&coverageManagerRoles.includes(employeeRole)&&workspace.coverageRanges.length>0&&<button className="gp-btn gp-cal-coverage" type="button" onClick={()=>{setCoverageOpen(true);setOptionsOpen(false)}}>Assign Unassigned</button>}</div></div>
 </div></div>


 {coverageOpen&&<CalendarCoverage date={dateInput(date)} ranges={workspace.coverageRanges} onClose={()=>setCoverageOpen(false)} onApplied={count=>{setCoverageOpen(false);setCoverageMessage(count+' planned '+(count===1?'assignment':'assignments')+' updated.')}}/>}
 {coverageMessage&&<div role="status" className="gp-form-success">{coverageMessage} <DismissButton label="Dismiss coverage result" onClick={()=>setCoverageMessage('')}/></div>}
 {pushMessage&&<div role="status" className="gp-form-success pmi-push-toast">{pushMessage} <button type="button" aria-label="Dismiss Whiteboard notification" onClick={()=>setPushMessage("")}>×</button></div>}{pushError&&<div role="alert" className="gp-form-error">{pushError}</div>}
 {error&&<div role="alert" className="gp-form-error">{helpfulError(error)} <button className="gp-btn" onClick={()=>setReload(v=>v+1)}>Retry</button></div>}{mapOpen?<CalendarMap date={dateInput(date)} throughDate={view==="Week"?dateInput(weekThrough):dateInput(date)} onOpen={onOpenTicket}/>:dayList?<div className="gp-calendar-agenda">
 {agenda.length===0&&<p>No appointments for this {view.toLowerCase()}.</p>}
 {agenda.map(({ticket},index)=><button type="button" key={ticket.id+':'+(ticket.calendarPetId||index)} data-calendar-ticket={ticket.id} className={'gp-agenda-card gp-appointment-view'+((activeTicketId||hover?.ticket.id)===ticket.id?' gp-calendar-ticket-highlight':'')} style={cardStyle(ticket)} onPointerDown={e=>touchDown(e,ticket)} onPointerMove={touchMotion} onPointerUp={finishTouch} onPointerCancel={finishTouch} onContextMenu={e=>appointmentMenu(e,ticket)} onPointerEnter={e=>{if(e.pointerType==='mouse')showHover(ticket,e.currentTarget)}} onPointerLeave={e=>{if(e.pointerType==='mouse')leave()}} onFocus={e=>{if(pointerKind.current==='mouse')showHover(ticket,e.currentTarget)}} onBlur={()=>setHover(current=>current?.touch?current:null)} onClick={e=>{if(activateCalendarCell(e))openAppointment(ticket)}}>
  {view==='Week'&&ticket.scheduledStart&&<time>{new Date(ticket.scheduledStart).toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'})}</time>}{renderCard(ticket)}

 </button>)}
 </div>:view==="Day"?<><div ref={gridScroll} tabIndex={0} aria-label="Appointment calendar" className="gp-calendar-scroll"><div className="gp-day-grid" data-show-all={width==="all"} style={{"--pmi-resource-count":Math.max(1,resources.length),gridTemplateColumns:`48px repeat(${Math.max(1,resources.length)},${width==="fit"?"minmax(0,1fr)":width==="all"?"minmax(max-content,1fr)":width+"px"})`,minWidth:width==="fit"||width==="all"?undefined:48+resources.length*Number(width),"--gp-calendar-row-height":pixelsPerMinute*30+"px"} as React.CSSProperties}><div className="gp-day-corner">Time</div>{resources.map(r=><div key={r.id} className={`gp-day-heading ${r.kind}`} title={r.name}><strong>{r.name}</strong></div>)}{!resources.length&&<div className="gp-day-heading">No resources match this filter</div>}<div className="gp-time-rail" data-full-day={fullDay} style={{height}}>{Array.from({length:(lastMinute-firstMinute)/30},(_,i)=>firstMinute+i*30).map(m=><div key={m} style={{top:(m-firstMinute)*pixelsPerMinute}} title={timeLabel(m)}>{fullDay?timeLabel(m):String(Math.floor(m/60)%12||12)+":"+String(m%60).padStart(2,"0")}</div>)}</div>{resources.map(r=>{const resourceTickets=r.kind==="asset"?filtered.filter(t=>t.bookingAssetId===r.id):filtered.flatMap(t=>{if(visibleAssetIds.has(t.bookingAssetId||''))return [];const card=plannedCalendarCard(t,r.id,employeeIds,(id,pet)=>planFits(t,id,pet));return card?[card]:[]});
 const positioned=appointmentLayout(calendarPetCards(resourceTickets),date);
 const trackWidth=positioned.reduce((size,card)=>Math.max(size,card.lanes*142),Number(width)||100);
 return <div key={r.id} className={`gp-day-column ${r.kind}`} data-resource-id={r.id} data-kind={r.kind} style={{height,"--pmi-track-width":trackWidth+"px"} as React.CSSProperties} onClick={e=>{if(activateCalendarCell(e))emptySlot(e,r)}} onContextMenu={e=>{
  if((e.target as Element).closest('button,.gp-calendar-block'))return;
  e.preventDefault();
  setBlockMenu({x:e.clientX,y:e.clientY,slot:slotDate(e,e.currentTarget),resource:r});
 }} onDragOver={e=>e.preventDefault()} onDrop={e=>void drop(e,r)}>{blocks.filter(b=>b.resourceKind===r.kind&&b.resourceId===r.id).flatMap(b=>appointmentLayout([{id:b.id,scheduledStart:wallTime(new Date(b.start),timezone),durationMin:(+new Date(b.end)-+new Date(b.start))/60000}],date,1).map(pos=><div key={b.id} className="gp-calendar-block" onContextMenu={e=>{e.preventDefault();e.stopPropagation();setBlockMenu({x:e.clientX,y:e.clientY,block:b})}} style={{top:(pos.start-firstMinute)*pixelsPerMinute,height:Math.max(12,(pos.end-pos.start)*pixelsPerMinute)}}><button className="gp-block-resize" aria-label="Resize block start" onPointerDown={e=>resizeBlock(e,b,"start")}/><button draggable onDragStart={e=>{drag.current={block:b};e.dataTransfer.setData("text/plain",b.id)}} onDragEnd={()=>drag.current=null} onClick={e=>{e.stopPropagation();setBlockEdit(b)}}>{b.label}</button><button className="gp-block-resize" aria-label="Resize block end" onPointerDown={e=>resizeBlock(e,b,"end")}/></div>))}{r.schedules.map((s,i)=><div key={i} className="gp-working-hours" style={{top:(clockMinutes(s.startTime)-firstMinute)*pixelsPerMinute,height:(clockMinutes(s.endTime)-clockMinutes(s.startTime))*pixelsPerMinute}} title={`Available ${s.startTime}–${s.endTime}`}/>)}{positioned.map(({ticket:t,start,end,lane,lanes})=><button key={`${t.id}:${t.calendarPetId||''}`} draggable={!touchInput&&!t.calendarDragLocked&&!['CLOSED','CANCELLED','NO_SHOW'].includes(t.status)} onPointerDown={e=>touchDown(e,t)} onPointerMove={touchMotion} onPointerUp={finishTouch} onPointerCancel={finishTouch} onContextMenu={e=>appointmentMenu(e,t,r)} onDragStart={e=>{if(pointerKind.current!=='mouse'||t.calendarDragLocked){e.preventDefault();return}setHover(null);drag.current={ticket:t,offsetY:e.clientY-e.currentTarget.getBoundingClientRect().top};e.dataTransfer.setData("text/plain",t.id)}} onDragEnd={()=>drag.current=null} data-lanes={lanes} data-minutes={end-start} data-calendar-ticket={t.id} className={`gp-day-appointment gp-appointment-view ${t.status.toLowerCase()} ${(activeTicketId||hover?.ticket.id)===t.id?'gp-calendar-ticket-highlight':''}`} onPointerEnter={e=>{if(e.pointerType==='mouse'){setTouchInput(false);pointerKind.current='mouse';showHover(t,e.currentTarget)}}} onPointerLeave={e=>{if(e.pointerType==='mouse')leave()}} onFocus={e=>{if(pointerKind.current==='mouse')showHover(t,e.currentTarget)}} onBlur={()=>setHover(current=>current?.touch?current:null)} aria-label={`Open appointment ${describe(t)}`} onClick={e=>{e.stopPropagation();if(activateCalendarCell(e))openAppointment(t)}} style={{...cardStyle(t),top:(start-firstMinute)*pixelsPerMinute,height:Math.max(18,(end-start)*pixelsPerMinute-2),left:`calc(${lane/lanes*100}% + 1px)`,width:`calc(${100/lanes}% - 2px)`}}><span className="pmi-card-content">{renderCard(t)}</span>{touchHandle(t)}</button>)}</div>})}{date.toDateString()===localNow.toDateString()&&minutesAt(localNow)>=firstMinute&&minutesAt(localNow)<lastMinute&&<div className="gp-now-line" aria-label={`Current time ${timeLabel(minutesAt(localNow))}`} style={{gridRow:2,top:(minutesAt(localNow)-firstMinute)*pixelsPerMinute}}><span>{timeLabel(minutesAt(localNow))}</span></div>}</div><p className="gp-calendar-legend">Double-click an appointment to open it or an empty employee time slot to start a POS ticket. On touchscreens, tap once. Drag appointments to move them. Right-click an employee or asset time slot and choose Add Time Block. Drag a block edge to resize it. Shaded areas are outside scheduled hours; appointments without a visible employee appear under Unassigned.</p></div></>:<div className="gp-week-grid">{Array.from({length:7},(_,i)=>{const d=new Date(date);d.setDate(d.getDate()+i);const list=calendarPetCards(filtered).filter(t=>t.scheduledStart&&new Date(t.scheduledStart).toDateString()===d.toDateString());return <div key={i} className="gp-week-day" data-date={dateInput(d)} onContextMenu={e=>{if((e.target as Element).closest('button'))return;e.preventDefault();const slot=new Date(d);const source=appointmentClipboard?.ticket.scheduledStart;if(source){const time=new Date(source);slot.setHours(time.getHours(),time.getMinutes(),0,0)}else slot.setHours(9,0,0,0);setBlockMenu({x:e.clientX,y:e.clientY,slot})}} onDragOver={e=>e.preventDefault()} onDrop={async e=>{e.preventDefault();const t=drag.current?.ticket;drag.current=null;if(!t?.scheduledStart||t.calendarDragLocked)return;const next=new Date(t.scheduledStart);next.setFullYear(d.getFullYear(),d.getMonth(),d.getDate());if(t.calendarPetId){await moveCalendarPet(t,localToInstant(localInputDate(next),timezone));return}try{const r=await employeeFetch("/api/tickets",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({ticketId:t.id,scheduledStart:localToInstant(localInputDate(next),timezone).toISOString(),expectedStart:localToInstant(t.scheduledStart,timezone).toISOString()})});const result=await r.json();if(!r.ok)throw Error(result.error||"Appointment could not move.");window.dispatchEvent(new CustomEvent("groompro:ticket-changed",{detail:{ticketId:t.id,calendarMove:true,scheduledStart:result.ticket?.scheduledStart}}))}catch(error){setError((error as Error).message)}}}><button className="gp-btn" onClick={()=>{setDate(d);setView("Day")}}>{d.toLocaleDateString(undefined,{weekday:"short",month:"short",day:"numeric"})}</button>{list.map(t=><button key={`${t.id}:${t.calendarPetId||''}`} draggable={!touchInput&&!t.calendarDragLocked&&!['CLOSED','CANCELLED','NO_SHOW'].includes(t.status)} onPointerDown={e=>touchDown(e,t)} onPointerMove={touchMotion} onPointerUp={finishTouch} onPointerCancel={finishTouch} onContextMenu={e=>appointmentMenu(e,t)} onDragStart={e=>{if(pointerKind.current!=='mouse'||t.calendarDragLocked){e.preventDefault();return}setHover(null);drag.current={ticket:t,offsetY:e.clientY-e.currentTarget.getBoundingClientRect().top};e.dataTransfer.setData("text/plain",t.id)}} onDragEnd={()=>drag.current=null} data-calendar-ticket={t.id} className={"gp-week-appointment gp-appointment-view "+((activeTicketId||hover?.ticket.id)===t.id?'gp-calendar-ticket-highlight':'')} style={cardStyle(t)} onPointerEnter={e=>{if(e.pointerType==='mouse'){setTouchInput(false);pointerKind.current='mouse';showHover(t,e.currentTarget)}}} onPointerLeave={e=>{if(e.pointerType==='mouse')leave()}} onFocus={e=>{if(pointerKind.current==='mouse')showHover(t,e.currentTarget)}} onBlur={()=>setHover(current=>current?.touch?current:null)} onClick={e=>{e.stopPropagation();if(activateCalendarCell(e))openAppointment(t)}}>{renderCard(t)}{touchHandle(t)}</button>)}{!list.length&&<p>No appointments</p>}</div>})}</div>}{blockEdit&&<div className="gp-block-editor" role="dialog" aria-label="Time block"><h2>Time block</h2><label>Label<input data-help="Name why this time is unavailable, such as Lunch or Equipment cleaning, so staff can recognize the block." value={blockEdit.label} onChange={e=>setBlockEdit({...blockEdit,label:e.target.value})}/></label><label>Resource<select value={`${blockEdit.resourceKind}:${blockEdit.resourceId}`} onChange={e=>{const [resourceKind,resourceId]=e.target.value.split(":");setBlockEdit({...blockEdit,resourceKind:resourceKind as "employee"|"asset",resourceId})}}>{resources.filter(r=>r.kind!=="unassigned").map(r=><option key={r.id} value={`${r.kind}:${r.id}`}>{r.name}</option>)}</select></label>{(["start","end"] as const).map(key=><label key={key}>{key}<input type="datetime-local" value={wallTime(new Date(blockEdit[key]),timezone).slice(0,16)} onChange={e=>{if(e.target.value)setBlockEdit({...blockEdit,[key]:localToInstant(e.target.value,timezone).toISOString()})}}/></label>)}<button disabled={blockBusy} onClick={()=>void saveBlock(blockEdit)}>Save block</button>{blockEdit.revision>0&&<button disabled={blockBusy} onClick={()=>void saveBlock(blockEdit,true)}>Remove block</button>}<button onClick={()=>setBlockEdit(null)}>Cancel</button></div>}{visible&&hover&&createPortal(<CalendarHover onEnter={stay} onLeave={leave} hover={hover} onOpen={()=>openAppointment(hover.ticket,true)} onClose={()=>setHover(null)} fields={presentation.hoverFields} labels={presentation.hoverLabels} bold={presentation.hoverBold} arrivalPosition={presentation.hoverArrivalPosition} details={hoverDetails}/>,document.body)}{blockMenu&&createPortal(<div className="gp-calendar-context-menu" style={{left:Math.min(blockMenu.x,window.innerWidth-230),top:Math.max(8,Math.min(blockMenu.y,window.innerHeight-306)),minWidth:220}}>
  <button type="button" className="gp-calendar-menu-close" aria-label="Close Calendar menu" title="Close" onClick={()=>setBlockMenu(null)}>×</button>
  <button autoFocus className="gp-btn" onClick={()=>{setBlockMenu(null);window.dispatchEvent(new Event('groompro:open-pickup-notices'))}}>Ready for Pickup</button>
  {(blockMenu.block||blockMenu.resource?.kind==='employee'||blockMenu.resource?.kind==='asset')&&<button className="gp-btn" onClick={()=>{
   setBlockMenu(null);
   if(blockMenu.block)void saveBlock(blockMenu.block,true);
   else if(blockMenu.slot&&blockMenu.resource)newBlock(blockMenu.slot,blockMenu.resource);
  }}>{blockMenu.block?'Delete Block':'Add Time Block'}</button>}
  {blockMenu.ticket&&(['COPY','CUT'] as const).map(mode=><button key={mode} className="gp-btn" disabled={mode==='CUT'&&['CLOSED','CANCELLED','NO_SHOW'].includes(blockMenu.ticket!.status)} data-help={mode==='CUT'?'Move the whole family appointment when you paste. Nothing is removed until the move succeeds.':'Create a new visit with this appointment’s dogs and services. Payments and tips are not copied.'} onClick={()=>{setAppointmentClipboard({ticket:{...blockMenu.ticket!,calendarPetId:undefined},mode,scope});pasteKeys.current.clear();setBlockMenu(null)}}>{mode==='COPY'?'Copy Appointment':'Cut Appointment'}</button>)}
  <button className="gp-btn" disabled={!appointmentClipboard||appointmentClipboard.scope!==scope||!blockMenu.slot||pasteBusy} onClick={()=>void pasteAppointment()}>Paste Appointment</button>
  {appointmentClipboard&&<small>{appointmentClipboard.mode==='COPY'?'Copy':'Move'} Appointment #{appointmentClipboard.ticket.orderNumber} Here</small>}
 </div>,document.body)}{touchGhost&&createPortal(<div className="gp-calendar-touch-ghost" aria-hidden="true" style={{...cardStyle(touchGhost.ticket),left:touchGhost.x,top:touchGhost.y}}>{renderCard(touchGhost.ticket)}<small>{touchGhost.destination}</small></div>,document.body)}</div></section>;
}
// CALENDAR WORKSPACE ENDS HERE

"use client";
import {useAppointmentAppearance} from './use-appointment-appearance';
import {dateRangeShortcut,dateShortcuts} from '../lib/date-range-shortcuts';
import {ticketListRows,ticketSearchText} from '../lib/ticket-list';
import {helpfulError} from '../lib/human-communication';
import {ticketStatusLabel} from '../lib/ticket-status-label';
import {PortalRequests} from './portal-requests';
import {createPortal} from 'react-dom';
import {CalendarHover} from './calendar-hover';
import {AppointmentSummary} from './appointment-summary';
import {useAppointmentPreview} from './use-appointment-preview';
import {appointmentStyle} from '../lib/calendar-presentation';
import {useModuleRefresh,useRetryOnReturn} from "./module-view";
import {employeeFetch} from "../lib/employee-fetch";
import { useEffect, useMemo, useState, useRef } from "react";

type Ticket={id:string;orderNumber:number;scheduledStart:string|null;status?:string;customer:{firstName:string;lastName:string};pets:{pet:{name:string}}[];lines:{description:string}[]};
export function TicketsWorkspace({date,draftActions,onOpenTicket,onOpenCustomer,onNewTicket,refreshKey=0,requestsOnly=false}:{draftActions?:React.ReactNode;onOpenCustomer?:(id:string)=>void;requestsOnly?:boolean;refreshKey?:number;date:Date;onOpenTicket:(id:string)=>void;onNewTicket:()=>void}){
 const {visible,revision:moduleRevision}=useModuleRefresh(['/api/ticket','/api/pos-operation']);
 const[presentation,setPresentation]=useState<any>({hoverFields:[],statusStyles:{}});
 useAppointmentAppearance(setPresentation);
 const {hover,details,show,hide}=useAppointmentPreview(presentation,visible);
 const loaded=useRef(false);
 const[tickets,setTickets]=useState<Ticket[]>([]);const[query,setQuery]=useState("");const[status,setStatus]=useState("ALL");const[loading,setLoading]=useState(true);
 const localDate=(d:Date)=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
 const[from,setFrom]=useState(()=>localDate(date)),[through,setThrough]=useState(()=>localDate(date)),[error,setError]=useState('');
 function preset(name:string){const dates=dateRangeShortcut(name,localDate(new Date()));setFrom(dates.from);setThrough(dates.through)}

 const retry=useRetryOnReturn(!!error&&!loaded.current);
 useEffect(()=>{const c=new AbortController();setLoading(!loaded.current);setError('');employeeFetch(`/api/tickets/list?from=${from}&through=${through}${requestsOnly?'&requests=1':''}`,{signal:c.signal}).then(async r=>{const d=await r.json();if(!r.ok)throw Error(d.error);return d}).then(d=>{if(!c.signal.aborted){loaded.current=true;setTickets(ticketListRows(d.tickets))}}).catch(e=>{if(!c.signal.aborted)setError(String(e))}).finally(()=>{if(!c.signal.aborted)setLoading(false)});return()=>c.abort()},[from,through,refreshKey,moduleRevision,requestsOnly,retry]);
 const filtered=useMemo(()=>tickets.filter(t=>{const text=ticketSearchText(t);return(!query.trim()||text.includes(query.trim().toLowerCase()))&&(status==="ALL"||t.status===status)}),[tickets,query,status]);
 return <section className="gp-calendar gp-record-list">{requestsOnly&&<PortalRequests onOpenTicket={onOpenTicket} onOpenCustomer={onOpenCustomer}/>}<header className="gp-record-head"><h1 className="gp-title">{requestsOnly?'Appointment Requests':'Tickets'}</h1>
 <details className="gp-record-options"><summary aria-label={`Date range: ${from} through ${through}`}>{from===through?from:from+' – '+through}</summary><div>{dateShortcuts.map(name=><button className="gp-btn" key={name} onClick={()=>preset(name)}>{name}</button>)}<div className="gp-date-pair"><label>From<input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label><label>To<input type="date" value={through} onChange={e=>setThrough(e.target.value)}/></label></div></div></details>
 <button type="button" className="gp-btn primary" title="New POS Ticket" aria-label="New POS Ticket" onClick={onNewTicket}>+</button>{!requestsOnly&&draftActions}</header><div className="gp-record-body">{error&&<p role="alert">{helpfulError(error)}</p>}<div className="gp-record-search"><input aria-label="Search tickets" className="gp-search-input" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search order, customer, pet, or service"/><select aria-label="Ticket status" className="gp-search-input" value={status} onChange={e=>setStatus(e.target.value)}><option value="ALL">All Tickets</option>{["DRAFT","OPEN","CONFIRMED","CHECKED_IN","IN_PROGRESS","READY","CLOSED","CANCELLED","VOIDED","NO_SHOW"].map(s=><option key={s} value={s}>{ticketStatusLabel({status:s})}</option>)}</select></div>{filtered.length?<div className="gp-search-results">{filtered.map(t=><button key={t.id} className={"gp-customer-result gp-appointment-view"+(hover?.ticket.id===t.id?" gp-calendar-ticket-highlight":"")} style={appointmentStyle(t,presentation)} onMouseEnter={e=>show(t,e.currentTarget)} onMouseLeave={()=>hide()} onFocus={e=>show(t,e.currentTarget)} onBlur={()=>hide()} onClick={()=>{hide();onOpenTicket(t.id)}}><AppointmentSummary ticket={t} settings={presentation}/></button>)}</div>:<div className="gp-search-empty">No tickets match the current filters.</div>}</div>{visible&&hover&&createPortal(<CalendarHover hover={hover} fields={presentation.hoverFields||[]} labels={presentation.hoverLabels} bold={presentation.hoverBold} arrivalPosition={presentation.hoverArrivalPosition} details={details}/>,document.body)}</section>;
}

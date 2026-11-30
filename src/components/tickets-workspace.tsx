"use client";
import {ticketListRows,ticketSearchText} from '../lib/ticket-list';
import {helpfulError} from '../lib/human-communication';
import {ticketStatusLabel} from '../lib/ticket-status-label';
import {PortalRequests} from './portal-requests';
import {createPortal} from 'react-dom';
import {CalendarHover} from './calendar-hover';
import {AppointmentSummary} from './appointment-summary';
import {useAppointmentPreview} from './use-appointment-preview';
import {appointmentStyle} from '../lib/calendar-presentation';
import {useModuleRefresh} from "./module-view";
import {employeeFetch} from "../lib/employee-fetch";
import { useEffect, useMemo, useState, useRef } from "react";

type Ticket={id:string;orderNumber:number;scheduledStart:string|null;status?:string;customer:{firstName:string;lastName:string};pets:{pet:{name:string}}[];lines:{description:string}[]};
export function TicketsWorkspace({date,onOpenTicket,onOpenCustomer,onNewTicket,refreshKey=0,requestsOnly=false}:{onOpenCustomer?:(id:string)=>void;requestsOnly?:boolean;refreshKey?:number;date:Date;onOpenTicket:(id:string)=>void;onNewTicket:()=>void}){
 const {visible,revision:moduleRevision}=useModuleRefresh(['/api/ticket','/api/pos-operation']);
 const[presentation,setPresentation]=useState<any>({hoverFields:[],statusStyles:{}});
 useEffect(()=>{const load=()=>employeeFetch('/api/workflow-settings').then(r=>r.json()).then(d=>setPresentation(d.settings||{}));void load();window.addEventListener('groompro:appearance-changed',load);return()=>window.removeEventListener('groompro:appearance-changed',load)},[]);
 const {hover,details,show,hide}=useAppointmentPreview(presentation,visible);
 const loaded=useRef(false);
 const[tickets,setTickets]=useState<Ticket[]>([]);const[query,setQuery]=useState("");const[status,setStatus]=useState("ALL");const[loading,setLoading]=useState(true);
 const localDate=(d:Date)=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
 const[from,setFrom]=useState(()=>localDate(date)),[through,setThrough]=useState(()=>localDate(date)),[error,setError]=useState('');
 function preset(name:string){const start=new Date(),end=new Date();if(name==='Tomorrow'){start.setDate(start.getDate()+1);end.setDate(end.getDate()+1)}else if(name.includes('Week')){const offset=name==='Last Week'?-7:name==='Next Week'?7:0;start.setDate(start.getDate()-((start.getDay()+6)%7)+offset);end.setTime(+start);end.setDate(end.getDate()+6)}setFrom(localDate(start));setThrough(localDate(end))}
 useEffect(()=>{if(!visible)return;const c=new AbortController();setLoading(!loaded.current);setError('');employeeFetch(`/api/tickets/list?from=${from}&through=${through}${requestsOnly?'&requests=1':''}`,{signal:c.signal}).then(async r=>{const d=await r.json();if(!r.ok)throw Error(d.error);return d}).then(d=>{if(!c.signal.aborted){loaded.current=true;setTickets(ticketListRows(d.tickets))}}).catch(e=>{if(!c.signal.aborted)setError(String(e))}).finally(()=>{if(!c.signal.aborted)setLoading(false)});return()=>c.abort()},[from,through,refreshKey,visible,moduleRevision,requestsOnly]);
 const filtered=useMemo(()=>tickets.filter(t=>{const text=ticketSearchText(t);return(!query.trim()||text.includes(query.trim().toLowerCase()))&&(status==="ALL"||t.status===status)}),[tickets,query,status]);
 return <section className="gp-calendar">{requestsOnly&&<PortalRequests onOpenTicket={onOpenTicket} onOpenCustomer={onOpenCustomer}/>}<div className="gp-calendar-head" style={{padding:24}}><div><h1 className="gp-title">{requestsOnly?'Appointment requests':'Tickets'}</h1><p className="gp-subtitle">Appointments, services, customers and ticket status from {from} through {through}.</p></div><div className="gp-actions"><button className="gp-btn primary" onClick={onNewTicket}>New POS Ticket</button></div></div><div style={{padding:"0 24px 24px"}}><div className="gp-staff-week-toolbar">{["Today","Tomorrow","Last Week","This Week","Next Week"].map(name=><button className="gp-btn" key={name} onClick={()=>preset(name)}>{name}</button>)}<label>From<input type="date" value={from} onBlur={e=>setFrom(e.currentTarget.value)} onChange={e=>setFrom(e.target.value)}/></label><label>Through<input type="date" value={through} onBlur={e=>setThrough(e.currentTarget.value)} onChange={e=>setThrough(e.target.value)}/></label></div>{error&&<p role="alert">{helpfulError(error)}</p>}<div className="gp-form-grid"><input className="gp-search-input" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search order, customer, pet, or service"/><select className="gp-search-input" value={status} onChange={e=>setStatus(e.target.value)}><option value="ALL">All Tickets</option>{["DRAFT","OPEN","CONFIRMED","CHECKED_IN","IN_PROGRESS","READY","CLOSED","CANCELLED","VOIDED","NO_SHOW"].map(s=><option key={s} value={s}>{ticketStatusLabel({status:s})}</option>)}</select></div>{filtered.length?<div className="gp-search-results">{filtered.map(t=><button key={t.id} className={"gp-customer-result gp-appointment-view"+(hover?.ticket.id===t.id?" gp-calendar-ticket-highlight":"")} style={appointmentStyle(t,presentation)} onMouseEnter={e=>show(t,e.currentTarget)} onMouseLeave={()=>hide()} onFocus={e=>show(t,e.currentTarget)} onBlur={()=>hide()} onClick={()=>{hide();onOpenTicket(t.id)}}><AppointmentSummary ticket={t} settings={presentation}/></button>)}</div>:<div className="gp-search-empty">No tickets match the current filters.</div>}</div>{visible&&hover&&createPortal(<CalendarHover hover={hover} fields={presentation.hoverFields||[]} labels={presentation.hoverLabels} arrivalPosition={presentation.hoverArrivalPosition} details={details}/>,document.body)}</section>;
}

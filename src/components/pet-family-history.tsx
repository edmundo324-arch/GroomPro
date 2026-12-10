"use client";
import {useAppointmentAppearance} from './use-appointment-appearance';
import {helpfulError} from '../lib/human-communication';
import {useEffect,useState} from 'react';
import {employeeFetch} from '@/src/lib/employee-fetch';
import {FloatingEditorWindow} from './floating-editor-window';
import {appointmentStyle} from '../lib/calendar-presentation';
import {CustomerEditor} from './customer-editor';
import type {PetRecord} from './pet-editor';
export function PetFamilyTransfer({pet,onSaved,onClose}:{pet:PetRecord;onSaved:(pet:PetRecord)=>void;onClose:()=>void}){
 const [prepaid,setPrepaid]=useState<any[]|null>(null),[decisions,setDecisions]=useState<Record<string,string>>({});
 useEffect(()=>{let active=true;employeeFetch('/api/pets/transfer?petId='+encodeURIComponent(pet.id)).then(async r=>{const d=await r.json();if(!r.ok)throw Error(d.error);if(active)setPrepaid(d.packages)}).catch(e=>{if(active)setError(e.message)});return()=>{active=false}},[pet.id]);
 const [query,setQuery]=useState(''),[customers,setCustomers]=useState<any[]>([]),[chosen,setChosen]=useState<any>(null),[creating,setCreating]=useState(false),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 useEffect(()=>{const abort=new AbortController();const timer=setTimeout(()=>{employeeFetch('/api/customers/search?q='+encodeURIComponent(query)+'&limit=50',{signal:abort.signal}).then(async r=>{if(!r.ok)throw Error('Could not find customers. Try again while connected.');return r.json()}).then(d=>setCustomers((d.customers||[]).filter((c:any)=>c.id!==pet.customerId))).catch(e=>{if(!abort.signal.aborted)setError(e.message)})},200);return()=>{clearTimeout(timer);abort.abort()}},[query,pet.customerId]);
 async function transfer(){setBusy(true);setError('');try{const r=await employeeFetch('/api/pets/transfer',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({petId:pet.id,customerId:pet.customerId,newCustomerId:chosen.id,prepaidDecisions:(prepaid||[]).map(p=>({purchaseId:p.id,revision:p.revision,action:decisions[p.id]}))})}),d=await r.json();if(!r.ok)throw Error(d.error);onSaved(d.pet)}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 return <><FloatingEditorWindow windowKey="pet-transfer" title={'Transfer '+pet.name} onClose={onClose} closeDisabled={busy}><div className="gp-editor-content"><p>Choose the family that now owns {pet.name}. Grooming history stays with {pet.name}; existing tickets and charges stay with the customer on those tickets.</p><label>Find family by phone or name<input value={query} onChange={e=>setQuery(e.target.value)}/></label><button type="button" className="gp-btn" onClick={()=>setCreating(true)}>Create new family</button><div className="gp-list">{customers.map(c=><button type="button" className="gp-customer-result" key={c.id} onClick={()=>setChosen(c)}>{c.firstName} {c.lastName} {c.phones?.map((p:any)=>p.number).join(', ')}</button>)}</div><p>{chosen?'New family: '+chosen.firstName+' '+chosen.lastName:'Choose the new family above.'}</p>{prepaid?.map(p=><label key={p.id}>{p.name} · {p.state==='PENDING'?'Purchase not yet closed':p.visits+' unused visits'}<select value={decisions[p.id]||''} onChange={e=>setDecisions({...decisions,[p.id]:e.target.value})} data-help="Choose whether these visits move with the dog or stay with the current family. Visits kept by the family cannot be used until another dog is assigned."><option value="">Choose what happens to these visits</option><option value="FOLLOW">Transfer with the dog</option><option value="KEEP">Keep with current family, unassigned</option></select></label>)}{error&&<p role="alert">{helpfulError(error)}</p>}<button type="button" className="gp-btn primary" disabled={!chosen||busy||prepaid===null||prepaid.some(p=>!decisions[p.id])} onClick={()=>void transfer()}>Transfer {pet.name}</button></div></FloatingEditorWindow>{creating&&<FloatingEditorWindow windowKey="transfer-new-family" title="New customer" onClose={()=>setCreating(false)}><div className="gp-editor-content"><CustomerEditor onSaved={c=>{setChosen(c);setCreating(false)}} onCancel={()=>setCreating(false)} onOpenExisting={id=>{const c=customers.find(c=>c.id===id);setChosen(c||null);setQuery(id);setCreating(false)}}/></div></FloatingEditorWindow>}</>;
}
export function PetTicketHistory({petId}:{petId:string}){
 const [appearance,setAppearance]=useState({});
 useAppointmentAppearance(setAppearance);
 const [tickets,setTickets]=useState<any[]>([]),[next,setNext]=useState<string|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 async function load(after=''){setBusy(true);setError('');try{const r=await employeeFetch('/api/pets/history?petId='+encodeURIComponent(petId)+(after?'&after='+encodeURIComponent(after):'')),d=await r.json();if(!r.ok)throw Error(d.error);setTickets(previous=>after?[...previous,...d.tickets]:d.tickets);setNext(d.next)}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 useEffect(()=>{setTickets([]);setNext(null);void load()},[petId]);
 useEffect(()=>{
  function moved(event:Event){
   const detail=(event as CustomEvent).detail;
   if(event.type==='groompro:ticket-changed'&&!detail?.calendarMove)return;
   if(!detail?.ticketId||!detail.scheduledStart)return;
   setTickets(rows=>rows.map(row=>row.id===detail.ticketId?{...row,scheduledStart:detail.scheduledStart}:row));
  }
  window.addEventListener('groompro:appointment-moved',moved);
  window.addEventListener('groompro:ticket-changed',moved);
  return()=>{
   window.removeEventListener('groompro:appointment-moved',moved);
   window.removeEventListener('groompro:ticket-changed',moved);
  };
 },[petId]);
 return <section><h4>Ticket history · all families</h4><p>Open the original ticket, including visits before this pet changed families.</p>{error&&<p role="alert">{helpfulError(error)} <button type="button" onClick={()=>void load()}>Retry</button></p>}<div className="gp-list">{tickets.map(t=><button type="button" className="gp-customer-result gp-colored-ticket gp-appointment-view" style={appointmentStyle(t,appearance)} key={t.id} onClick={()=>window.dispatchEvent(new CustomEvent('groompro:open-ticket',{detail:{ticketId:t.id,fromPetHistory:true}}))}>#{t.orderNumber} · {t.scheduledStart?new Date(t.scheduledStart).toLocaleString():'Unscheduled'} · {t.customer.firstName} {t.customer.lastName} · {t.status}</button>)}</div>{next&&<button type="button" disabled={busy} onClick={()=>void load(next)}>More tickets</button>}</section>;
}

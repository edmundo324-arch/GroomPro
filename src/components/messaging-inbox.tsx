"use client";
import {useEffect,useRef,useState,type ReactNode} from 'react';
import {employeeFetch} from '../lib/employee-fetch';
import {emailDeliveryMessage} from '../lib/email-delivery-message';
import {TypeFilters} from './type-filters';

type Contact={id:string;firstName:string;lastName:string};
type Entry={id:string;customerId:string;customer:Omit<Contact,'id'>;body:string;channel:string;direction:string;deliveryStatus?:string;isCampaign?:boolean;createdAt:string;receivedAt?:string|null;sentAt?:string|null};
type Props={loading:boolean;records:Entry[];customers:Contact[];selected:string;channels:string[];onChannels:(v:string[])=>void;error:string;onSelect:(id:string)=>void;composer:ReactNode;revision:number;onOpenCustomer:(id:string)=>void};
const name=(c?:Omit<Contact,'id'>)=>c?[c.firstName,c.lastName].filter(Boolean).join(' '):'';
const date=(e:Entry)=>e.receivedAt||e.sentAt||e.createdAt;
const type=(e:Entry)=>e.isCampaign?'CAMPAIGN':e.channel;

export function MessagingInbox({loading,records,customers,selected,channels,onChannels,error,onSelect,composer,revision,onOpenCustomer}:Props){
 const [query,setQuery]=useState(''),[mode,setMode]=useState<'list'|'thread'|'compose'>('list');
 const [history,setHistory]=useState<{id:string;rows:Entry[];error?:string}>();
 const threads=new Map<string,Entry>();
 const campaignsOnly=channels.length===1&&channels[0]==='CAMPAIGN';
 const term=query.trim().toLowerCase();
 for(const row of records){
   if(!channels.includes(type(row))||!(name(row.customer)+' '+row.body).toLowerCase().includes(term))continue;
   if(!threads.has(row.customerId))threads.set(row.customerId,row);
 }
 const started=useRef(false);
 const first=threads.keys().next().value;
 useEffect(()=>{
   if(started.current||!first||mode!=='list'||selected)return;
   started.current=true;
   if(window.matchMedia('(min-width:601px)').matches)onSelect(first);
 },[first,mode,selected,onSelect]);
 useEffect(()=>{
   if(!selected)return;
   let active=true;
   employeeFetch('/api/communications?customerId='+encodeURIComponent(selected)+(campaignsOnly?'&campaigns=1':''),{cache:'no-store'}).then(async r=>{
     const result=await r.json();if(!r.ok)throw Error(result.error||'Conversation could not load.');
     if(active)setHistory({id:selected,rows:result.communications||[]});
   }).catch(e=>{if(active)setHistory({id:selected,rows:[],error:e.message})});
   return ()=>{active=false};
 },[selected,revision,campaignsOnly]);
 const rows=(history?.id===selected?history.rows:records.filter(r=>r.customerId===selected)).filter(r=>channels.includes(type(r))).slice().sort((a,b)=>Date.parse(date(a))-Date.parse(date(b)));
 const customer=customers.find(c=>c.id===selected)||records.find(r=>r.customerId===selected)?.customer;
 return <div className="gp-inbox" data-view={mode}>
   <div className="gp-inbox-tools"><input className="gp-search-input" type="search" aria-label="Find conversation" placeholder="Find conversation…" value={query} onChange={e=>setQuery(e.target.value)}/>
     <TypeFilters label="Message Types" choices={[{value:'SMS',label:'Texts'},{value:'EMAIL',label:'Emails'},{value:'CAMPAIGN',label:'Campaigns'}]} selected={channels} onChange={onChannels}/>
     <button className="gp-btn primary" onClick={()=>{onSelect('');setMode('compose')}}>Compose</button></div>
   {error&&<p role="alert">{error}</p>}
   <div className="gp-inbox-columns"><nav aria-label="Recent conversations">{Array.from(threads.values(),r=><button key={r.customerId} aria-pressed={r.customerId===selected} onClick={()=>{onSelect(r.customerId);setMode('thread')}}><strong>{name(r.customer)}</strong><span>{r.body}</span></button>)}{!threads.size&&!error&&<p role="status">{loading?'Loading conversations…':query?'No matching conversations.':'No conversations yet.'}</p>}</nav>
     <section aria-label="Conversation"><button className="gp-btn gp-inbox-back" onClick={()=>setMode('list')}>‹ Conversations</button>
       {selected&&<><h2>{name(customer)||'Conversation'}</h2><button className="gp-btn" onClick={()=>onOpenCustomer(selected)}>Open Customer</button>
       {history?.id===selected&&history.error&&<p role="alert">{history.error}</p>}
       {rows.map(r=><article key={r.id} data-direction={r.direction}><small>{r.direction==='INBOUND'?'Received':r.deliveryStatus||'Recorded'} · {type(r)} · {new Date(date(r)).toLocaleString()}</small><p>{r.body}</p>{r.channel==='EMAIL'&&r.direction==='OUTBOUND'&&r.deliveryStatus&&<small>{emailDeliveryMessage(r.deliveryStatus)}</small>}</article>)}</>}
       {selected||mode==='compose'?composer:<p>Select a conversation or choose Compose.</p>}
     </section></div></div>;
}

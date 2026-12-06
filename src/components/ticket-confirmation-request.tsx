"use client";
import {helpfulError} from '../lib/human-communication';
import {useEffect,useRef,useState} from 'react';
import {employeeFetch} from '../lib/employee-fetch';
import {createPortal} from 'react-dom';
import {AppointmentMessageSettings} from './appointment-message-settings';
import {HelpPopup} from './help-popup';
export function TicketConfirmationRequest({compact=false,active=true,timezone,ticketId,visitStatus,scheduledStart,onEditCustomer}: {compact?:boolean;active?:boolean;timezone:string;ticketId:string;visitStatus:string;scheduledStart:string|null;onEditCustomer:(customerId:string)=>void}){
 const [notice,setNotice]=useState<any>(null),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);const operation=useRef(crypto.randomUUID()),currentTicket=useRef(ticketId);currentTicket.current=ticketId;
 const [retry,setRetry]=useState(0),[readError,setReadError]=useState('');
 const [warning,setWarning]=useState<{title:string;text:string}|null>(null),[setup,setSetup]=useState(false);
 const dialog=useRef<HTMLDialogElement>(null),sendButton=useRef<HTMLButtonElement>(null);
 useEffect(()=>{if(active&&(warning||setup)&&dialog.current&&!dialog.current.open)dialog.current.showModal()},[active,warning,setup]);
 useEffect(()=>{setWarning(null);setSetup(false)},[ticketId,active]);
 function dismiss(){dialog.current?.close();setWarning(null);setSetup(false);sendButton.current?.focus()}
 function warn(text:string,uncertain=false){setMessage('');setWarning({title:uncertain?'Check confirmation delivery':'Confirmation request not sent',text:helpfulError(text)})}
 useEffect(()=>{
  if(!active||!ticketId)return;
  let mounted=true,latest=0;
  setNotice(null);setMessage('');setReadError('');setBusy(false);operation.current=crypto.randomUUID();
  const refresh=async()=>{
   if(!ticketId)return;
   const sequence=++latest;
   try{
    const r=await employeeFetch('/api/tickets/confirmation-request?ticketId='+encodeURIComponent(ticketId),{cache:'no-store'});
    const data=await r.json();
    if(!r.ok||typeof data.canRequest!=='boolean')throw Error(data.error||'Reconnect to check whether this appointment can receive a confirmation request.');
    if(mounted&&sequence===latest){setNotice(data);setReadError('');}
   }catch(error){if(mounted&&sequence===latest){setNotice(null);setReadError(helpfulError((error as Error).message));}}
  };
  void refresh();
  const changed=(e:Event)=>{const url=String((e as CustomEvent).detail?.url||'');if(url.startsWith('/api/appointment-message-settings')||url.startsWith('/api/customers/')||url.startsWith('/api/tickets/'))void refresh()};
  const visibleRefresh=()=>{if(document.visibilityState==='visible')void refresh()};
  const timer=window.setInterval(visibleRefresh,60000);
  window.addEventListener('focus',visibleRefresh);window.addEventListener('online',refresh);window.addEventListener('groompro:data-changed',changed);
  return()=>{mounted=false;window.clearInterval(timer);window.removeEventListener('focus',visibleRefresh);window.removeEventListener('online',refresh);window.removeEventListener('groompro:data-changed',changed)};
 },[active,ticketId,visitStatus,scheduledStart,retry]);
 async function send(){if(busy)return;if(!notice){if(readError)warn(readError);else setRetry(v=>v+1);return;}if(!notice.canRequest){warn(notice.reason);return;}setBusy(true);try{const r=await employeeFetch('/api/tickets/confirmation-request',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ticketId,scheduledStart:notice.scheduledStart,operationId:operation.current})}),data=await r.json();if(!r.ok){if(currentTicket.current===ticketId)warn(data.error||'Check Communication History before trying again.',r.status>=500||/uncertain/i.test(data.error||''));return}if(currentTicket.current===ticketId){operation.current=crypto.randomUUID();setMessage(data.message);}}catch(e){if(currentTicket.current===ticketId)warn('Delivery could not be verified. Check Communication History before trying again.',true)}finally{if(currentTicket.current===ticketId)setBusy(false)}}
 const history:{id:string;channel:string;sentAt:string;source?:string;confirmationRequest?:boolean}[]=(notice?.sentHistory||[]).filter((entry:{confirmationRequest?:boolean})=>!compact||entry.confirmationRequest);
 const stamp=(entry:typeof history[number])=>(entry.channel==='SMS'?'Text':'Email')+' sent '+(entry.source==='Manual'?'by staff ':entry.source==='Automatic'?'automatically ':'')+new Intl.DateTimeFormat('en-US',{timeZone:timezone,dateStyle:'medium',timeStyle:'short'}).format(new Date(entry.sentAt));
 return <div className="gp-ticket-confirmation-request" style={{padding:'4px 10px'}}>
  {notice?.bouncedEmail&&<div role="alert">An email to <strong>{notice.bouncedEmail}</strong> bounced. Please check and correct this customer’s email at your earliest convenience. <button type="button" className="gp-btn" onClick={()=>onEditCustomer(notice.customerId)}>Fix email</button></div>}
  <button ref={sendButton} type="button" className="gp-btn" disabled={!ticketId||busy} onClick={send}>Send confirmation request</button>{(readError||notice?.canRequest===false)&&<button type="button" className="gp-warning-mark" aria-label="View confirmation request warning" onClick={()=>warn(readError||notice.reason)}>!</button>}<HelpPopup label="Send confirmation request">Ask the customer to confirm this appointment now, outside the normal schedule. The saved schedule and their reminder choices stay unchanged. If the customer is late and their dogs have not checked in, send an “Are you on your way?” message.</HelpPopup>{history.length>0&&<small aria-label={compact?'Sent confirmation requests':'Appointment messages sent'} tabIndex={compact?0:undefined} style={compact?undefined:{display:'inline-grid',gap:2,marginInline:8,fontSize:'0.78em',verticalAlign:'middle',maxHeight:'5em',overflowY:'auto'}}>{history.map((entry,index)=><time key={entry.id} title={stamp(entry)} dateTime={entry.sentAt}>{compact&&index>0&&<span aria-hidden="true"> | </span>}{compact?new Intl.DateTimeFormat('en-US',{timeZone:timezone,month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}).format(new Date(entry.sentAt)):stamp(entry)}</time>)}</small>}
  <span role="status">{message?helpfulError(message):readError||(!ticketId?'Save this appointment first.':!notice?'Checking appointment…':'')}</span>{readError&&<button type="button" className="gp-btn" onClick={()=>setRetry(v=>v+1)}>Try Again</button>}
 {active&&(warning||setup)&&createPortal(<dialog ref={dialog} className="gp-warning-dialog" role={setup?'dialog':'alertdialog'} aria-label={setup?'Appointment message setup':warning?.title} onCancel={e=>{e.preventDefault();dismiss()}}>
  {setup?<><h2>Appointment message setup</h2><AppointmentMessageSettings/><button type="button" onClick={dismiss}>Back to ticket</button></>:warning&&<>
   <h2><span aria-hidden="true" className="gp-warning-mark">!</span>{warning.title}</h2>
   <p>{warning.text}</p><footer>{notice?.canOpenSetup&&<button type="button" onClick={()=>setSetup(true)}>Open message setup</button>}<button type="button" autoFocus onClick={dismiss}>Back to ticket</button></footer>
  </>}
 </dialog>,document.body)}
 </div>;
}

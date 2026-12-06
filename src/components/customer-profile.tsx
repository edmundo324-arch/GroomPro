"use client";
import {inFamilyOrder} from '../lib/family-pet-order';
import {PetSurface} from './family-pet-color';
import {fieldLabel} from '../lib/field-discovery';
import {CustomerFollowUps} from './ticket-follow-ups';
import {CustomerDeposit} from './customer-deposit';
import {emailDeliveryMessage} from '../lib/email-delivery-message';
import {createPortal} from 'react-dom';
import {AppointmentSummary} from './appointment-summary';
import {CalendarHover} from './calendar-hover';
import {useAppointmentPreview} from './use-appointment-preview';
import {appointmentStyle} from '../lib/calendar-presentation';
import {DismissButton} from './dismiss-button';
import {usePetVisibility} from './use-pet-visibility';
import {FloatingEditorWindow,EditorWindowControls} from './floating-editor-window';
import {employeeName} from "../lib/employee-name";
import { useEffect, useId, useRef, useState } from "react";
import {PetCare} from "./pet-care";
import {PetEditor,PetRecord} from "./pet-editor";
import {PetPhotoEditor} from './pet-photo-editor';
import {PetPicture} from './pet-picture';
import {openPosTicket} from "../lib/workspace-navigation";
import {CustomerPortalSupport} from './customer-portal-support';
import {employeeFetch} from "../lib/employee-fetch";
import {CustomerEditor} from "./customer-editor";
import {CustomerAgreementTools} from './customer-agreement-tools';
import {useFittingTabs} from './fitting-tabs';

const blankCustomer=(id:string):Customer=>({id,firstName:'',lastName:'',email:null,notes:null,vipStatus:null,loyaltyPoints:0,balanceCents:0,phones:[],pets:[],tickets:[],communications:[]});
const profileSections=['Details','Pets','Account','Communication History','Purchase History','Agreements'];

function CustomerProfileTabs({active,onSelect}:{active:string;onSelect:(section:string)=>void}){
 const {root,measureRow,visible}=useFittingTabs<string,HTMLElement>(profileSections,['Details']);
 const overflow=profileSections.filter(section=>!visible.includes(section));
 const tabProps=(section:string)=>({
  className:section===active?'selected':undefined,
  'aria-current':section===active?'page' as const:undefined,
 });
 return <nav ref={root} className="gp-profile-tabs gp-profile-header-tabs" aria-label="Customer profile tabs">
  <div ref={measureRow} className="gp-tab-measure" aria-hidden="true" inert>
   {profileSections.map(section=><button type="button" key={section} data-tab-width={section} {...tabProps(section)}>{section}</button>)}
   <button type="button" className="gp-profile-more" data-more-width>⋯</button>
  </div>
  {visible.map(section=><button type="button" key={section} {...tabProps(section)} onClick={()=>onSelect(section)}>{section}</button>)}
  {overflow.length>0&&<details className="gp-profile-menu" onKeyDown={event=>{
   if(event.key==='Escape'){event.currentTarget.open=false;event.currentTarget.querySelector('summary')?.focus();}
  }}>
   <summary className="gp-profile-more" aria-label="More customer profile tabs">⋯</summary>
   <div className="gp-profile-overflow">{overflow.map(section=><button type="button" key={section} {...tabProps(section)} onClick={event=>{
    const menu=event.currentTarget.closest('details');
    if(menu){menu.open=false;menu.querySelector('summary')?.focus();}
    onSelect(section);
   }}>{section}</button>)}</div>
  </details>}
 </nav>;
}


type Customer={id:string;updatedAt?:string;firstName:string;lastName:string;email:string|null;notes:string|null;vipStatus:string|null;address1?:string|null;address2?:string|null;city?:string|null;state?:string|null;postalCode?:string|null;referralSource?:string;referredBy?:string;loyaltyPoints:number;balanceCents:number;creditCents?:number;phones:{id:string;label:string|null;number:string;isPrimary:boolean;smsEnabled:boolean;callEnabled:boolean}[];pets:PetRecord[];tickets:{appointmentTimezone?:string;id:string;orderNumber:number;scheduledStart:string|null;status:string;bookingDecision?:string;bookingSource?:string;lines:{lineType?:string;description:string;totalCents:number}[];payments:{amount:string;paymentType:string}[]}[];communications:{id:string;channel:string;direction:string;deliveryStatus?:string;body:string;createdAt:string}[]};
type Ledger={id:string;actorType:string;actorUser?:{firstName:string;lastName:string}|null;action:string;summary:string;occurredAt:string};
export function CustomerProfile({familyOrder,customerId:requestedCustomerId,onClose,onNewAppointment,onCreateTicket,initialPetId,initialDestination}:{familyOrder?:string[];customerId?:string;initialDestination?:{tab?:string;name:string;pet?:boolean};initialPetId?:string;onClose:()=>void;onNewAppointment?:(id:string)=>void;onCreateTicket?:(id:string)=>void}){const formId=useId();const profileHead=useRef<HTMLDivElement>(null);const [destination,setDestination]=useState(initialDestination);const[followUpCustomer,setFollowUpCustomer]=useState("");const[presentation,setPresentation]=useState<any>(null);const[createdId,setCreatedId]=useState("");const customerId=requestedCustomerId||createdId;const {showInactive,setShowInactive}=usePetVisibility(customerId);const[callingEnabled,setCallingEnabled]=useState(false);const[editing,setEditing]=useState(true);const[petEditing,setPetEditing]=useState<PetRecord|"new"|null>(null);const[photoEditing,setPhotoEditing]=useState<PetRecord|null>(null);const[record,setC]=useState<Customer|null>(null);const ready=!!record&&record.id===customerId;const c=ready?record:blankCustomer(customerId);const[tab,setTab]=useState(initialDestination?.tab||(initialPetId?'Pets':'Details'));const[loadError,setLoadError]=useState("");const[loadRevision,setLoadRevision]=useState(0);const displayedId=useRef<string|undefined>(undefined);displayedId.current=customerId||undefined;const[ledger,setLedger]=useState<Ledger[]|null>(null);const[ledgerError,setLedgerError]=useState("");const[accountRecord,setAccountRecord]=useState<{customerId:string;balanceCents:number;creditCents:number;loyaltyPoints:number;paymentMethodCount:number}|null>(null);const account=accountRecord?.customerId===customerId?accountRecord:null;const[accountError,setAccountError]=useState('');const[adjustType,setAdjustType]=useState("OWED");const[adjustAmount,setAdjustAmount]=useState("");const[adjustReason,setAdjustReason]=useState("");const[adjusting,setAdjusting]=useState(false);const[accountMessage,setAccountMessage]=useState("");
 useEffect(()=>{let live=true;const changed=(event:Event)=>{const path=String((event as CustomEvent).detail?.url||'');if(!path.startsWith('/api/pets/vaccinations?'))return;const petId=new URL(path,window.location.origin).searchParams.get('petId');if(!petId)return;void employeeFetch(path).then(async r=>{if(!r.ok)return;const data=await r.json();if(live)setC(current=>current&&current.id===customerId?{...current,pets:current.pets.map(p=>p.id===petId?{...p,vaccinations:data.records}:p)}:current);}).catch(()=>{});};window.addEventListener('groompro:data-changed',changed);return()=>{live=false;window.removeEventListener('groompro:data-changed',changed)}},[customerId]);
 useEffect(()=>{setPetEditing(null);setLedger(null);setLedgerError('');setAdjustAmount('');setAdjustReason('');setAccountMessage('');},[customerId]);
 useEffect(()=>{
  if(!customerId)return;
  let live=true;
  setLoadError('');
  setAccountError('');
  const encodedId=encodeURIComponent(customerId);
  employeeFetch('/api/customers/'+encodedId).then(r=>r.ok?r.json():Promise.reject()).then(data=>{
   if(!live||data.customer?.id!==customerId)return;
   setC(data.customer);
   setCallingEnabled(data.callingEnabled===true);
   if(initialPetId)setPetEditing(data.customer.pets.find((pet:PetRecord)=>pet.id===initialPetId)||null);
  }).catch(()=>{if(live)setLoadError('Customer could not be loaded.');});
  employeeFetch('/api/customers/account?customerId='+encodedId).then(r=>r.ok?r.json():Promise.reject()).then(data=>{
   if(live&&data.customer)setAccountRecord({...data.customer,customerId});
  }).catch(()=>{if(live)setAccountError('Account information could not be loaded.');});
  return()=>{live=false};
 },[customerId,initialPetId,loadRevision]);
 useEffect(()=>{
  if(!ready)return;
  const id=c.id,baseline=c.updatedAt;
  let cancelled=false,inFlight=false;
  const timer=setInterval(async()=>{
   if(document.visibilityState!=='visible'||inFlight)return;
   inFlight=true;
   try{
    const status=await fetch('/api/customer-agreement/staff?revision&customer='+encodeURIComponent(id),{cache:'no-store'});
    if(!status.ok||(await status.json()).updatedAt===baseline)return;
    const fresh=await employeeFetch('/api/customers/'+encodeURIComponent(id));
    if(fresh.ok&&!cancelled){const payload=await fresh.json();if(!cancelled&&displayedId.current===id)setC(payload.customer);}
   }catch{}finally{inFlight=false;}
  },5000);
  return()=>{cancelled=true;clearInterval(timer);};
 },[ready,c.id,c.updatedAt]);
 const appointmentPreview=useAppointmentPreview(presentation,tab==='Purchase History'&&ready);
 useEffect(()=>{if(tab!=='Purchase History')return;let alive=true;const load=()=>employeeFetch('/api/workflow-settings').then(r=>r.json()).then(d=>{if(alive)setPresentation(d.settings||{})}).catch(()=>{});void load();window.addEventListener('groompro:appearance-changed',load);return()=>{alive=false;window.removeEventListener('groompro:appearance-changed',load)}},[tab]);
 async function openLedger(){const targetId=c.id;if(!ready)return;if(ledger){setLedger(null);return}setLedgerError("");try{const r=await employeeFetch(`/api/customers/${targetId}/ledger`);const d=await r.json();if(displayedId.current!==targetId)return;if(!r.ok){setLedgerError(d.error||"Ledger could not be loaded.");return}setLedger(d.entries||[])}catch{setLedgerError("Ledger could not be loaded.")}}
 async function adjust(){const targetId=c.id;if(!ready)return;const dollars=Number(adjustAmount);const cents=Math.round(dollars*100);if(!Number.isFinite(dollars)||cents===0||!adjustReason.trim())return;setAdjusting(true);setAccountMessage("");try{const r=await employeeFetch("/api/customers/account",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({customerId:targetId,entryType:adjustType,amountCents:cents,reason:adjustReason})});const d=await r.json();if(!r.ok)throw new Error(d.error||"Account adjustment failed.");if(displayedId.current!==targetId)return;setAccountRecord({...d.customer,customerId:targetId});setAdjustAmount("");setAdjustReason("");setAccountMessage("Account updated.")}catch(e){setAccountMessage(e instanceof Error?e.message:"Account adjustment failed.")}finally{setAdjusting(false)}}
 useEffect(()=>{
  if(!ready||!destination?.pet)return;
  const first=c.pets.find(p=>showInactive||p.active!==false);
  if(first)setPetEditing(current=>current&&current!=='new'?current:first);
 },[ready,destination,customerId]);
 useEffect(()=>{
  const header=profileHead.current;if(!header)return;
  const find=(event:Event)=>{const entry=(event as CustomEvent).detail;setTab(entry.tab||'Details');setDestination({...entry});
  };
  header.addEventListener('groompro:reveal-profile-field',find);
  return()=>header.removeEventListener('groompro:reveal-profile-field',find);
 },[customerId]);
 useEffect(()=>{
  if(!destination)return;
  const profile=profileHead.current?.closest<HTMLElement>('.gp-editor-window');if(!profile)return;
  let timer:ReturnType<typeof setTimeout>;
  const reveal=()=>{
   const root=destination.pet?profile.querySelector<HTMLElement>('.gp-pet-window'):profile;
   if(!root)return;
   const name=destination.name==='Customer Notes'?'Permanent notes':destination.name;
   const target=Array.from(root.querySelectorAll<HTMLElement>('[data-search-name],label,.gp-label,h3,h4')).find(el=>(el.dataset.searchName||fieldLabel(el)).toLowerCase()===name.toLowerCase());
   if(!target)return;
   for(let detail=target.closest('details');detail;detail=detail.parentElement?.closest('details')||null)detail.open=true;
   if(target.matches('label'))(target as HTMLLabelElement).control?.focus({preventScroll:true});
   target.scrollIntoView({block:'center'});target.classList.add('gp-search-highlight');timer=setTimeout(()=>target.classList.remove('gp-search-highlight'),5000);observer.disconnect();
  };
  const observer=new MutationObserver(reveal);observer.observe(profile,{childList:true,subtree:true});reveal();return()=>{observer.disconnect();clearTimeout(timer)};
 },[destination,customerId]);
 const money=(n:number)=>`$${(n/100).toFixed(2)}`;return <FloatingEditorWindow windowKey="customer" title={customerId?"Customer Profile":"New customer"} existing className="gp-paper-editor" style={{zIndex:55}}><div ref={profileHead} data-customer-id={customerId} className="gp-floating-head gp-customer-profile-head"><div><div className="gp-floating-title">{ready?`${c.firstName} ${c.lastName}`:customerId?"Customer Profile":"New Customer"}</div>{c&&<div className="gp-floating-subtitle">Customer profile</div>}</div><EditorWindowControls icon/><DismissButton label="Dismiss customer profile" onClick={onClose}/><CustomerProfileTabs active={tab} onSelect={setTab}/> </div>{loadError&&<div role="alert" className="gp-form-error">{loadError} <button className="gp-btn" onClick={()=>setLoadRevision(v=>v+1)}>Retry</button></div>}{editing?<CustomerEditor onLatest={updated=>{if(displayedId.current===updated.id)setC(updated)}} formId={formId} hidden={tab!=='Details'} callingEnabled={callingEnabled} key={c.id||'new'} customer={customerId?c:undefined} waitingForRecord={!!customerId&&!ready} onSaved={updated=>{if(customerId&&displayedId.current!==updated.id)return;setC({...updated,phones:updated.phones||[],pets:updated.pets||[],tickets:updated.tickets||[],communications:updated.communications||[]});if(!customerId)setCreatedId(updated.id);setEditing(true)}} onOpenExisting={setCreatedId} onCancel={()=>{if(customerId)setEditing(false);else onClose()}}/>:tab==='Details'&&<button className="gp-btn" onClick={()=>setEditing(true)}>Edit customer</button>}{tab!=='Account'&&account&&account.balanceCents>0&&<div className="gp-profile-balance-warning">⚠ Customer has a balance due.</div>}<div className="gp-profile-body" aria-busy={!!customerId&&(tab==='Account'?!account&&!accountError:!ready&&!loadError)} hidden={tab==='Details'&&editing}>{tab==='Agreements'&&ready&&<CustomerAgreementTools key={c.id} customerId={c.id}/>}{tab==="Details"&&!editing&&<div className="gp-profile-grid"><div><span className="gp-label">Name</span>{c.firstName} {c.lastName}</div><div><span className="gp-label">Customer ID</span>{c.id}</div><div><span className="gp-label">Email</span>{c.email||"Not set"}</div><div><span className="gp-label">Address</span>{[c.address1,c.address2,c.city,c.state,c.postalCode].filter(Boolean).join(", ")||"Not set"}</div><div><span className="gp-label">How they found us</span>{c.referralSource||"Not set"}{c.referredBy&&<div>Referred by {c.referredBy}</div>}</div><div className="gp-profile-wide"><span className="gp-label">Notes</span>{c.notes||"No customer notes yet."}</div></div>}{tab==="Details"&&!editing&&<div className="gp-list">{c.phones.length?c.phones.map(p=><div className="gp-list-row" key={p.id}><strong>{callingEnabled&&p.callEnabled?<a href={"tel:"+p.number.replace(/[^\d+]/g,"")} aria-label={"Call "+p.number}>{p.number}</a>:p.number}</strong><span>{p.label||"Phone"}{p.isPrimary?" · Notification":""}</span><span>{p.smsEnabled?"SMS":""}{p.callEnabled?" · Calls":""}</span></div>):<div className="gp-profile-empty">No phone numbers recorded.</div>}</div>}{tab==="Pets"&&destination?.pet&&!petEditing&&ready&&!c.pets.some(p=>p.active!==false)&&<p>This customer has no active pets to open.</p>}{tab==="Pets"&&<div className="gp-list"><label><input type="checkbox" checked={showInactive} onChange={e=>setShowInactive(e.target.checked)}/>Show Inactive</label><button className="gp-btn primary" disabled={!ready} onClick={()=>setPetEditing("new")}>+ Add Pet</button>{ready&&petEditing&&<PetEditor key={petEditing==="new"?"new":petEditing.id} pet={petEditing==="new"?undefined:petEditing} customerId={c.id} ownerName={`${c.firstName} ${c.lastName}`} onSaved={pet=>{if(displayedId.current!==c.id)return;setC({...c,pets:[...c.pets.filter(p=>p.id!==pet.id),...(pet.customerId===c.id?[pet]:[])]});setPetEditing(null)}} onCancel={()=>setPetEditing(null)}/>} {c.pets.some(p=>showInactive||p.active!==false)?inFamilyOrder(c.pets,familyOrder).filter(p=>showInactive||p.active!==false).map(p=><PetSurface key={p.id} id={p.id} area="profiles"><button type="button" className="gp-customer-result" title="Click to Edit Pet; Right-Click for Photos" onContextMenu={event=>{event.preventDefault();event.stopPropagation();setPhotoEditing(p)}} onClick={()=>setPetEditing(p)}><PetPicture petId={p.id} pictureUrl={p.pictureUrl} name={p.name} style={{width:44,height:44,objectFit:'cover',borderRadius:5}}/><div><strong>{p.name}{p.active===false?" · Inactive":""}</strong><span>{p.breed||"Breed not set"}</span><PetCare pet={p}/></div><span>{p.vaccinations?.length||0} vaccination records</span><b>Edit pet</b></button></PetSurface>):<div className="gp-profile-empty">{ready?'No pets to show. Add a pet above or check Show Inactive.':''}</div>}</div>}{tab==="Account"&&<div>{accountError&&<p role="alert">{accountError} <button type="button" onClick={()=>setLoadRevision(v=>v+1)}>Retry</button></p>}<div className="gp-profile-grid"><div><span className="gp-label">Balance Owed</span><strong style={{color:account&&account.balanceCents>0?'#b00020':undefined}}>{account?money(account.balanceCents):''}</strong></div><div><span className="gp-label">Customer Credit</span><strong>{account?money(account.creditCents):''}</strong></div><div><span className="gp-label">Secret Rewards</span><strong>{account?account.loyaltyPoints.toLocaleString()+' points':''}</strong></div><div><span className="gp-label">Payment Card</span><strong>{account?(account.paymentMethodCount>0?'On File':'None'):''}</strong></div><div><span className="gp-label">VIP</span><strong>{ready?(c.vipStatus||'Not enrolled'):''}</strong></div></div><CustomerDeposit key={customerId} customerId={customerId||''} onRecorded={async()=>{const target=customerId;const r=await employeeFetch('/api/customers/account?customerId='+encodeURIComponent(target||''));if(r.ok&&displayedId.current===target){const d=await r.json();setAccountRecord({...d.customer,customerId:target})}}}/><div style={{marginTop:18,paddingTop:16,borderTop:"1px solid #ddd"}}><strong>Manager Account Adjustment</strong><div className="gp-responsive-form-grid" style={{display:"grid",gridTemplateColumns:"1fr 1fr 2fr auto",gap:8,marginTop:8,alignItems:"end"}}><div><span className="gp-label">Account</span><select className="gp-search-input" value={adjustType} onChange={e=>setAdjustType(e.target.value)}><option value="OWED">Balance Owed</option><option value="CREDIT">Customer Credit</option></select></div><div><span className="gp-label">Amount (+ / -)</span><input className="gp-search-input" inputMode="decimal" placeholder="10 or -10" value={adjustAmount} onChange={e=>setAdjustAmount(e.target.value)}/></div><div><span className="gp-label">Reason</span><input className="gp-search-input" value={adjustReason} onChange={e=>setAdjustReason(e.target.value)} placeholder="Reason for adjustment"/></div><button className="gp-btn primary" disabled={adjusting||!ready} onClick={adjust}>{adjusting?"Saving…":"Adjust"}</button></div>{accountMessage&&<div className="gp-form-success" style={{marginTop:8}}>{accountMessage}</div>}</div></div>}{tab==="Communication History"&&<div className="gp-list"><button type="button" className="gp-btn" disabled={!ready} onClick={()=>setFollowUpCustomer(c.id)}>Pending follow-ups</button>{c.communications.length?c.communications.map(x=><div className="gp-list-row" key={x.id}><div><strong>{x.channel} · {x.direction} · {x.deliveryStatus||"Recorded"}</strong><span>{new Date(x.createdAt).toLocaleString()}</span></div><span>{x.body}</span>{x.channel==='EMAIL'&&x.direction==='OUTBOUND'&&x.deliveryStatus&&<small>{emailDeliveryMessage(x.deliveryStatus)}</small>}</div>):<div className="gp-profile-empty">{ready?'No communications recorded.':''}</div>}</div>}{tab==="Purchase History"&&<div className="gp-list">{c.tickets.length?c.tickets.map(t=><button className={"gp-customer-result gp-colored-ticket gp-appointment-view"+(appointmentPreview.hover?.ticket.id===t.id?" gp-calendar-ticket-highlight":"")} style={presentation?appointmentStyle(t,presentation):undefined} key={t.id} onMouseEnter={e=>appointmentPreview.show({...t,customer:c},e.currentTarget)} onMouseLeave={appointmentPreview.hide} onFocus={e=>appointmentPreview.show({...t,customer:c},e.currentTarget)} onBlur={appointmentPreview.hide} onClick={()=>{appointmentPreview.hide();onClose();openPosTicket(t.id)}}><div><small>{t.bookingSource==="ONLINE"&&t.bookingDecision==="REQUESTED"?"Appointment request":t.scheduledStart&&new Date(t.scheduledStart)>new Date()?"Upcoming appointment":t.lines.every(l=>l.lineType==="PRODUCT")?"Merchandise purchase":"Grooming / services"}{t.scheduledStart?" · "+new Date(t.scheduledStart).toLocaleDateString(undefined,t.appointmentTimezone?{timeZone:t.appointmentTimezone}:undefined):""}</small><AppointmentSummary area="history" ticket={{...t,customer:c}} settings={presentation}/></div></button>):<div className="gp-profile-empty">{ready?'No purchase history recorded.':''}</div>}</div>}</div><div className="gp-profile-footer">{ready&&<CustomerPortalSupport key={c.id} customerId={c.id}/>}<button className="gp-btn" disabled={!ready} onClick={openLedger}>View Ledger</button><button className="gp-btn primary" disabled={!ready} onClick={()=>{onClose();const create=onCreateTicket||onNewAppointment;if(create)create(c.id);else openPosTicket(undefined,c.id)}}>New POS Ticket</button>{tab==='Details'&&editing&&<button type="submit" form={formId} className="gp-btn primary">SAVE</button>}</div>{(ledger||ledgerError)&&<div className="gp-ledger-panel"><div className="gp-floating-head"><div><div className="gp-floating-title">Customer Ledger</div><div className="gp-floating-subtitle">Account activity history</div></div><DismissButton label="Dismiss account history" onClick={()=>{setLedger(null);setLedgerError('')}}/></div>{ledgerError&&<div className="gp-form-error">{ledgerError}</div>}{ledger?.length?ledger.map(e=><div className="gp-ledger-row" key={e.id}><strong>{e.summary}</strong><span>{e.actorType==="SYSTEM"?"GroomPro System":(employeeName(e.actorUser)||"Employee")}</span><small>{e.action} · {new Date(e.occurredAt).toLocaleString()}</small></div>):<div className="gp-profile-empty">No ledger entries yet.</div>}</div>}{appointmentPreview.hover&&createPortal(<CalendarHover hover={appointmentPreview.hover} fields={presentation?.hoverFields||[]} labels={presentation?.hoverLabels} bold={presentation?.hoverBold} arrivalPosition={presentation?.hoverArrivalPosition} details={appointmentPreview.details}/>,document.body)}{photoEditing&&photoEditing.customerId===customerId&&createPortal(<PetPhotoEditor key={photoEditing.id} pet={photoEditing} onClose={()=>setPhotoEditing(null)} onSaved={pet=>{if(displayedId.current!==customerId)return;setC(previous=>previous?{...previous,pets:previous.pets.map(p=>p.id===pet.id?{...p,...pet}:p)}:previous)}}/>,document.body)}{followUpCustomer&&followUpCustomer===customerId&&<CustomerFollowUps customerId={followUpCustomer} onClose={()=>setFollowUpCustomer("")}/>}</FloatingEditorWindow>}

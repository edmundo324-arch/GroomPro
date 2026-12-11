"use client";
import {visitLabel} from '../lib/grooming-visit-label';
import {inFamilyOrder} from '../lib/family-pet-order';
import {groomingChoiceLabels} from "../lib/grooming-note-defaults";
import {PetTint,PetSurface} from './family-pet-color';
import {helpfulError} from '../lib/human-communication';
import {useEffect,useRef,useState} from 'react';
import {HelpPopup} from './help-popup';
import {employeeFetch} from '../lib/employee-fetch';
import {priorGroomingNotes,groomingSummary,noteLabels} from '../lib/grooming-notes-rules';
const emptyInstructions={classification:null,body:'',tbf:'',ears:'',tail:'',specialNotes:''};

export function useGroomingNoteVisibility(enabled=true){
 const [visibility,setVisibility]=useState({customer:true,pet:false,today:true,multiplePicks:false});
 useEffect(()=>{
  if(!enabled)return;
  let active=true;
  async function refresh(){
   try{
    const response=await employeeFetch('/api/workflow-settings');
    if(!response.ok)return;
    const data=await response.json(),settings=data.businessSettings||data.settings||{};
    if(active)setVisibility({customer:settings.showCustomerPermanentNotes!==false,pet:settings.showPetPermanentNotes===true,today:settings.showTodayGroomingNotes!==false,multiplePicks:settings.multipleGroomingPicks===true});
   }catch{/* Use factory visibility until the business settings are available. */}
  }
  void refresh();window.addEventListener('groompro:appearance-changed',refresh);
  return ()=>{active=false;window.removeEventListener('groompro:appearance-changed',refresh)};
 },[enabled]);
 return visibility;
}

function PermanentNoteField({label,hideLabel=false,value,available,onSave}:{label:string;hideLabel?:boolean;value:string;available:boolean;onSave:(value:string,previous:string)=>Promise<boolean>}){
 const [draft,setDraft]=useState<{value:string;previous:string}|null>(null);
 const saving=useRef(false);
 return <label>{!hideLabel&&label}<textarea aria-label={label} rows={hideLabel?1:2} aria-busy={!available} value={draft?.value??value}
  onChange={event=>{const next=event.target.value;setDraft(current=>({value:next,previous:current?.previous??value}))}}
  onBlur={async()=>{
   if(!available||!draft||saving.current||draft.value===value)return;
   saving.current=true;
   try{
    if(await onSave(draft.value,draft.previous))setDraft(current=>current===draft?null:current&&{...current,previous:draft.value});
   }finally{saving.current=false;}
  }}/>{draft&&available&&draft.previous!==value&&draft.value!==value&&<span role="alert">Saved notes differ from your text. <button type="button" onClick={()=>setDraft(current=>current?{...current,previous:value}:null)}>Keep my text</button><button type="button" onClick={()=>setDraft(null)}>Use saved notes</button></span>}</label>;
}

export function GroomingNotes({familyOrder,customerId,ticketId='',petId='',petName='',petIds=[],draftNotes={},onDraftChange}:{familyOrder?:string[];customerId:string;ticketId?:string;petId?:string;petName?:string;petIds?:string[];draftNotes?:Record<string,any>;onDraftChange?:(v:Record<string,any>)=>void}){
 const[loaded,setLoaded]=useState<{scope:string;payload:any}|null>(null),[filter,setFilter]=useState(petId),[error,setError]=useState(''),[editing,setEditing]=useState(''),[profileRecord,setProfileRecord]=useState('');
 const visibility=useGroomingNoteVisibility();
 const [picks,setPicks]=useState<any[]>([]);
 useEffect(()=>{
  let active=true;
  const refresh=()=>employeeFetch('/api/business-libraries?kind=grooming-picks').then(async r=>{if(r.ok){const d=await r.json();if(active)setPicks((d.rows||[]).filter((p:any)=>p.active))}}).catch(()=>{});
  void refresh();window.addEventListener('groompro:library-changed',refresh);window.addEventListener('groompro:grooming-notes-changed',refresh);
  return ()=>{active=false;window.removeEventListener('groompro:library-changed',refresh);window.removeEventListener('groompro:grooming-notes-changed',refresh)};
 },[customerId]);
 const scope=JSON.stringify([customerId,ticketId]);
 const data=loaded?.scope===scope?loaded.payload:null;
 const setData=(update:(current:any)=>any)=>setLoaded(previous=>previous?.scope===scope?{scope,payload:update(previous.payload)}:previous);
 const [readAttempt,setReadAttempt]=useState(0);
 useEffect(()=>{setFilter(petId);setProfileRecord('');setEditing('')},[petId,customerId]);
 const versions=useRef<Record<string,number>>({}),queue=useRef(Promise.resolve()),pending=useRef(0),alive=useRef(true),dirty=useRef(false);
 useEffect(()=>{alive.current=true;let stale=false;setError('');const refresh=()=>{if(pending.current||dirty.current)return;employeeFetch('/api/grooming-notes?customerId='+encodeURIComponent(customerId)+'&ticketId='+encodeURIComponent(ticketId)).then(async r=>{const d=await r.json();if(!r.ok)throw Error(d.error);if(stale||pending.current||dirty.current)return;for(const n of d.records)versions.current[n.id]=n.revision;setLoaded({scope,payload:d})}).catch(e=>{if(!stale)setError(e.message)})};refresh();window.addEventListener('groompro:grooming-notes-changed',refresh);return()=>{stale=true;alive.current=false;window.removeEventListener('groompro:grooming-notes-changed',refresh)}},[customerId,ticketId,scope,readAttempt]);
 function report(message:string){if(alive.current)setError(message);else window.dispatchEvent(new CustomEvent('groompro:save-error',{detail:{message}}))}
 function save(n:any,sourceId?:string){const payload={id:n.id,ticketId:n.ticketId,petId:n.petId,instructions:{...n.instructions},usual:n.usual,sourceId};pending.current++;queue.current=queue.current.then(async()=>{try{const r=await employeeFetch('/api/grooming-notes',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({...payload,revision:versions.current[n.id]})}),d=await r.json();if(!r.ok)throw Error(d.error);versions.current[n.id]=d.record.revision;dirty.current=false;if(alive.current)setError('');window.dispatchEvent(new CustomEvent('groompro:grooming-notes-changed',{detail:{ticketId,petId:n.petId}}));window.dispatchEvent(new CustomEvent('groompro:ticket-changed',{detail:{ticketId:n.ticketId}}))}catch(e){report((e as Error).message)}finally{pending.current--}})}
 async function permanent(kind:string,entity:any,value:string,previous:string){const field=kind==='LEGACY'?'groomingNotes':'notes';try{const r=await employeeFetch('/api/grooming-notes',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({permanent:kind,entityId:entity.id,value,previous})}),d=await r.json();if(!r.ok)throw Error(d.error);entity[field]=value;setError('');window.dispatchEvent(new CustomEvent('groompro:grooming-notes-changed'));return true;}catch(e){report((e as Error).message);return false;}}
 function change(n:any,key:string,value:any,immediate=false){dirty.current=!n.draft;const updated=key==='usual'?{...n,usual:value}:{...n,instructions:{...n.instructions,[key]:value}};if(n.draft)onDraftChange?.({...draftNotes,[n.petId]:{...draftNotes[n.petId],instructions:updated.instructions,usual:updated.usual}});else {setData((d:any)=>({...d,records:d.records.map((r:any)=>r.id===n.id?updated:r)}));if(immediate)save(updated)}}
 function noteField(label:string,entity:any,kind:string){const field=kind==='LEGACY'?'groomingNotes':'notes';return <PermanentNoteField hideLabel={kind==='CUSTOMER'} label={label} value={entity?.[field]||''} available={!!entity} onSave={(value,previous)=>permanent(kind,entity,value,previous)}/>}
 function fields(n:any){const locked=!!n.preview||!!n.lockedAt||!!n.deadline&&Date.now()>=+new Date(n.deadline);return <div><div className="gp-grooming-boxes"><label>Grooming type<select aria-label="Grooming type" disabled={locked} value={n.instructions.classification||''} onChange={e=>change(n,'classification',e.target.value||null,true)}><option value="">Choose</option>{Object.entries(groomingChoiceLabels).map(([type,label])=><option key={type} value={type}>{label}</option>)}</select></label>{(['body','tbf','ears','tail','specialNotes'] as const).map(k=><label key={k} data-grooming-field={k}>{noteLabels[k]}{picks.some(p=>p.field===k)&&<select aria-label={noteLabels[k]+' quick picks'} disabled={locked} value="" onChange={e=>{
 const pick=picks.find(p=>p.id===e.target.value);if(!pick)return;
 const value=visibility.multiplePicks?[n.instructions[k],pick.text].filter(Boolean).join('\n'):pick.text;
 if(value.length>4000){setError('Shorten the notes before adding this quick pick.');return}change(n,k,value,true);
 }}><option value="">Quick Picks</option>{picks.filter(p=>p.field===k).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>}<textarea aria-label={noteLabels[k]} rows={1} maxLength={4000} disabled={locked} value={n.instructions[k]} onChange={e=>change(n,k,e.target.value)} onBlur={()=>{if(!n.draft)save(n)}}/></label>)}</div><label><input type="checkbox" disabled={locked} checked={!!n.usual} onChange={e=>change(n,'usual',e.target.checked,true)}/>Save as this dog's usual haircut</label>{n.deadline&&<small style={{display:'block'}}>{locked?'Locked':'Editable until'} {new Date(n.deadline).toLocaleString()}</small>}{error&&!n.draft&&!locked&&<button type="button" className="gp-btn" onClick={()=>save(n)}>Retry saving these notes</button>}</div>}
 if(!customerId)return <p>Choose a customer to view grooming notes.</p>;
 const roster=inFamilyOrder<any>(data?.pets||[],familyOrder);
 const pets=data?roster.filter((p:any)=>!filter||p.id===filter):petId?[{id:petId,name:petName}]:[],records=(data?.records||[]).filter((n:any)=>!filter||n.petId===filter),name=(id:string)=>pets.find((p:any)=>p.id===id)?.name||'Pet';
 const history=ticketId||onDraftChange?priorGroomingNotes<any>(data?.records||[],ticketId).filter(n=>!filter||n.petId===filter):records.filter((n:any)=>n.ticketId!==ticketId);
 const historyDates=[...new Set(history.map((n:any)=>n.appointmentAt?new Date(n.appointmentAt).toLocaleDateString():''))];
 function profileNote(id:string){const today=new Date().toLocaleDateString();const own=records.filter((r:any)=>r.petId===id&&!r.imported);return own.find((r:any)=>r.id===profileRecord)||own.find((r:any)=>r.appointmentAt&&new Date(r.appointmentAt).toLocaleDateString()===today)||own.filter((r:any)=>r.appointmentAt&&+new Date(r.appointmentAt)>Date.now()).sort((a:any,b:any)=>+new Date(a.appointmentAt)-+new Date(b.appointmentAt))[0]||own[0]}
 return <section className="gp-grooming-notes" aria-busy={!data&&!error}><h3>Grooming notes</h3>{error&&<p role="alert">{helpfulError(error)} {!data&&<button type="button" onClick={()=>setReadAttempt(v=>v+1)}>Retry</button>}</p>}
 {visibility.customer&&<div className="gp-permanent-notes" key={customerId}><h4 className="gp-note-heading gp-note-permanent">Important Customer's Notes</h4>{noteField("Important Customer's Notes",data?.customer,'CUSTOMER')}</div>}
 {!petId&&<nav aria-label="Filter grooming notes by pet"><button type="button" className="gp-btn" aria-pressed={!filter} onClick={()=>setFilter('')}>All dogs</button>{roster.map((p:any)=><PetSurface key={p.id} id={p.id} area="notes"><button type="button" className="gp-btn" aria-pressed={filter===p.id} onClick={()=>setFilter(p.id)}>{p.name}</button></PetSurface>)}</nav>}
 {petId&&<strong className="pmi-note-dog-name">{pets[0]?.name||petName}</strong>}
 {visibility.pet&&pets.length>0&&<h4 className="gp-note-heading gp-note-permanent">Pet Permanent Notes</h4>}
 {visibility.pet&&pets.map((p:any)=><PetSurface key={p.id} id={p.id} area="notes"><div>{noteField(p.name,data?p:null,'PET')}</div></PetSurface>)}
 {visibility.today&&<><h4 className="gp-note-heading gp-note-appointment">Today’s Grooming Notes</h4>{pets.map((p:any)=>{let n=ticketId?records.find((n:any)=>n.ticketId===ticketId&&n.petId===p.id):undefined;if(!ticketId&&!onDraftChange){n=profileNote(p.id)}if(!n&&!ticketId&&onDraftChange&&data)n={draft:true,petId:p.id,instructions:draftNotes[p.id]?.instructions||data?.defaults[p.id]||emptyInstructions,usual:draftNotes[p.id]?.usual||false};const key='today:'+p.id,expanded=editing===key;
 return <PetSurface key={p.id} id={p.id} area="notes"><article><div className="pmi-note-summary"><strong>{p.name}</strong> · {groomingSummary(n?.instructions)||'No instructions'} <button type="button" className="gp-btn pmi-note-toggle" aria-expanded={expanded} onClick={()=>setEditing(expanded?'':key)}>{expanded?'Hide':'View / Edit'}</button></div>{expanded&&<>{petId&&!ticketId&&<>{n?<label>Appointment<select aria-label="Grooming notes appointment" value={n.id} onChange={e=>setProfileRecord(e.target.value)}>{records.filter((r:any)=>r.petId===p.id&&!r.imported).map((r:any)=><option key={r.id} value={r.id}>{visitLabel(r)} · Ticket #{r.orderNumber} · {r.status}</option>)}</select></label>:<>{data&&<p>Starting instructions for the next booking. Dated notes are saved with each appointment.</p>}</>}</>}{fields(n||{preview:true,instructions:emptyInstructions,usual:false})}</>}</article></PetSurface>})}</>}
 <h4 className="gp-note-heading gp-note-history">{petId&&!ticketId?'Grooming Notes':'Grooming history'}</h4><div className="gp-grooming-history">{history.map((n:any)=>{const target=petId&&!ticketId?profileNote(n.petId):records.find((r:any)=>r.petId===n.petId&&(ticketId?r.ticketId===ticketId:r.appointmentAt&&new Date(r.appointmentAt).toLocaleDateString()===new Date().toLocaleDateString()));const canCopy=onDraftChange?pets.some((p:any)=>p.id===n.petId):target&&!target.lockedAt&&(!target.deadline||Date.now()<+new Date(target.deadline));const date=n.appointmentAt?new Date(n.appointmentAt).toLocaleDateString():'';return <article key={n.id} data-history-shade={historyDates.indexOf(date)%2===0?'gray':undefined}><button type="button" className="gp-btn" disabled={!canCopy} title="Use these instructions for this dog's current appointment" onClick={()=>{if(onDraftChange&&!ticketId)onDraftChange({...draftNotes,[n.petId]:{instructions:{...n.instructions},usual:draftNotes[n.petId]?.usual||false,sourceId:n.id}});else if(target){const updated={...target,instructions:{...n.instructions}};setData((d:any)=>({...d,records:d.records.map((r:any)=>r.id===target.id?updated:r)}));save(updated,n.id)}}}><PetTint area="notes" id={n.petId}>{name(n.petId)}</PetTint> · {visitLabel(n)}{n.imported?' · Imported':''}{n.orderNumber!=null&&(n.matchedTicketId||!n.imported)?' · Ticket #'+n.orderNumber:''} · {groomingSummary(n.instructions)||'No instructions'}</button><button type="button" className="gp-btn pmi-note-toggle" aria-expanded={editing===n.id} onClick={()=>setEditing(editing===n.id?'':n.id)}>{editing===n.id?'Hide':'View / Edit'}</button>{(n.matchedTicketId||(!n.imported&&n.ticketId))&&<button type="button" className="gp-btn" onClick={()=>window.dispatchEvent(new CustomEvent('groompro:open-ticket',{detail:{ticketId:n.matchedTicketId||n.ticketId}}))}>Open ticket</button>}{editing===n.id&&<>{fields(n)}{n.sourceText&&<details><summary>Original imported comment</summary><p style={{whiteSpace:'pre-wrap'}}>{n.sourceText}</p></details>}{n.closureSnapshot&&<p>At ticket closure: {groomingSummary(n.closureSnapshot.instructions)}</p>}{n.finalSnapshot&&<p>Final locked notes: {groomingSummary(n.finalSnapshot.instructions)}</p>}</>}</article>})}</div>{!!data&&!history.length&&<p>No dated grooming history yet.</p>}{pets.map((p:any)=><PetSurface key={p.id} id={p.id} area="notes"><section><h4>{p.name} · Earlier free-text instructions<HelpPopup label="Earlier free-text instructions">Original grooming comments brought over from software such as 123Pet are preserved here. Recognized dated entries appear in Grooming history. Undated instructions remain available as a backup for the next booking. Find this field in Customer Profile → Pets → Edit pet → Grooming notes.</HelpPopup></h4>{noteField('Earlier free-text instructions',data?p:null,'LEGACY')}</section></PetSurface>)}
 </section>
}

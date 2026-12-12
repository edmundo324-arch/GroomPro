"use client";
import {helpfulError} from '../lib/human-communication';
import {CustomerTagFields} from './customer-tag-fields';
import {customerMessageFields,type CustomerMessagePreferences} from '@/src/lib/customer-message-preferences';
import {fieldHint} from '../lib/field-guide';
import {HelpPopup} from './help-popup';
import {FormDisclosure} from './form-disclosure';
import {CustomerReferralFields} from './customer-referral-fields';
import {customerAddressFields,customerDetailFields} from "@/src/lib/customer-details";
import {Fragment,useEffect,useRef,useState} from "react";
import {reconcileCustomer,contactSlots as withPhoneSlots} from "@/src/lib/customer-form-conflicts";
import {useCustomerEditors} from "./use-customer-editors";
import {employeeFetch} from "@/src/lib/employee-fetch";
export function CustomerEditor({customer,onLatest,onSaved,onCancel,onOpenExisting,formId,hidden=false,callingEnabled=false,waitingForRecord=false}:{onLatest?:(customer:any)=>void;waitingForRecord?:boolean;customer?:{tagIds?:string[];dateOfBirth?:string|null;id:string;updatedAt?:string;firstName:string;lastName:string;email:string|null;notes:string|null;phones?:any[];referralSource?:string;referredById?:string;referredBy?:string}&CustomerMessagePreferences&Partial<Record<keyof typeof customerDetailFields,string|null>>;formId?:string;hidden?:boolean;callingEnabled?:boolean;onSaved:(customer:any)=>void;onCancel:()=>void;onOpenExisting?:(id:string)=>void}){
 const expectedUpdatedAt=useRef(customer?.updatedAt);
 const readCustomer=()=>({tagIds:customer?customer.tagIds:[] as string[],dateOfBirth:customer?.dateOfBirth?.slice(0,10)||'',preferences:Object.fromEntries(Object.entries(customerMessageFields).map(([key,field])=>[key,(customer as any)?.[key]??field.initial])) as Required<CustomerMessagePreferences>,details:Object.fromEntries(Object.keys(customerDetailFields).map(k=>[k,(customer as any)?.[k]||''])),firstName:customer?.firstName||'',lastName:customer?.lastName||'',email:customer?.email||'',notes:customer?.notes||'',phone:'',phones:withPhoneSlots(customer?.phones||[]) as any[],referral:{referralSource:customer?.referralSource||'',referredById:customer?.referredById||'',referredBy:customer?.referredBy||''}});
 const [form,setForm]=useState(readCustomer),[busy,setBusy]=useState(false),[error,setError]=useState(''),[duplicate,setDuplicate]=useState<any>(null),[notice,setNotice]=useState('');
 const baseline=useRef(form);
 const hydrated=useRef(waitingForRecord?undefined:customer);
 const [differences,setDifferences]=useState<ReturnType<typeof reconcileCustomer>['differences']>([]);
 const hydrationConflict=differences.length>0;
 const dialog=useRef<HTMLDialogElement>(null);
 const [review,setReview]=useState(false);
 const editors=useCustomerEditors(customer?.id,!hidden&&!waitingForRecord,JSON.stringify(form)!==JSON.stringify(baseline.current));
 const marked=(group:string)=>differences.some(d=>d.path[0]===group)?'gp-conflict-field':undefined;
 useEffect(()=>{if(review&&!hidden&&dialog.current&&!dialog.current.open)dialog.current.showModal()},[review,hidden]);
 function conflictLabel(path:string[]){
  if(path[0]==='phones'){
   const row=[...form.phones,...(customer?.phones||[])].find(p=>p.id===path[1]||'new-'+p.number.replace(/\D/g,'')===path[1]);
   return ['Phone contacts',row?.contactName||row?.number,path[2]].filter(Boolean).join(' · ');
  }
  return path.join(' · ').replace(/([a-z])([A-Z])/g,'$1 $2');
 }
 const singleNumber=differences.length===1&&differences[0].path[0]==='phones'&&differences[0].path[2]==='number';
 const contactName=singleNumber?form.phones.find(p=>p.id===differences[0].path[1])?.contactName:'';
 const question=singleNumber?(contactName?`Which phone number should we keep for ${contactName}?`:'Which phone number should we keep?'):'Which profile details should we keep?';
 function comparisonValue(value:unknown,field:string[]){
  const text=display(value);
  if(field[0]==='phones'&&field[2]==='number'&&/^\d{10}$/.test(text))return text.replace(/^(\d{3})(\d{3})(\d{4})$/,'$1-$2-$3');
  return text;
 }
 function phoneMark(phone:any,field:string){
  const key=phone.id||'new-'+phone.number.replace(/\D/g,'');
  return differences.some(d=>d.path[0]==='phones'&&d.path[1]===key&&(!d.path[2]||d.path[2]===field))?'gp-conflict-field':undefined;
 }
 function display(value:unknown):string{
  if(value==null||value==='')return 'Empty';
  if(typeof value==='boolean')return value?'Yes':'No';
  if(Array.isArray(value))return value.map(display).join(', ');
  if(typeof value==='object')return Object.entries(value).filter(([k,v])=>k!=='id'&&v!=null&&v!=='').map(([k,v])=>k+' '+display(v)).join(' · ');
  return String(value);
 }
 function acceptRecord(incoming:typeof form,values:typeof form){
  expectedUpdatedAt.current=customer?.updatedAt;
  hydrated.current=customer;
  baseline.current=incoming;
  setForm(values);
  setDifferences([]);setReview(false);setError('');
 }
 useEffect(()=>{
  if(!customer||waitingForRecord||hydrated.current===customer||(customer.updatedAt&&customer.updatedAt===expectedUpdatedAt.current))return;
  const incoming=readCustomer();
  const result=reconcileCustomer(baseline.current,form,incoming);
  if(result.conflict){setDifferences(result.differences);setReview(true);return;}
  acceptRecord(incoming,result.values);
 },[customer,form,waitingForRecord]);
 function resolveConflict(useIncoming:boolean){
  const incoming=readCustomer();
  acceptRecord(incoming,reconcileCustomer(baseline.current,form,incoming,useIncoming).values);
 }
 async function save(){if(hydrationConflict){setError('Choose which values to keep before saving.');return;}if(waitingForRecord){setError('This customer’s profile is unavailable for saving until its existing details are retrieved.');return;}setBusy(true);setError('');setNotice('');setDuplicate(null);try{const r=await employeeFetch(customer?`/api/customers/${customer.id}`:'/api/customers',{method:customer?'PATCH':'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...form,phones:form.phones.filter(p=>p.id||p.number.trim()||p.contactName?.trim()||p.relationship?.trim()),...form.details,...form.preferences,...form.referral,consolidateCustomerNotes:true,expectedUpdatedAt:expectedUpdatedAt.current})});const d=await r.json();if(r.status===409&&customer&&onLatest){
  const latest=await employeeFetch('/api/customers/'+encodeURIComponent(customer.id),{cache:'no-store'});
  if(!latest.ok)throw Error('The latest saved profile could not be retrieved. Your edits are still here.');
  onLatest((await latest.json()).customer);setNotice('Reviewed the latest saved profile. Check your changes and press Save again.');return;
 }if(r.status===409&&d.customer){setDuplicate(d.customer);return}if(!r.ok)throw Error(d.error||'Could not save customer.');expectedUpdatedAt.current=d.customer.updatedAt;const saved={...form,phones:withPhoneSlots(d.customer.phones||form.phones)};baseline.current=saved;setForm(saved);setNotice([d.customer.firstName,d.customer.lastName].filter(Boolean).join(' ')+' — profile saved.');onSaved(d.customer)}catch(e){setError(e instanceof Error?e.message:'Could not save customer.')}finally{setBusy(false)}}
 return <form id={formId} hidden={hidden} className="gp-settings-card gp-editor-form gp-paper-editor gp-compact-editor" onSubmit={e=>{e.preventDefault();if(!busy)void save()}}><h3>{customer?'Edit customer':'New customer'}</h3>{waitingForRecord&&<p role="status">Loading saved contact details…</p>}
 {editors?.length?<p role="status">Also editing this customer: {editors.join(', ')}</p>:null}
 {hydrationConflict&&<div role="alert" className="gp-conflict-field">Review conflicting changes · {differences.map(d=>conflictLabel(d.path)).join(', ')} <button type="button" onClick={()=>setReview(true)}>Compare changes</button></div>}
 {review&&!hidden&&<dialog ref={dialog} className="gp-warning-dialog" aria-label={question} onCancel={()=>setReview(false)}>
 <h2><span className="gp-warning-mark" aria-hidden="true">!</span> {question}</h2>
 {differences.map(d=><section key={d.path.join('.')}>{!singleNumber&&<strong>{conflictLabel(d.path)}</strong>}<div>You entered · <strong>{comparisonValue(d.entered,d.path)}</strong></div><div>{singleNumber?'Existing number':'Existing entry'} · <strong>{comparisonValue(d.fresh,d.path)}</strong></div></section>)}
 <p>{singleNumber?'Choose a number below, then tap Save on the profile.':'Choose your edits or the existing entries for all the details listed above. Then tap Save on the profile.'}</p>
 <small>{editors===null?'We couldn’t check who else has this profile open.':editors.length?'Also editing this profile: '+editors.join(', '):'No other staff are showing as active editors.'}</small>
 <footer><button type="button" onClick={()=>resolveConflict(false)}>{singleNumber?'Use my number':'Use my edits'}</button><button type="button" onClick={()=>resolveConflict(true)}>{singleNumber?'Keep existing number':'Keep existing entries'}</button><button type="button" onClick={()=>setReview(false)}>Decide later</button></footer>
 </dialog>}{error&&<p role="alert">{helpfulError(error)}</p>}{notice&&<p role="status">{notice}</p>}<fieldset disabled={busy||waitingForRecord} className="gp-editor-fieldset"><div className="gp-staff-week-editor gp-editor-fields"><label className={marked("firstName")}>{'First name'}<input required maxLength={191} value={form.firstName} onChange={e=>setForm({...form,firstName:e.target.value})}/></label><label className={marked("lastName")}>{'Last name'}<input required maxLength={191} value={form.lastName} onChange={e=>setForm({...form,lastName:e.target.value})}/></label><label className={marked("dateOfBirth")}>{'Birthday'}<input type="date" data-help="Record this customer’s birthday when they choose to share it. Birthday wishes use this date when enabled in your shop’s message settings; leave it blank when unknown." value={form.dateOfBirth} onChange={e=>setForm({...form,dateOfBirth:e.target.value})}/></label><label className={marked("email")}>{'Email'}<input type="email" maxLength={191} value={form.email} onChange={e=>setForm({...form,email:e.target.value})}/></label><div className={marked("phones")}><strong>Phone contacts</strong>{!customer?.id&&<p>Enter at least one phone number. PoodleMeIn uses it to find this customer’s existing profile.</p>}{form.phones.map((p:any,index:number)=><div key={p.id||index} className="gp-phone-row"><input data-help="Keep this contact’s phone number on the customer’s shared profile. Use Primary to choose the main number and SMS or Calls to set how this person can be contacted." className={phoneMark(p,"number")} aria-label={`Phone ${index+1}`} type="tel" value={p.number} onChange={e=>setForm({...form,phones:form.phones.map((v:any,i:number)=>i===index?{...v,number:e.target.value}:v)})}/><input data-help="Name the person who uses this number, such as the customer, a family member or a dog walker." className={phoneMark(p,"contactName")} aria-label={`Contact name ${index+1}`} placeholder="Person’s name" value={p.contactName||''} onChange={e=>setForm({...form,phones:form.phones.map((v:any,i:number)=>i===index?{...v,contactName:e.target.value}:v)})}/><input data-help="Describe how this contact helps with the dog, such as spouse, family member or dog walker. This contact does not become a separate customer account." className={phoneMark(p,"relationship")} aria-label={`Relationship ${index+1}`} placeholder="Relationship / role" value={p.relationship||p.label||''} onChange={e=>setForm({...form,phones:form.phones.map((v:any,i:number)=>i===index?{...v,relationship:e.target.value}:v)})}/><label><input className={phoneMark(p,"isPrimary")} type="radio" name="primary-phone" checked={p.isPrimary} onChange={()=>setForm({...form,phones:form.phones.map((v:any,i:number)=>({...v,isPrimary:i===index}))})}/>Primary</label><label><input className={phoneMark(p,"smsEnabled")} type="checkbox" checked={p.smsEnabled!==false} onChange={e=>setForm({...form,phones:form.phones.map((v:any,i:number)=>i===index?{...v,smsEnabled:e.target.checked}:v)})}/>SMS</label><label><input className={phoneMark(p,"callEnabled")} type="checkbox" checked={p.callEnabled!==false} onChange={e=>setForm({...form,phones:form.phones.map((v:any,i:number)=>i===index?{...v,callEnabled:e.target.checked}:v)})}/>Calls</label>{callingEnabled&&p.callEnabled!==false&&p.number&&<a href={'tel:'+p.number.replace(/[^\d+]/g,'')}>Call</a>}<button type="button" onClick={()=>setForm({...form,phones:withPhoneSlots(form.phones.filter((_:any,i:number)=>i!==index))})}>Remove</button></div>)}<button type="button" className="gp-btn" onClick={()=>setForm({...form,phones:[...form.phones,{number:'',contactName:'',relationship:'',isPrimary:form.phones.length===0,smsEnabled:true,callEnabled:true}]})}>+ Add a phone number</button></div><div className="gp-communication-preferences" style={{flexBasis:"100%",gridColumn:"1 / -1"}}><strong>Appointment communication preferences</strong>{(Object.keys(customerMessageFields) as (keyof typeof customerMessageFields)[]).map(key=><div key={key} className={differences.some(d=>d.path.join('.')==='preferences.'+key)?'gp-conflict-field':undefined} style={{display:'flex',alignItems:'center',gap:8}}><label style={{flexDirection:'row',alignItems:'center'}}><input type="checkbox" checked={form.preferences[key]} onChange={e=>setForm({...form,preferences:{...form.preferences,[key]:e.target.checked}})}/>{customerMessageFields[key].label}</label><HelpPopup label={customerMessageFields[key].label}>{customerMessageFields[key].help}</HelpPopup></div>)}</div><label className={marked("notes")}>{'Notes'}<textarea data-help="Keep ongoing customer instructions here for staff to review across visits. These are customer notes, separate from a particular appointment’s grooming instructions." value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})}/></label><div className="gp-customer-address"><strong>Address</strong><div className="gp-customer-address-fields">{Object.entries(customerAddressFields).map(([key,label])=><label key={key} className={differences.some(d=>d.path.join(".")==="details."+key)?"gp-conflict-field":undefined}>{label}<input maxLength={191} autoComplete={({address1:'address-line1',address2:'address-line2',city:'address-level2',state:'address-level1',postalCode:'postal-code'} as Record<string,string>)[key]} value={form.details[key]} onChange={e=>setForm({...form,details:{...form.details,[key]:e.target.value}})}/></label>)}</div></div><div className={marked("tagIds")}><CustomerTagFields value={form.tagIds} onChange={tagIds=>setForm({...form,tagIds})}/></div><div className={marked("referral")}><CustomerReferralFields customerId={customer?.id} value={form.referral} onChange={referral=>setForm({...form,referral})}/></div><FormDisclosure section="customer:additional-notes" summary="Additional notes">{Object.entries(customerDetailFields).filter(([key])=>key!=='popupNotes'&&!Object.hasOwn(customerAddressFields,key)).map(([key,label])=><Fragment key={key}><label className={differences.some(d=>d.path.join(".")==="details."+key)?"gp-conflict-field":undefined}>{label}{key.endsWith('Notes')?<textarea value={form.details[key]} onChange={e=>setForm({...form,details:{...form.details,[key]:e.target.value}})}/>:<input maxLength={191} value={form.details[key]} onChange={e=>setForm({...form,details:{...form.details,[key]:e.target.value}})}/>}</label>{key==='historyNotes'&&<HelpPopup label={label}>{fieldHint(label,{pet:false})?.help}</HelpPopup>}</Fragment>)}</FormDisclosure></div>{!formId&&<div className="gp-editor-actions"><button className="gp-btn primary">Save customer</button><button type="button" className="gp-btn" onClick={onCancel}>Cancel</button></div>}</fieldset>{duplicate&&!hidden&&<dialog className="gp-warning-dialog" aria-label="Phone number already on file" ref={element=>{if(element&&!element.open)element.showModal()}} onCancel={()=>setDuplicate(null)}>
 <h2><span className="gp-warning-mark" aria-hidden="true">!</span> Phone number already on file</h2>
 <p>This phone number belongs to {duplicate.firstName} {duplicate.lastName}. Open their profile or check the number you entered.</p>
 <button type="button" className="gp-btn" onClick={()=>setDuplicate(null)}>Check number</button>
 {onOpenExisting&&<button type="button" className="gp-btn primary" onClick={()=>{setDuplicate(null);onOpenExisting(duplicate.id)}}>Open Existing Customer</button>}
 </dialog>}</form>
}

'use client';
import {PetSurface} from './family-pet-color';
import {useEffect,useState,type ReactNode} from 'react';
import {employeeFetch} from '../lib/employee-fetch';
export function PosVipDog({pet,customerId,onSaved,onProfile,children}:{pet:any;customerId:string;onSaved:(pet:any)=>void;onProfile:()=>void;children:ReactNode}){
 const saved=pet.careFlags?.vipDoNotOffer?'DO_NOT_OFFER':pet.vipEligible?'ELIGIBLE':'ASSESS';
 const [status,setStatus]=useState(saved),[reason,setReason]=useState(pet.vipEligibilityNotes||''),[selected,setSelected]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 useEffect(()=>{setStatus(saved);setReason(pet.vipEligibilityNotes||'');if(saved==='DO_NOT_OFFER')setSelected(false)},[saved,pet.vipEligibilityNotes]);
 const changed=status!==saved||reason!==(pet.vipEligibilityNotes||'');
 async function save(){
  setBusy(true);setError('');
  try{
   const response=await employeeFetch('/api/pets',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:pet.id,customerId,vipAssessmentOnly:true,vipAssessment:status,vipEligibilityNotes:reason})});
   const data=await response.json();if(!response.ok)throw Error(data.error||'Could not save VIP eligibility.');
   onSaved(data.pet);
  }catch(e){setError((e as Error).message)}finally{setBusy(false)}
 }
 return <PetSurface id={pet.id} area="vip"><fieldset><legend>{pet.name}</legend><label><input type="checkbox" checked={selected} disabled={busy||changed||saved==='DO_NOT_OFFER'} onChange={e=>setSelected(e.target.checked)}/> Enroll {pet.name}</label>
 <label>VIP eligibility for {pet.name} <select disabled={busy} value={status} onChange={e=>setStatus(e.target.value)}><option value="ASSESS">Needs assessment</option><option value="ELIGIBLE">Eligible</option><option value="DO_NOT_OFFER">Not Eligible</option></select></label>
 {(status==='DO_NOT_OFFER'||reason)&&<label>{status==='DO_NOT_OFFER'?'Reason for Not Eligible':'VIP eligibility notes'} <input disabled={busy} value={reason} onChange={e=>setReason(e.target.value)}/></label>}
 {changed&&<button className="gp-btn" disabled={busy||status==='DO_NOT_OFFER'&&!reason.trim()} onClick={save}>Save eligibility</button>}
 <button className="gp-btn" onClick={onProfile}>Open pet profile</button>{error&&<p role="alert">{error}</p>}
 {selected&&!changed&&saved!=='DO_NOT_OFFER'&&children}</fieldset></PetSurface>;
}

"use client";
import {PetTint} from './family-pet-color';
import {helpfulError} from '../lib/human-communication';
import {usePetVisibility} from './use-pet-visibility';
import {useModuleRefresh} from "./module-view";
import {employeeFetch} from "../lib/employee-fetch";
import {useEffect,useState} from 'react';
import {CustomerProfile} from './customer-profile';
import {PetRecord} from './pet-editor';
import {PetPhotoEditor} from './pet-photo-editor';
import {ProfileDisplayPreferences,ProfileDisplayTable,profileScalar} from './profile-display-table';
import {petColumns,petDefaultColumns,type ProfileColumn} from '../lib/profile-display-fields';
type OwnedPet=PetRecord&Record<string,unknown>&{customer:{id:string;firstName:string;lastName:string}};
function petCell(pet:OwnedPet,column:ProfileColumn){
 if(column.key==='name')return <strong><PetTint area="profiles" id={pet.id}>{pet.name}</PetTint>{pet.active===false?' · Inactive':''}</strong>;
 if(column.key==='customer')return [pet.customer?.firstName,pet.customer?.lastName].filter(Boolean).join(' ')||'—';
 if(column.key==='vaccinations')return Array.isArray(pet.vaccinations)?pet.vaccinations.map(v=>[v.vaccineName,v.expiresAt&&new Date(v.expiresAt).toLocaleDateString()].filter(Boolean).join(' · ')).join(', ')||'—':'—';
 return profileScalar(pet[column.key],column);
}

export function PetsWorkspace(){
 const [photoPet,setPhotoPet]=useState<OwnedPet|null>(null);
 const [displayFields,setDisplayFields]=useState(petDefaultColumns),[displayOptions,setDisplayOptions]=useState(petColumns),[limit,setLimit]=useState('50');
 const {showInactive,setShowInactive}=usePetVisibility();
 const {visible,revision:moduleRevision}=useModuleRefresh(['/api/pets','/api/customers']);
 const[q,setQ]=useState(''),[pets,setPets]=useState<OwnedPet[]>([]),[selected,setSelected]=useState<OwnedPet|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(true),[revision,setRevision]=useState(0);
 useEffect(()=>{if(!visible)return;const controller=new AbortController();setLoading(true);const timer=setTimeout(async()=>{try{const r=await employeeFetch(`/api/pets?q=${encodeURIComponent(q)}&showInactive=${showInactive}&limit=${limit}`,{signal:controller.signal,cache:'no-store'});const d=await r.json();if(!r.ok)throw Error(d.error||'Could not load pets.');if(controller.signal.aborted)return;setPets(d.pets);setError('')}catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:'Could not load pets.')}finally{if(!controller.signal.aborted)setLoading(false)}},200);return()=>{clearTimeout(timer);controller.abort()}},[q,revision,visible,moduleRevision,showInactive,limit]);
 return <section className="gp-calendar gp-customers-workspace"><div className="gp-calendar-head" style={{padding:24}}><div><h1 className="gp-title">Pets</h1><p className="gp-subtitle">Find a pet by name, breed, or owner.</p></div><ProfileDisplayPreferences endpoint="/api/pet-display" title="Pet display fields" fields={displayFields} options={displayOptions} onChange={(fields,options)=>{setDisplayFields(fields);setDisplayOptions(options)}}/><label>Pets to display <select value={limit} onChange={e=>setLimit(e.target.value)}>{['50','100','200','all'].map(size=><option key={size} value={size}>{size==='all'?'All':size}</option>)}</select></label><label><input type="checkbox" checked={showInactive} onChange={e=>setShowInactive(e.target.checked)}/>Show Inactive</label></div><div style={{padding:"0 24px 24px"}}><input className="gp-search-input" aria-label="Search pets" placeholder="Search pet, breed, or owner" value={q} onChange={e=>setQ(e.target.value)}/>{error&&<p role="alert">{helpfulError(error)}</p>}{loading&&<p role="status">Searching pets…</p>}<ProfileDisplayTable label="Pets" busy={loading} rows={loading?[]:pets} fields={displayFields} options={displayOptions} name={pet=>pet.name} render={petCell} onOpen={setSelected} onContextMenu={setPhotoPet}/>{!loading&&!pets.length&&!error&&<p> {q.trim()?'No matching pets. Try another name, breed or owner.':'No pets found. Add a pet from its customer’s account.'}</p>}</div>{photoPet&&<PetPhotoEditor key={photoPet.id} pet={photoPet} onClose={()=>setPhotoPet(null)} onSaved={pet=>setPets(rows=>rows.map(row=>row.id===pet.id?{...row,...pet}:row))}/ >}{selected&&<CustomerProfile customerId={selected.customerId} initialPetId={selected.id} onClose={()=>{setSelected(null);setRevision(v=>v+1)}}/>}</section>
}

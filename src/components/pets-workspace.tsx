"use client";
import {helpfulError} from '../lib/human-communication';
import {usePetVisibility} from './use-pet-visibility';
import {useProfileList} from './use-profile-list';
import {useState} from 'react';
import {CustomerProfile} from './customer-profile';
import {PetRecord} from './pet-editor';
import {PetPhotoEditor} from './pet-photo-editor';
import {RecordOptions,ProfileDisplayPreferences,ProfileDisplayTable,profileScalar} from './profile-display-table';
import {petColumns,petDefaultColumns,type ProfileColumn} from '../lib/profile-display-fields';
type OwnedPet=PetRecord&Record<string,unknown>&{customer:{id:string;firstName:string;lastName:string}};
function petCell(pet:OwnedPet,column:ProfileColumn){
 if(column.key==='name')return <strong>{pet.name}{pet.active===false?' · Inactive':''}</strong>;
 if(column.key==='customer')return [pet.customer?.firstName,pet.customer?.lastName].filter(Boolean).join(' ')||'—';
 if(column.key==='vaccinations')return Array.isArray(pet.vaccinations)?pet.vaccinations.map(v=>[v.vaccineName,v.expiresAt&&new Date(v.expiresAt).toLocaleDateString()].filter(Boolean).join(' · ')).join(', ')||'—':'—';
 return profileScalar(pet[column.key],column);
}

export function PetsWorkspace(){
 const [photoPet,setPhotoPet]=useState<OwnedPet|null>(null);
 const [displayFields,setDisplayFields]=useState(petDefaultColumns),[displayOptions,setDisplayOptions]=useState(petColumns),[limit,setLimit]=useState('50');
 const {showInactive,setShowInactive}=usePetVisibility();
 const [q,setQ]=useState(''),[selected,setSelected]=useState<OwnedPet|null>(null);
 const {rows: pets, loading, error, updateRow} = useProfileList<OwnedPet>(
   `/api/pets?q=${encodeURIComponent(q)}&showInactive=${showInactive}&limit=${limit}`, 'pets', q ? 200 : 0
 );
 return <section className="gp-calendar gp-record-list gp-customers-workspace"><header className="gp-record-head"><h1 className="gp-title">Pets</h1><input className="gp-search-input" aria-label="Search pets" placeholder="Search pet, breed, or owner" value={q} onChange={e=>setQ(e.target.value)}/><RecordOptions><ProfileDisplayPreferences endpoint="/api/pet-display" title="Pet display fields" fields={displayFields} options={displayOptions} onChange={(fields,options)=>{setDisplayFields(fields);setDisplayOptions(options)}}/><label>Pets to display <select value={limit} onChange={e=>setLimit(e.target.value)}>{['50','100','200','all'].map(size=><option key={size} value={size}>{size==='all'?'All':size}</option>)}</select></label><label><input type="checkbox" checked={showInactive} onChange={e=>setShowInactive(e.target.checked)}/>Show Inactive</label></RecordOptions></header><div className="gp-record-body">{error&&<p role="alert">{helpfulError(error)}</p>}{loading&&<p role="status">Searching pets…</p>}<ProfileDisplayTable label="Pets" busy={loading} rows={pets} fields={displayFields} options={displayOptions} name={pet=>pet.name} render={petCell} onOpen={setSelected} onContextMenu={setPhotoPet}/>{!loading&&!pets.length&&!error&&<p> {q.trim()?'No matching pets. Try another name, breed or owner.':'No pets found. Add a pet from its customer’s account.'}</p>}</div>{photoPet&&<PetPhotoEditor key={photoPet.id} pet={photoPet} onClose={()=>setPhotoPet(null)} onSaved={updateRow}/ >}{selected&&<CustomerProfile customerId={selected.customerId} initialPetId={selected.id} onClose={()=>setSelected(null)}/>}</section>
}

"use client";
import {helpfulError} from '../lib/human-communication';
import {useEffect,useState} from 'react';
import {employeeFetch} from '../lib/employee-fetch';
const roles={PREP:'Preparer',BATH:'Bather',DRY:'Dryer',GROOM:'Groomer',ADD_ON:'Add-on Services',OTHER:'Other'};
export function TipDistributionSettings({locationId}:{locationId:string}){
 const [profile,setProfile]=useState('GROOMING'),[profiles,setProfiles]=useState<Record<string,Record<string,number>>>({});
 const percentages=profiles[profile]||{};
 const total=Object.values(percentages).reduce((sum,n)=>sum+n,0);
 const valid=Math.abs(total-100)<=0.00001&&Object.values(percentages).every(n=>n>=0&&n<=100);
 const [dirty,setDirty]=useState<Record<string,boolean>>({});
 const [canConfigure,setCanConfigure]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 useEffect(()=>{setCanConfigure(false);setProfiles({});setDirty({});setMessage('');if(!locationId)return;let live=true;employeeFetch('/api/tickets/tips?'+new URLSearchParams({locationId})).then(async r=>{const d=await r.json();if(!r.ok)throw Error(d.error);if(live){setProfiles({GROOMING:d.rolePercentages||{},FULL_WASH:d.fullWashPercentages||{}});setCanConfigure(d.canConfigure)}}).catch(e=>{if(live)setMessage(e.message)});return()=>{live=false}},[locationId]);
 async function save(){setBusy(true);try{const r=await employeeFetch('/api/tickets/tips?'+new URLSearchParams({locationId}),{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({percentages,profile})}),d=await r.json();if(!r.ok)throw Error(d.error);setDirty(v=>({...v,[profile]:false}));setMessage((profile==='FULL_WASH'?'Full Wash':'Grooming')+' tip percentages saved.')}catch(e){setMessage((e as Error).message)}finally{setBusy(false)}}
 return <section className="gp-settings-card"><h2>Tip Distribution</h2><label>Service Type<select value={profile} disabled={busy} onChange={e=>{setProfile(e.target.value);setMessage('')}}><option value="GROOMING">Grooming</option><option value="FULL_WASH">Full Wash</option></select></label><p>The ticket tip is divided equally among the dogs first. Each dog’s share uses its Grooming or Full Wash percentages. Set each service type separately to total 100%. Only authorized owners and managers can change these settings. Manual tip amounts remain available in Split Tip.</p>{[...new Set([...Object.keys(roles),...Object.keys(percentages)])].map(role=><label key={role} style={{display:'flex',gap:8,marginBottom:8}}>{roles[role as keyof typeof roles]||role}<input aria-label={role+' Tip Percentage'} type="number" min="0" max="100" value={percentages[role]??0} disabled={!canConfigure||busy} onChange={e=>{
 const value=Number(e.target.value);
 setProfiles(v=>({...v,[profile]:{...v[profile],[role]:value}}));
 setDirty(v=>({...v,[profile]:true}));setMessage('');
 }}/>%</label>)}<p>Total: {total}%</p>
 {profiles[profile]&&!valid&&<p role="alert" style={{color:'#b00020'}}>Please set the percentages for {profile==='FULL_WASH'?'Full Wash':'Grooming'} to total 100% before saving.</p>}
 {Object.values(dirty).some(Boolean)&&<p role="status">Unsaved changes in {['GROOMING','FULL_WASH'].filter(k=>dirty[k]).map(k=>k==='GROOMING'?'Grooming':'Full Wash').join(' and ')}. Save each service type separately.</p>}{canConfigure&&<button className="gp-btn primary" disabled={busy||!valid} onClick={()=>void save()}>Save Role Percentages</button>}{message&&<p role="status">{helpfulError(message)}</p>}</section>
}

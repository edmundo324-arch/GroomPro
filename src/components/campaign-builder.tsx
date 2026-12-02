'use client';
import {useEffect,useState} from 'react';
import {employeeFetch} from '../lib/employee-fetch';
import {triggers,fieldsFor,emptyLibrary,type Campaign,type Channel,type Trigger,type Check} from '../lib/visual-campaign';
import {CampaignWording} from './campaign-wording';
import './campaign-builder.css';

export function CampaignBuilder({multiLocation}:{multiLocation:boolean}){
 const [library,setLibrary]=useState(emptyLibrary),[templates,setTemplates]=useState<Record<Trigger,string>|null>(null),[channels,setChannels]=useState<Channel[]>(['SMS']);
 const [wording,setWording]=useState<{id:string;name:string;text:string;channel:Channel}[]>([]);
 const [draft,select]=useState<Campaign|null>(null),[dirty,setDirty]=useState(false),[notice,message]=useState(''),[busy,setBusy]=useState(false);
 const [activating,activate]=useState(false),[mode,chooseMode]=useState<'replace'|'both'>('replace');
 useEffect(()=>{let live=true;employeeFetch('/api/visual-campaigns',{cache:'no-store'}).then(async r=>{const d=await r.json();if(!r.ok)throw Error(d.error);if(live){setLibrary(d.library);setTemplates(d.templates);setWording(d.wording);setChannels(d.channels);}}).catch(e=>{if(live)message(e.message)});return()=>{live=false}},[]);
 const leave=()=>!dirty||window.confirm('Leave without saving this campaign?');
 function open(c:Campaign,changed=false){if(!leave())return;select(structuredClone(c));setDirty(changed);activate(false);message('');}
 function update(p:Partial<Campaign>){if(draft){select({...draft,...p});setDirty(true);}}
 function start(trigger:Trigger){if(templates)open({id:crypto.randomUUID(),name:triggers[trigger],trigger,body:templates[trigger],activated:null,checks:[],mode:'replace',channels},true);}
 function check(index:number,p:Partial<Check>){if(draft)update({checks:draft.checks.map((k,i)=>i===index?{...k,...p}:k)});}
 async function submit(action:string){if(!draft||busy)return;setBusy(true);try{
 const r=await employeeFetch('/api/visual-campaigns',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,id:draft.id,campaign:draft,revision:library.revision,mode})}),d=await r.json();
 if(!r.ok)throw Error(d.error||'Reopen the builder and try again.');
 setLibrary(d.library);select(d.library.campaigns.find((c:Campaign)=>c.id===draft.id)||null);setDirty(false);activate(false);message(({save:'Draft saved.',activate:'Campaign activated.',deactivate:'Campaign deactivated.',delete:'Campaign deleted.'} as Record<string,string>)[action]);
 }catch(e){message((e as Error).message)}finally{setBusy(false)}}
 const saved=library.campaigns.some(c=>c.id===draft?.id);
 return <section className="gp-campaign-builder"><h2>Campaign Builder</h2><p role="status">{notice||(!templates?'Loading campaigns…':'')}</p>
 <fieldset disabled={busy}><legend>Start with</legend><div className="gp-campaign-choices">
 <label><strong>Your Campaigns</strong><select value={saved?draft?.id:''} onChange={e=>{const c=library.campaigns.find(x=>x.id===e.target.value);if(c)open(c)}}><option value="">Choose a campaign</option>{library.campaigns.map(c=><option key={c.id} value={c.id}>{c.name} · {c.activated?'Active':'Draft'}</option>)}</select></label>
 <span className="gp-campaign-or">OR</span>
 <label><strong>Templates</strong><select value="" disabled={!templates} onChange={e=>{const w=wording.find(x=>x.id===e.target.value);if(w)open({id:crypto.randomUUID(),name:w.name,trigger:"REMINDER",body:w.text,channels:[w.channel],activated:null,checks:[],mode:"replace"},true);else start(e.target.value as Trigger)}}><option value="">Start from an existing message…</option>{Object.entries(triggers).map(([k,v])=><option value={k} key={k}>{v}</option>)}{wording.map(w=><option value={w.id} key={w.id}>{w.name}</option>)}</select></label></div></fieldset>
 {draft&&<><fieldset disabled={busy}><legend>Campaign actions</legend><div className="campaign-action-grid">
 <button type="button" disabled={!!draft.activated||!dirty} onClick={()=>submit('save')}>Save draft</button>
 <button type="button" disabled={!saved} onClick={()=>open({...draft,id:crypto.randomUUID(),name:draft.name+' (copy)',activated:null},true)}>Duplicate</button>
 <button type="button" disabled={!saved||dirty} onClick={()=>{if(draft.activated)void submit('deactivate');else{chooseMode('replace');activate(true)}}}>{draft.activated?'Deactivate':'Activate…'}</button>
 <button type="button" disabled={!saved||!!draft.activated} onClick={()=>{if(window.confirm('Delete '+draft.name+'?'))submit('delete')}}>Delete</button></div>
 {activating&&<div><p>When this campaign matches, what should happen to the original message?</p>{(['replace','both'] as const).map(m=><label key={m}><input type="radio" name="overlap" checked={mode===m} onChange={()=>chooseMode(m)}/>{m==='replace'?'Replace the original':'Send both'}</label>)} <button type="button" disabled={dirty} onClick={()=>submit('activate')}>Activate campaign</button><button type="button" onClick={()=>activate(false)}>Cancel</button></div>}</fieldset>
 <fieldset disabled={busy||!!draft.activated}><legend>Campaign details</legend><label>Campaign name <input value={draft.name} onChange={e=>update({name:e.target.value})}/></label>
 <section className="campaign-block"><strong>When</strong><label>Starting event <select value={draft.trigger} onChange={e=>update({trigger:e.target.value as Trigger})}>{Object.entries(triggers).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label><small>Turn on this message in Communications to use its schedule. Each check below must match the same customer.</small></section>
 {draft.checks.map((k,i)=><section className="campaign-block condition" key={i}><strong>Check</strong><div className="campaign-check-fields"><label>Customer activity <select value={k.event} onChange={e=>check(i,{event:e.target.value as Check['event'],direction:'past'})}><option value="visit">Completed visit</option><option value="appointment">Appointment date</option><option value="vaccine">Vaccination expiration</option><option value="campaign">Another campaign</option></select></label>
 <label>Campaign to check<select disabled={k.event!=='campaign'} value={k.event==='campaign'?k.campaignId:''} onChange={e=>check(i,{campaignId:e.target.value,direction:"past"})}><option value="">{k.event==='campaign'?'Choose a campaign':'Not applicable'}</option>{library.campaigns.filter(c=>c.id!==draft.id).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
 <label>Match activity<select value={String(k.exists)} onChange={e=>check(i,{exists:e.target.value==='true'})}><option value="true">Occurs</option><option value="false">Does not occur</option></select></label>
 <label>Time window<select value={k.direction} onChange={e=>check(i,{direction:e.target.value as Check['direction']})}><option value="past">in the past</option>{(['appointment','vaccine'].includes(k.event)||k.event==='campaign'&&library.campaigns.some(c=>c.id===k.campaignId&&['REMINDER','CONFIRMATION'].includes(c.trigger)&&!c.checks.length))&&<option value="future">in the next</option>}</select></label>
 <label>Length<input aria-label="Length of time window" type="number" min="1" max="365" value={k.amount} onChange={e=>check(i,{amount:Number(e.target.value)})}/></label><label>Time unit<select value={k.unit} onChange={e=>check(i,{unit:e.target.value as Check['unit']})}>{['days','weeks','months'].map(u=><option key={u}>{u}</option>)}</select></label>
 </div>
 <button type="button" onClick={()=>update({checks:draft.checks.filter((_,j)=>i!==j)})}>Remove check</button>
 <small style={{visibility:k.event==='campaign'?'visible':'hidden'}}>Past checks use the customer’s message history. Future checks use scheduled reminders and confirmations with no additional checks.</small></section>)}
 <button type="button" onClick={()=>update({checks:[...draft.checks,{event:'appointment',direction:'future',campaignId:'',exists:true,unit:'weeks',amount:1}]})}>Add a check</button>
 <section className="campaign-block send"><strong>Then send</strong>{(['SMS','EMAIL'] as Channel[]).map(c=><label key={c}><input type="checkbox" checked={draft.channels.includes(c)} onChange={e=>update({channels:e.target.checked?[...draft.channels,c]:draft.channels.filter(x=>x!==c)})}/>{c==='SMS'?'Text':'Email'}</label>)}
 <label><input type="checkbox" checked={draft.trigger==='REBOOKING'||!!draft.marketing} disabled={draft.trigger==='REBOOKING'} onChange={e=>update({marketing:e.target.checked})}/>Marketing message · apply the business’s sending limit</label>
 <CampaignWording label="Message"  value={draft.body} onChange={body=>update({body})} fields={fieldsFor(draft.trigger)} multiLocation={multiLocation}/></section></fieldset>
 </>}
 </section>;
}

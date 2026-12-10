'use client';
import {useEffect,useRef,useState} from 'react';
import {employeeFetch} from '../lib/employee-fetch';
import {appointmentTimingAvailable,defaultMarketingSchedule,type AppointmentTiming,type MarketingSchedule,triggers,fieldsFor,emptyLibrary,type Campaign,type Channel,type Trigger,type Check} from '../lib/visual-campaign';
import {CampaignWording} from './campaign-wording';
import {MarketingLimitSettings} from './marketing-limit-settings';
import './campaign-builder.css';

export function CampaignBuilder({multiLocation}:{multiLocation:boolean}){
 const [library,setLibrary]=useState(emptyLibrary),[templates,setTemplates]=useState<Record<Trigger,string>|null>(null),[channels,setChannels]=useState<Channel[]>(['SMS']);
 const [wording,setWording]=useState<{id:string;name:string;text:string;channel:Channel}[]>([]);
 const [draft,select]=useState<Campaign|null>(null),[dirty,setDirty]=useState(false),[notice,message]=useState(''),[busy,setBusy]=useState(false);
 const [activating,activate]=useState(false),[mode,chooseMode]=useState<'replace'|'both'>('replace');
 useEffect(()=>{let live=true;employeeFetch('/api/visual-campaigns',{cache:'no-store'}).then(async r=>{const d=await r.json();if(!r.ok)throw Error(d.error);if(live){setLibrary(d.library);setTemplates(d.templates);setWording(d.wording);setChannels(d.channels);}}).catch(e=>{if(live)message(e.message)});return()=>{live=false}},[]);
 const [limit,setLimit]=useState<{maximum:number;period:'DAY'|'WEEK'}|null>(null);
 const [limitError,setLimitError]=useState(false);
 const limitDialog=useRef<HTMLDialogElement>(null);
 const [showLimit,setShowLimit]=useState(false);
 useEffect(()=>{
  const controller=new AbortController();
  employeeFetch('/api/marketing-limit',{cache:'no-store',signal:controller.signal})
   .then(async response=>{if(!response.ok)throw Error();const value=await response.json();if(!controller.signal.aborted)setLimit(value)})
   .catch(()=>{if(!controller.signal.aborted)setLimitError(true)});
  return ()=>controller.abort();
 },[]);
 useEffect(()=>{if(showLimit)limitDialog.current?.showModal()},[showLimit]);
 const [pendingCampaign,setPendingCampaign]=useState<{campaign:Campaign;changed:boolean}|null>(null);
 const switchDialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{if(pendingCampaign)switchDialog.current?.showModal()},[pendingCampaign]);
 function open(c:Campaign,changed=false){
  if(busy)return;
  if(dirty){setPendingCampaign({campaign:c,changed});return}
  switchTo(c,changed);
 }
 function switchTo(c:Campaign,changed:boolean){select(structuredClone(c));setDirty(changed);activate(false);message('');}
 function update(p:Partial<Campaign>){if(draft){select({...draft,...p});setDirty(true);}}
 function changeEvent(trigger:Trigger){
  if(!draft||!templates)return;
  update({trigger,name:draft.name===triggers[draft.trigger]?triggers[trigger]:draft.name,
   body:draft.body===templates[draft.trigger]?templates[trigger]:draft.body,
   timing:trigger==='LATE'?{amount:15,unit:'minutes'}:undefined});
 }
 function start(trigger:Trigger){if(templates)open({id:crypto.randomUUID(),name:triggers[trigger],trigger,timing:trigger==='LATE'?{amount:15,unit:'minutes'}:undefined,body:templates[trigger],activated:null,checks:[],mode:'replace',channels},true);}
 function check(index:number,p:Partial<Check>){if(draft)update({checks:draft.checks.map((k,i)=>i===index?{...k,...p}:k)});}
 async function submit(action:string){if(!draft||busy)return;setBusy(true);try{
 const r=await employeeFetch('/api/visual-campaigns',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,id:draft.id,campaign:draft,revision:library.revision,mode})}),d=await r.json();
 if(!r.ok)throw Error(d.error||'Reopen the builder and try again.');
 setLibrary(d.library);select(d.library.campaigns.find((c:Campaign)=>c.id===draft.id)||null);setDirty(false);activate(false);message(({save:'Draft saved.',activate:'Campaign activated.',deactivate:'Campaign deactivated.',delete:'Campaign deleted.'} as Record<string,string>)[action]);
 }catch(e){message((e as Error).message)}finally{setBusy(false)}}
 const schedule=draft?.schedule||defaultMarketingSchedule;
 const marketing=Boolean(draft?.marketing||draft?.trigger==='REBOOKING');
 function setSchedule(p:Partial<MarketingSchedule>){update({schedule:{...schedule,...p}});}
 const saved=library.campaigns.some(c=>c.id===draft?.id);
 return <section className="gp-campaign-builder"><h2>Campaign Builder</h2>
 {pendingCampaign&&<dialog ref={switchDialog} aria-labelledby="campaign-switch-title" onClose={()=>setPendingCampaign(null)}>
  <strong id="campaign-switch-title">Keep your changes?</strong>
  <p>You have unsaved changes to {draft?.name||'this campaign'}. Opening {pendingCampaign.campaign.name} will discard them.</p>
  <button type="button" autoFocus onClick={()=>switchDialog.current?.close()}>Keep editing</button>
  <button type="button" onClick={()=>{switchTo(pendingCampaign.campaign,pendingCampaign.changed);switchDialog.current?.close()}}>Discard changes and open</button>
 </dialog>}<p role="status">{notice||(!templates?'Loading campaigns…':'')}</p>
 <fieldset data-campaign-start="" tabIndex={-1} disabled={busy}><legend>Start with</legend>
 {!draft&&<p>Choose a saved campaign or a message template to see campaign details, timing and actions.</p>}<div className="gp-campaign-choices">
 <label><strong>Your Campaigns</strong><select aria-label="Open campaign" value={saved?draft?.id:''} onChange={e=>{const c=library.campaigns.find(x=>x.id===e.target.value);if(c)open(c)}}><option value="">Choose a campaign</option>{library.campaigns.map(c=><option key={c.id} value={c.id}>{c.name} · {c.activated?'Active':'Draft'}</option>)}</select></label>
 <span className="gp-campaign-or">OR</span>
 <label><strong>Templates</strong><select aria-label="Start from a message" value="" disabled={!templates} onChange={e=>{const w=wording.find(x=>x.id===e.target.value);if(w)open({id:crypto.randomUUID(),name:w.name,trigger:"REMINDER",body:w.text,channels:[w.channel],activated:null,checks:[],mode:"replace"},true);else start(e.target.value as Trigger)}}><option value="">Start from an existing message…</option>{Object.entries(triggers).map(([k,v])=><option value={k} key={k}>{v}</option>)}{wording.map(w=><option value={w.id} key={w.id}>{w.name}</option>)}</select></label></div></fieldset>
 {draft&&<><fieldset disabled={busy}><legend>Campaign actions</legend><div className="campaign-action-grid">
 <button type="button" disabled={!!draft.activated||!dirty} onClick={()=>submit('save')}>Save draft</button>
 <button type="button" disabled={!saved} onClick={()=>open({...draft,id:crypto.randomUUID(),name:draft.name+' (copy)',activated:null},true)}>Duplicate</button>
 <button type="button" disabled={!saved||dirty} onClick={()=>{if(draft.activated)void submit('deactivate');else{chooseMode(draft.timing?'both':'replace');activate(true)}}}>{draft.activated?'Deactivate':'Activate…'}</button>
 <button type="button" disabled={!saved||!!draft.activated} onClick={()=>{if(window.confirm('Delete '+draft.name+'?'))submit('delete')}}>Delete</button></div>
 {activating&&<div>{draft.timing?<p>This campaign sends on its own appointment timer. Other scheduled messages keep their own schedules.</p>:<><p>When this campaign matches, what should happen to the original message?</p>{(['replace','both'] as const).map(m=><label key={m}><input type="radio" name="overlap" checked={mode===m} onChange={()=>chooseMode(m)}/>{m==='replace'?'Replace the original':'Send both'}</label>)}</>} <button type="button" disabled={dirty} onClick={()=>submit('activate')}>Activate campaign</button><button type="button" onClick={()=>activate(false)}>Cancel</button></div>}</fieldset>
 <nav className="campaign-flow" aria-label="Campaign steps">
 {[[triggers[draft.trigger],'campaign-event'],[draft.timing?`${draft.timing.amount} ${draft.timing.unit} ${draft.trigger==='LATE'?'after':'before'} appointment`:'Event timing','campaign-event'],[draft.checks.length?`Match ${draft.checks.length} check(s)`:draft.trigger==='LATE'?'Still awaiting check-in':'No extra checks','campaign-checks'],['Send '+draft.channels.map(c=>c==='SMS'?'text':'email').join(' + '),'campaign-send']].map(([label,id],i)=><button type="button" key={i} onClick={e=>e.currentTarget.closest('section.gp-campaign-builder')?.querySelector('#'+id)?.scrollIntoView({block:'center'})}>{label}</button>)}</nav>
 <fieldset disabled={busy||!!draft.activated}><legend>Campaign details</legend><label>Campaign name <input value={draft.name} onChange={e=>update({name:e.target.value})}/></label>
 <section id="campaign-event" className="campaign-block"><strong>When</strong><label>Starting event <select value={draft.trigger} onChange={e=>changeEvent(e.target.value as Trigger)}>{Object.entries(triggers).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>{appointmentTimingAvailable(draft.trigger)&&<div><label>Timing <select value={draft.timing?'custom':'event'} onChange={e=>update({timing:e.target.value==='custom'?{amount:15,unit:'minutes'}:undefined})}><option value="event">{draft.trigger==='LATE'?'Manual POS request':'Use existing message schedule'}</option><option value="custom">Set an appointment timer</option></select></label>
 {draft.timing&&<><label>Send <input aria-label="Appointment timer amount" type="number" min="1" value={draft.timing.amount} onChange={e=>update({timing:{...draft.timing!,amount:Number(e.target.value)}})}/></label>
 <select aria-label="Appointment timer unit" value={draft.timing.unit} onChange={e=>update({timing:{...draft.timing!,unit:e.target.value as AppointmentTiming['unit']}})}>{['minutes','hours','days'].map(u=><option key={u}>{u}</option>)}</select> {draft.trigger==='LATE'?'after the appointment, if still awaiting check-in':'before the appointment'}</>}</div>}
 <small>{draft.timing?'Automatic appointment messages must be enabled.':draft.trigger==='LATE'?'Staff starts this message from POS.':'Uses the starting event’s schedule in Communications.'} Every added check must match the same customer.</small></section>
 {draft.checks.map((k,i)=><section className="campaign-block condition" key={i}><strong>Check</strong><div className="campaign-check-fields"><label>Customer activity <select value={k.event} onChange={e=>check(i,{event:e.target.value as Check['event'],direction:'past'})}><option value="visit">Completed visit</option><option value="appointment">Appointment date</option><option value="vaccine">Vaccination expiration</option><option value="campaign">Another campaign</option></select></label>
 <label>Campaign to check<select disabled={k.event!=='campaign'} value={k.event==='campaign'?k.campaignId:''} onChange={e=>check(i,{campaignId:e.target.value,direction:"past"})}><option value="">{k.event==='campaign'?'Choose a campaign':'Not applicable'}</option>{library.campaigns.filter(c=>c.id!==draft.id).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
 <label>Match activity<select value={String(k.exists)} onChange={e=>check(i,{exists:e.target.value==='true'})}><option value="true">Occurs</option><option value="false">Does not occur</option></select></label>
 <label>Time window<select value={k.direction} onChange={e=>check(i,{direction:e.target.value as Check['direction']})}><option value="past">in the past</option>{(['appointment','vaccine'].includes(k.event)||k.event==='campaign'&&library.campaigns.some(c=>c.id===k.campaignId&&['REMINDER','CONFIRMATION'].includes(c.trigger)&&!c.checks.length))&&<option value="future">in the next</option>}</select></label>
 <label>Length<input aria-label="Length of time window" type="number" min="1" max="365" value={k.amount} onChange={e=>check(i,{amount:Number(e.target.value)})}/></label><label>Time unit<select value={k.unit} onChange={e=>check(i,{unit:e.target.value as Check['unit']})}>{['minutes','hours','days','weeks','months'].map(u=><option key={u}>{u}</option>)}</select></label>
 </div>
 <button type="button" onClick={()=>update({checks:draft.checks.filter((_,j)=>i!==j)})}>Remove check</button>
 <small style={{visibility:k.event==='campaign'?'visible':'hidden'}}>Past checks use the customer’s message history. Future checks use scheduled reminders and confirmations with no additional checks.</small></section>)}
 <button id="campaign-checks" type="button" onClick={()=>update({checks:[...draft.checks,{event:'appointment',direction:'future',campaignId:'',exists:true,unit:'weeks',amount:1}]})}>Add a check</button>
 </fieldset>
 <section id="campaign-send" className="campaign-block send"><strong>Then send</strong>{(['SMS','EMAIL'] as Channel[]).map(c=><label key={c}><input type="checkbox" disabled={busy||!!draft.activated} checked={draft.channels.includes(c)} onChange={e=>update({channels:e.target.checked?[...draft.channels,c]:draft.channels.filter(x=>x!==c)})}/>{c==='SMS'?'Text':'Email'}</label>)}
 <label><input type="checkbox" checked={draft.trigger==='REBOOKING'||!!draft.marketing} disabled={busy||!!draft.activated||draft.trigger==='REBOOKING'} onChange={e=>update({marketing:e.target.checked})}/>Marketing message</label>
 <div>This shop’s setting is <b>{limit
  ? `${limit.maximum===1?'one marketing message':limit.maximum+' marketing messages'} per customer in any ${limit.period==='WEEK'?'seven-day':'24-hour'} period.`
  :limitError?'unavailable.':'loading…'}</b> Only an employee with the ADMIN access role can change it.
 <button type="button" onClick={()=>setShowLimit(true)} aria-haspopup="dialog" aria-label="Find the shop’s marketing limit">Find</button></div>
 {showLimit&&<dialog ref={limitDialog} aria-label="Shop marketing limit" onClose={()=>setShowLimit(false)}>
 <button type="button" autoFocus aria-label="Close marketing limit" style={{float:'right'}} onClick={()=>limitDialog.current?.close()}>×</button>
 <p>The limit applies across this shop’s marketing campaigns. Sending the same invitation by text and email counts once.</p>
 <MarketingLimitSettings onSaved={setLimit}/></dialog>}
 <fieldset disabled={busy||!!draft.activated||!marketing}><legend>Marketing Schedule</legend><div className="campaign-check-fields">
 <label>Start Date<input type="date" value={marketing?schedule.start:''} onChange={e=>setSchedule({start:e.target.value})}/></label>
 <label>End Date<input type="date" min={schedule.start||undefined} value={marketing?schedule.end:''} onChange={e=>setSchedule({end:e.target.value})}/></label>
 <label>Send Time<select value={marketing?schedule.mode:'event'} onChange={e=>setSchedule({mode:e.target.value as MarketingSchedule['mode']})}><option value="event">When the event is due</option><option value="time">At a specific time</option><option value="lunch">During lunch</option><option value="closing">At shop closing</option></select></label>
 <label>Time<input type="time" disabled={!['time','lunch'].includes(schedule.mode)} value={schedule.time} onChange={e=>setSchedule({time:e.target.value})}/></label>
 <label>Lunch Ends<input type="time" disabled={schedule.mode!=='lunch'} value={schedule.lunchEnd} onChange={e=>setSchedule({lunchEnd:e.target.value})}/></label>
 </div><small>Dates are optional and include the end date. Eligible messages send on the first delivery run at or after the selected shop time. Lunch sends only within its window.</small></fieldset>
 <fieldset className="campaign-wording-controls" disabled={busy||!!draft.activated}><CampaignWording label="Message"  value={draft.body} onChange={body=>update({body})} fields={fieldsFor(draft.trigger)} multiLocation={multiLocation}/></fieldset></section>
 </>}
 </section>;
}

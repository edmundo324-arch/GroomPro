"use client";
import {helpfulError} from '../lib/human-communication';
import './time-clock.css';
import {useEffect,useLayoutEffect,useState,useRef} from 'react';
import {useModuleVisible} from './module-view';
import {dateShortcuts,dateRangeShortcut} from '../lib/date-range-shortcuts';
import {requestMaterial} from '../lib/request-fingerprint';
import {employeeFetch,requestEmployeePin} from '../lib/employee-fetch';
import {shiftNeedsReview,clockDuration,clockTotals,emptyClock,type ClockShift} from '../lib/time-clock';
import {FloatingEditorWindow} from './floating-editor-window';
const localInput=(iso?:string)=>{if(!iso)return '';const d=new Date(iso);return new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,23)};
export function TimeClock(){
 const [data,setData]=useState<any>({employees:[],locations:[],clocks:{},employeeId:'',canManage:false}),[employeeId,setEmployeeId]=useState(''),[locationId,setLocationId]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false),[correction,setCorrection]=useState<ClockShift|null>(null),[reason,setReason]=useState('');
 const [warning,setWarning]=useState('');const [approveExtended,setApproveExtended]=useState(false);
 const [range,setRange]=useState('Today'),[from,setFrom]=useState(''),[through,setThrough]=useState('');
 function closeTeam(){
  const id=data.employeeId;
  setData({...data,employees:data.employees.filter((employee:any)=>employee.id===id),clocks:{[id]:data.clocks[id]},canManage:false});
  setEmployeeId(id);setCorrection(null);
 }
 // Keep the employee's filters and own punches, never an elevated team view.
 const visible=useModuleVisible();
 const approvalVersion=useRef(0);
 useLayoutEffect(()=>{
  if(!visible){
   approvalVersion.current++;
   if(data.canManage){closeTeam();setReason('');setApproveExtended(false)}
  }
 },[visible,data.canManage]);
 async function review(){
  const version=++approvalVersion.current;
  if(busy)return;
  setBusy(true);setMessage('');
  try{
   const url='/api/time-clock?team=1';
   const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(requestMaterial('GET',url,'')));
   const hash=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
   const approval=await requestEmployeePin('APPROVAL',hash);
   if(version!==approvalVersion.current||!approval||!approval.approval)return;
   const response=await fetch(url,{cache:'no-store',headers:{'x-groompro-approval':approval.approval}});
   const result=await response.json();if(!response.ok)throw Error(result.error);
   if(version!==approvalVersion.current)return;
   setData(result);
   setEmployeeId(result.employees.some((e:any)=>e.id===employeeId)?employeeId:result.employeeId);
   setCorrection(null);setReason('');
  }catch(error){setMessage((error as Error).message)}finally{setBusy(false)}
 }
 async function load(){const r=await employeeFetch('/api/time-clock',{cache:'no-store'}),d=await r.json();if(!r.ok)throw Error(d.error);setData({...d,employees:d.employees.filter((e:any)=>e.id===d.employeeId),clocks:{[d.employeeId]:d.clocks[d.employeeId]},canManage:false});setEmployeeId(d.employeeId);setCorrection(null);setLocationId(old=>old||d.employees.find((e:any)=>e.id===d.employeeId)?.locationId||(d.locations.length===1?d.locations[0].id:''));}
 useEffect(()=>{const refresh=()=>{void load().catch(e=>setMessage(e.message))};refresh();window.addEventListener('groompro:time-clock-changed',refresh);return()=>window.removeEventListener('groompro:time-clock-changed',refresh)},[]);
 const own=data.clocks[data.employeeId]||emptyClock(),clock=data.clocks[employeeId]||emptyClock(),active=own.shifts.find((s:ClockShift)=>!s.end);
 async function send(action:string){if(busy)return;setBusy(true);setWarning('');setMessage('');try{
  if(!locationId)throw Error('Choose the shop where you are working.');
  const body=action==='CORRECT'?{action,userId:employeeId,revision:clock.revision,shiftId:correction?.id,start:correction?.start,end:correction?.end,breaks:correction?.breaks,reason,approveExtended:!!correction?.end&&needsReview({...correction,extendedShiftApproved:false,autoClosedAt:correction.end===clock.shifts.find((s:ClockShift)=>s.id===correction.id)?.end?correction.autoClosedAt:undefined})&&approveExtended}:{action,revision:own.revision,at:new Date().toISOString()};
  const r=await employeeFetch('/api/time-clock?locationId='+encodeURIComponent(locationId),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),d=await r.json();if(!r.ok)throw Error(d.error);setWarning(d.clock.warning||'');setData((old:any)=>({...old,clocks:{...old.clocks,[d.userId]:d.clock}}));setCorrection(null);setReason('');setMessage(r.headers.get('X-GroomPro-Device')?'Time saved on this device. It will sync when connected.':'Time recorded.');
 }catch(e){if(e instanceof Error&&e.message.startsWith("You are not scheduled"))setWarning(e.message);else setMessage((e as Error).message)}finally{setBusy(false)}}
 const stamp=(iso?:string,location?:string)=>iso?new Date(iso).toLocaleString(undefined,{timeZone:data.locations.find((l:any)=>l.id===location)?.timezone}):'—';
 const zone=data.locations.find((l:any)=>l.id===locationId)?.timezone;
 const dayKey=(iso:string)=>new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(iso));
 const preset=dateRangeShortcut(range,dayKey(new Date().toISOString()));
 const start=range==='Custom'?from:preset.from,end=range==='Custom'?through:preset.through;
 const needsReview=(s:ClockShift)=>shiftNeedsReview(s,data.locations.find((l:any)=>l.id===s.locationId)?.timezone);
 const flagged=data.canManage?data.employees.filter((e:any)=>data.clocks[e.id]?.shifts.some(needsReview)):[];
 const visibleShifts=clock.shifts.filter((s:ClockShift)=>(!end||dayKey(s.start)<=end)&&(!start||dayKey(s.end||new Date().toISOString())>=start));
 return <section className="gp-settings-card gp-time-clock"><h2>Time clock</h2>{data.locations.length>1&&<label data-help={"Choose the shop where this work time belongs. This keeps each location’s hours together."}>Shop<select value={locationId} onChange={e=>setLocationId(e.target.value)}><option value="">Choose shop</option>{data.locations.map((l:any)=><option key={l.id} value={l.id}>{l.name}</option>)}</select></label>}<p><strong>My status:</strong> {!active?'Clocked out':active.breaks.some((b:any)=>!b.end)?'On break':'Clocked in'}</p><div className="gp-actions"><button className="gp-btn" disabled={busy} onClick={()=>void send('IN')}>Clock in</button><button className="gp-btn" disabled={busy} onClick={()=>void send('BREAK_START')}>Start break</button><button className="gp-btn" disabled={busy} onClick={()=>void send('BREAK_END')}>End break</button><button className="gp-btn" disabled={busy} onClick={()=>void send('OUT')}>Clock out</button><button type="button" className="gp-btn" disabled={busy||!!correction} onClick={()=>{if(data.canManage)void review();else void load().catch(e=>setMessage(e.message))}}>{data.canManage?'Refresh team times with approval':'Refresh times'}</button></div>
 {warning&&<p role="alert" style={{color:'#bd001e',fontWeight:700}}>! {warning}</p>}<h3>Recorded time</h3>
 {flagged.length>0&&<div role="alert" style={{color:'#b00020'}}><strong>! Clock-outs to review</strong> {flagged.map((e:any)=><button type="button" className="gp-btn" key={e.id} onClick={()=>{setEmployeeId(e.id);setRange('Custom');setFrom('');setThrough('')}}>{e.displayName||[e.firstName,e.lastName].join(' ')}</button>)}</div>}
 {visibleShifts.some(needsReview)&&<p role="alert" style={{color:'#b00020'}}><strong>! Please check the clock-out time.</strong> A shift ran past both the scheduled end and ten hours, or needs a clock-out review. The punches are saved. These hours are listed separately in reports until a manager corrects or approves them.</p>}{data.mayReview&&!data.canManage&&<button className="gp-btn" disabled={busy} onClick={()=>void review()}>View team time records</button>}{data.canManage&&<button className="gp-btn" onClick={closeTeam}>Close team time records</button>}
 <div className="gp-staff-week-toolbar">{[...dateShortcuts,'Custom'].map(name=><button type="button" className={'gp-btn'+(range===name?' primary':'')} aria-pressed={range===name} key={name} onClick={()=>{if(name==='Custom'&&!from){setFrom(start);setThrough(end)}setRange(name)}}>{name}</button>)}{range==='Custom'&&<><div className="gp-date-pair"><label>From<input type="date" value={from} max={through} onChange={e=>setFrom(e.target.value)}/></label><label>To<input type="date" value={through} min={from} onChange={e=>setThrough(e.target.value)}/></label></div></>}</div><label>Employee<select value={employeeId} onChange={e=>setEmployeeId(e.target.value)}>{data.employees.map((e:any)=><option key={e.id} value={e.id}>{e.displayName||e.firstName+' '+e.lastName}</option>)}</select></label><div style={{overflowX:'auto'}}><table className="gp-table"><thead><tr><th>Clock in</th><th>Clock out</th><th>On-site time</th><th>Break time</th><th>Time excluding breaks</th><th>Review</th></tr></thead><tbody>{[...visibleShifts].reverse().map((s:ClockShift)=>{const total=clockTotals(s);return <tr key={s.id}><td>{stamp(s.start,s.locationId)}</td><td>{stamp(s.end,s.locationId)}</td><td>{(total.elapsedMinutes/60).toFixed(2)} hr</td><td>{s.breaks.length?<details><summary>{clockDuration(total.breakMinutes)}</summary>{s.breaks.map((b:ClockShift['breaks'][number],i:number)=><div key={i}>{stamp(b.start,s.locationId)} – {b.end?stamp(b.end,s.locationId):'On break'}</div>)}</details>:'0 min'}</td><td>{(total.minutesExcludingBreaks/60).toFixed(2)} hr<small style={{display:'block'}}>{clockDuration(total.minutesExcludingBreaks)}</small></td><td>{needsReview(s)?<strong style={{color:'#b00020'}}>! {s.autoClosedAt?'Automatic clock-out · ':''}Needs review </strong>:s.extendedShiftApproved?'Approved exception ':null}{s.reportTest&&'Scheduled test hours '}{s.reportTest&&s.testScheduledEnd&&s.end&&!s.testCorrected&&<span>· Test overtime {((Date.parse(s.end)-Date.parse(s.testScheduledEnd))/3600000).toFixed(2)} hr </span>}{s.recordedOffline&&'Recorded offline '}{data.canManage&&<button className="gp-btn" onClick={()=>{setApproveExtended(false);setReason('');setCorrection(JSON.parse(JSON.stringify(s)));setReason('');}}>Correct time</button>}</td></tr>})}</tbody></table></div>
 {correction&&<FloatingEditorWindow windowKey="time-clock-correction" title="Correct recorded time" onClose={()=>setCorrection(null)} closeDisabled={busy}><form className="gp-clock-correction" onSubmit={e=>{e.preventDefault();void send('CORRECT')}}><label data-help={"Correct when this employee started this shift. Record why the saved time needs changing."}>Clock in<input type="datetime-local" step="0.001" required value={localInput(correction.start)} onChange={e=>setCorrection({...correction,start:e.target.value?new Date(e.target.value).toISOString():''})}/></label><label data-help={"Correct when this shift ended. Leave this empty only when the employee is still clocked in."}>Clock out<input type="datetime-local" step="0.001" value={localInput(correction.end)} onChange={e=>setCorrection({...correction,end:e.target.value?new Date(e.target.value).toISOString():undefined})}/></label>{correction.breaks.map((b,i)=><fieldset key={i}><legend>Break {i+1}</legend><label data-help={"Correct when this break began so time away from work is recorded accurately."}>Start<input type="datetime-local" step="0.001" required value={localInput(b.start)} onChange={e=>setCorrection({...correction,breaks:correction.breaks.map((row,n)=>n===i?{...row,start:e.target.value?new Date(e.target.value).toISOString():''}:row)})}/></label><label data-help={"Correct when this break ended. Leave it empty if the break is still in progress."}>End<input type="datetime-local" step="0.001" value={localInput(b.end)} onChange={e=>setCorrection({...correction,breaks:correction.breaks.map((row,n)=>n===i?{...row,end:e.target.value?new Date(e.target.value).toISOString():undefined}:row)})}/></label><button type="button" className="gp-btn" onClick={()=>setCorrection({...correction,breaks:correction.breaks.filter((_,n)=>n!==i)})}>Remove break</button></fieldset>)}<button type="button" className="gp-btn" onClick={()=>setCorrection({...correction,breaks:[...correction.breaks,{start:correction.start}]})}>Add break</button>{correction.end&&needsReview({...correction,extendedShiftApproved:false,autoClosedAt:correction.end===clock.shifts.find((s:ClockShift)=>s.id===correction.id)?.end?correction.autoClosedAt:undefined})&&<label><input type="checkbox" checked={approveExtended} onChange={e=>setApproveExtended(e.target.checked)}/>I verified these hours. Approve this shift as recorded.</label>}<label>Reason for correction or approval<textarea required value={reason} onChange={e=>setReason(e.target.value)}/></label><button className="gp-btn primary" disabled={busy||!!correction.end&&needsReview({...correction,extendedShiftApproved:false,autoClosedAt:correction.end===clock.shifts.find((s:ClockShift)=>s.id===correction.id)?.end?correction.autoClosedAt:undefined})&&!approveExtended}>Save correction</button></form></FloatingEditorWindow>}{message&&<p role="status">{helpfulError(message)}</p>}
 </section>;
}

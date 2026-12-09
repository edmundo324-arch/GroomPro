"use client";
import {helpfulError} from '../lib/human-communication';
import './time-clock.css';
import {useEffect,useState} from 'react';
import {dateShortcuts,dateRangeShortcut} from '../lib/date-range-shortcuts';
import {requestMaterial} from '../lib/request-fingerprint';
import {employeeFetch,requestEmployeePin} from '../lib/employee-fetch';
import {clockTotals,emptyClock,type ClockShift} from '../lib/time-clock';
import {FloatingEditorWindow} from './floating-editor-window';
const localInput=(iso?:string)=>{if(!iso)return '';const d=new Date(iso);return new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,16)};
export function TimeClock(){
 const [data,setData]=useState<any>({employees:[],locations:[],clocks:{},employeeId:'',canManage:false}),[employeeId,setEmployeeId]=useState(''),[locationId,setLocationId]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false),[correction,setCorrection]=useState<ClockShift|null>(null),[reason,setReason]=useState('');
 const [range,setRange]=useState('Today'),[from,setFrom]=useState(''),[through,setThrough]=useState('');
 function closeTeam(){
  const id=data.employeeId;
  setData({...data,employees:data.employees.filter((employee:any)=>employee.id===id),clocks:{[id]:data.clocks[id]},canManage:false});
  setEmployeeId(id);setCorrection(null);
 }
 async function review(){
  if(busy)return;
  setBusy(true);setMessage('');
  try{
   const url='/api/time-clock?team=1';
   const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(requestMaterial('GET',url,'')));
   const hash=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
   const approval=await requestEmployeePin('APPROVAL',hash);
   if(!approval||!approval.approval)return;
   const response=await fetch(url,{cache:'no-store',headers:{'x-groompro-approval':approval.approval}});
   const result=await response.json();if(!response.ok)throw Error(result.error);
   setData(result);setEmployeeId(result.employeeId);
  }catch(error){setMessage((error as Error).message)}finally{setBusy(false)}
 }
 async function load(){const r=await employeeFetch('/api/time-clock',{cache:'no-store'}),d=await r.json();if(!r.ok)throw Error(d.error);setData({...d,employees:d.employees.filter((e:any)=>e.id===d.employeeId),clocks:{[d.employeeId]:d.clocks[d.employeeId]},canManage:false});setEmployeeId(d.employeeId);setCorrection(null);setLocationId(old=>old||d.employees.find((e:any)=>e.id===d.employeeId)?.locationId||(d.locations.length===1?d.locations[0].id:''));}
 useEffect(()=>{const refresh=()=>{void load().catch(e=>setMessage(e.message))};refresh();window.addEventListener('groompro:time-clock-changed',refresh);return()=>window.removeEventListener('groompro:time-clock-changed',refresh)},[]);
 const own=data.clocks[data.employeeId]||emptyClock(),clock=data.clocks[employeeId]||emptyClock(),active=own.shifts.find((s:ClockShift)=>!s.end);
 async function send(action:string){if(busy)return;setBusy(true);setMessage('');try{
  if(!locationId)throw Error('Choose the shop where you are working.');
  const body=action==='CORRECT'?{action,userId:employeeId,revision:clock.revision,shiftId:correction?.id,start:correction?.start,end:correction?.end,breaks:correction?.breaks,reason}:{action,revision:own.revision,at:new Date().toISOString()};
  const r=await employeeFetch('/api/time-clock?locationId='+encodeURIComponent(locationId),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),d=await r.json();if(!r.ok)throw Error(d.error);setData((old:any)=>({...old,clocks:{...old.clocks,[d.userId]:d.clock}}));setCorrection(null);setReason('');setMessage(r.headers.get('X-GroomPro-Device')?'Time saved on this device. It will sync when connected.':'Time recorded.');
 }catch(e){setMessage((e as Error).message)}finally{setBusy(false)}}
 const stamp=(iso?:string,location?:string)=>iso?new Date(iso).toLocaleString(undefined,{timeZone:data.locations.find((l:any)=>l.id===location)?.timezone}):'—';
 const zone=data.locations.find((l:any)=>l.id===locationId)?.timezone;
 const dayKey=(iso:string)=>new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(iso));
 const preset=dateRangeShortcut(range,dayKey(new Date().toISOString()));
 const start=range==='Custom'?from:preset.from,end=range==='Custom'?through:preset.through;
 const visibleShifts=clock.shifts.filter((s:ClockShift)=>(!end||dayKey(s.start)<=end)&&(!start||dayKey(s.end||new Date().toISOString())>=start));
 return <section className="gp-settings-card gp-time-clock"><h2>Time clock</h2>{data.locations.length>1&&<label data-help={"Choose the shop where this work time belongs. This keeps each location’s hours together."}>Shop<select value={locationId} onChange={e=>setLocationId(e.target.value)}><option value="">Choose shop</option>{data.locations.map((l:any)=><option key={l.id} value={l.id}>{l.name}</option>)}</select></label>}<p><strong>My status:</strong> {!active?'Clocked out':active.breaks.some((b:any)=>!b.end)?'On break':'Clocked in'}</p><div className="gp-actions"><button className="gp-btn" disabled={busy} onClick={()=>void send('IN')}>Clock in</button><button className="gp-btn" disabled={busy} onClick={()=>void send('BREAK_START')}>Start break</button><button className="gp-btn" disabled={busy} onClick={()=>void send('BREAK_END')}>End break</button><button className="gp-btn" disabled={busy} onClick={()=>void send('OUT')}>Clock out</button><button className="gp-btn" onClick={()=>void load().catch(e=>setMessage(e.message))}>Refresh times</button></div>
 <h3>Recorded time</h3>{data.mayReview&&!data.canManage&&<button className="gp-btn" disabled={busy} onClick={()=>void review()}>View team time records</button>}{data.canManage&&<button className="gp-btn" onClick={closeTeam}>Close team time records</button>}
 <div className="gp-staff-week-toolbar">{[...dateShortcuts,'Custom'].map(name=><button type="button" className={'gp-btn'+(range===name?' primary':'')} aria-pressed={range===name} key={name} onClick={()=>{if(name==='Custom'&&!from){setFrom(start);setThrough(end)}setRange(name)}}>{name}</button>)}{range==='Custom'&&<><label>From<input type="date" value={from} max={through} onChange={e=>setFrom(e.target.value)}/></label><label>Through<input type="date" value={through} min={from} onChange={e=>setThrough(e.target.value)}/></label></>}</div><label>Employee<select value={employeeId} onChange={e=>setEmployeeId(e.target.value)}>{data.employees.map((e:any)=><option key={e.id} value={e.id}>{e.displayName||e.firstName+' '+e.lastName}</option>)}</select></label><div style={{overflowX:'auto'}}><table className="gp-table"><thead><tr><th>Clock in</th><th>Clock out</th><th>On-site time</th><th>Break time</th><th>Time excluding breaks</th><th>Review</th></tr></thead><tbody>{[...visibleShifts].reverse().map((s:ClockShift)=>{const total=clockTotals(s);return <tr key={s.id}><td>{stamp(s.start,s.locationId)}</td><td>{stamp(s.end,s.locationId)}</td><td>{(total.elapsedMinutes/60).toFixed(2)} hr</td><td>{total.breakMinutes.toFixed(0)} min</td><td>{(total.minutesExcludingBreaks/60).toFixed(2)} hr</td><td>{s.reportTest&&'Scheduled test hours '}{s.recordedOffline&&'Recorded offline '}{data.canManage&&<button className="gp-btn" onClick={()=>{setCorrection(JSON.parse(JSON.stringify(s)));setReason('');}}>Correct time</button>}</td></tr>})}</tbody></table></div>
 {correction&&<FloatingEditorWindow windowKey="time-clock-correction" title="Correct recorded time" onClose={()=>setCorrection(null)} closeDisabled={busy}><form className="gp-clock-correction" onSubmit={e=>{e.preventDefault();void send('CORRECT')}}><label data-help={"Correct when this employee started this shift. Record why the saved time needs changing."}>Clock in<input type="datetime-local" required value={localInput(correction.start)} onChange={e=>setCorrection({...correction,start:e.target.value?new Date(e.target.value).toISOString():''})}/></label><label data-help={"Correct when this shift ended. Leave this empty only when the employee is still clocked in."}>Clock out<input type="datetime-local" value={localInput(correction.end)} onChange={e=>setCorrection({...correction,end:e.target.value?new Date(e.target.value).toISOString():undefined})}/></label>{correction.breaks.map((b,i)=><fieldset key={i}><legend>Break {i+1}</legend><label data-help={"Correct when this break began so time away from work is recorded accurately."}>Start<input type="datetime-local" required value={localInput(b.start)} onChange={e=>setCorrection({...correction,breaks:correction.breaks.map((row,n)=>n===i?{...row,start:e.target.value?new Date(e.target.value).toISOString():''}:row)})}/></label><label data-help={"Correct when this break ended. Leave it empty if the break is still in progress."}>End<input type="datetime-local" value={localInput(b.end)} onChange={e=>setCorrection({...correction,breaks:correction.breaks.map((row,n)=>n===i?{...row,end:e.target.value?new Date(e.target.value).toISOString():undefined}:row)})}/></label><button type="button" className="gp-btn" onClick={()=>setCorrection({...correction,breaks:correction.breaks.filter((_,n)=>n!==i)})}>Remove break</button></fieldset>)}<button type="button" className="gp-btn" onClick={()=>setCorrection({...correction,breaks:[...correction.breaks,{start:correction.start}]})}>Add break</button><label>Reason for correction<textarea required value={reason} onChange={e=>setReason(e.target.value)}/></label><button className="gp-btn primary" disabled={busy}>Save correction</button></form></FloatingEditorWindow>}{message&&<p role="status">{helpfulError(message)}</p>}
 </section>;
}

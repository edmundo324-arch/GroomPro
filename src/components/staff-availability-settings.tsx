"use client";
import {helpfulError} from '../lib/human-communication';
import {FloatingEditorWindow,useStationaryHeight} from "./floating-editor-window";
import {useEffect,useState} from "react";
import {BookingAssetEditor,BookingAssetForm} from "./booking-asset-editor";
import {dateKey,shiftDate} from "../lib/schedule-dates";
import {ScheduleBoard,ScheduleRangeContext} from "./schedule-board";
import {employeeFetch} from "../lib/employee-fetch";
import {useModuleVisible} from './module-view';
import {TimeClock} from './time-clock';
import {HelpPopup} from "./help-popup";
import {EmployeeWeek} from "./employee-week";

type Asset={id:string;name:string;category:string;active:boolean;onlineBookingRecipient:boolean;locationId:string;schedules:{id:string;dayOfWeek:number;startTime:string;endTime:string}[]};
export function StaffAvailabilitySettings({taskOpen=false,onToggleTask}:{taskOpen?:boolean;onToggleTask?:()=>void}={}){
 const [addControl,setAddControl]=useState<HTMLSpanElement|null>(null);
 const visible=useModuleVisible();
 const navigationRef=useStationaryHeight('--gp-availability-nav-height');
 const[start,setStart]=useState(()=>{const d=new Date();d.setDate(d.getDate()-d.getDay());return dateKey(d)}),[end,setEnd]=useState(()=>{const d=new Date();d.setDate(d.getDate()-d.getDay()+6);return dateKey(d)});

 const[assetForm,setAssetForm]=useState<Asset|null>(null),[busy,setBusy]=useState(false);
 const[assets,setAssets]=useState<Asset[]>([]),[locations,setLocations]=useState<{id:string;name:string}[]>([]),[tab,setTab]=useState<"employees"|"assets"|"clock">("employees"),[message,setMessage]=useState("");
 async function load(){try{const[a,l]=await Promise.all([employeeFetch("/api/booking-assets",{cache:"no-store"}),employeeFetch("/api/locations",{cache:"no-store"})]);if(a.ok)setAssets((await a.json()).assets||[]);if(l.ok)setLocations((await l.json()).locations||[])}catch{setMessage("Could not load booking availability.")}}
 useEffect(()=>{void load()},[]);
 async function saveAsset(assetForm:BookingAssetForm){setBusy(true);setMessage('');try{const r=await employeeFetch('/api/booking-assets',{method:assetForm.id?'PATCH':'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:assetForm.id,name:assetForm.name,category:assetForm.category,locationId:assetForm.locationId,active:assetForm.active,onlineBookingRecipient:assetForm.onlineBookingRecipient})});const d=await r.json();if(!r.ok)throw Error(d.error||'Could not save asset.');setAssetForm(null);await load()}catch(e){setMessage((e as Error).message)}finally{setBusy(false)}}
 return <ScheduleRangeContext.Provider value={{start,end,setStart,setEnd}}><div className="gp-settings-card gp-settings-wide"><div ref={navigationRef} className="gp-settings-card-head gp-availability-navigation"><div className="gp-availability-intro"><h1 className="gp-title">Schedule</h1><p>Manage employees, PINs, recurring work schedules, booking assets, and asset availability.</p></div><div className="gp-bulk-controls">{onToggleTask&&<button type="button" data-staff-task-toggle aria-pressed={taskOpen} className={taskOpen?"gp-btn primary":"gp-btn"} onClick={onToggleTask}>Task</button>}<button className={`gp-btn ${tab==="employees"?"primary":""}`} onClick={()=>setTab("employees")}>Employees</button><button className={`gp-btn ${tab==="assets"?"primary":""}`} onClick={()=>setTab("assets")}>Assets</button><button className={`gp-btn ${tab==="clock"?"primary":""}`} onClick={()=>setTab("clock")}>Clock</button><span className="gp-schedule-add" ref={setAddControl}>{tab==="assets" && <button type="button" aria-label="Add booking asset" title="Add booking asset" className="gp-btn primary" onClick={()=>setAssetForm({id:'',name:'',category:'',locationId:locations[0]?.id||'',active:true,onlineBookingRecipient:true,schedules:[]})}>+</button>}</span><span className="gp-schedule-mobile-help"><HelpPopup label="Schedule help">Manage employees, PINs, recurring work schedules, booking assets, and asset availability. Tap a time slot to edit that date or make it recurring. Tap a name to edit the employee or booking asset. Color Codes shows the shop’s colors for working hours and time off. Date-specific changes override weekly hours.</HelpPopup></span></div></div>{message&&!assetForm&&<div role="status">{helpfulError(message)}</div>}{tab==="clock"?(visible?<TimeClock/>:null):tab==="employees"?<EmployeeWeek addControl={addControl}/>:<>{assetForm&&<FloatingEditorWindow windowKey="booking-asset" title={assetForm.id?'Edit booking asset':'Add booking asset'} onClose={()=>setAssetForm(null)} closeDisabled={busy}>{message&&<div role="status">{helpfulError(message)}</div>}<BookingAssetEditor key={assetForm.id||'new'} initial={assetForm} locations={locations} busy={busy} onSave={saveAsset} onCancel={()=>setAssetForm(null)}/></FloatingEditorWindow>}<ScheduleBoard kind="asset" resources={assets.map(a=>({id:a.id,name:a.name,detail:a.category,active:a.active,slots:a.schedules}))} onReload={load} onEdit={id=>setAssetForm(assets.find(a=>a.id===id)!)}/>
</>}</div></ScheduleRangeContext.Provider>
}

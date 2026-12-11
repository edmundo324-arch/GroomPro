"use client";
import {helpfulError} from '../lib/human-communication';
import {FloatingEditorWindow,useStationaryHeight} from "./floating-editor-window";
import {employeeName} from "../lib/employee-name";

import {useEffect,useState} from "react";

import {ScheduleBoard} from "./schedule-board";
import {EmployeeEditor,type EmployeeForm} from "./employee-editor";
import {employeeFetch} from "@/src/lib/employee-fetch";

type Employee={arrivalLimit?:EmployeeForm['arrivalLimit'];displayName?:string;id:string;firstName:string;lastName:string;role:string;jobTitle?:string|null;locationId:string|null;active:boolean};

type Shift={id:string;userId:string;dayOfWeek:number;startTime:string;endTime:string;active:boolean};

const days=["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];

const roles=["ADMIN","MANAGER","FLOOR_MANAGER","FRONT","BACK","MASTER_GROOMER","GROOMER","SALES"];

const blank:EmployeeForm={id:"",firstName:"",lastName:"",role:"FRONT",jobTitle:"",locationId:"",pin:"",active:true};

function clock(t:string){const[h,m]=t.split(":").map(Number);return `${h%12||12}:${String(m).padStart(2,"0")} ${h<12?"am":"pm"}`}

export function EmployeeWeek(){
 const navigationRef=useStationaryHeight('--gp-employee-toolbar-height');

 const[employees,setEmployees]=useState<Employee[]>([]),[shifts,setShifts]=useState<Shift[]>([]),[locations,setLocations]=useState<{id:string;name:string}[]>([]),[form,setForm]=useState<typeof blank|null>(null),[selected,setSelected]=useState<{employee:Employee;day:number;id?:string;start:string;end:string}|null>(null),[message,setMessage]=useState(""),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[query,setQuery]=useState(""),[inactive,setInactive]=useState(false);

 async function load(){try{const responses=await Promise.all([employeeFetch('/api/employees',{cache:'no-store'}),employeeFetch('/api/employee-schedules',{cache:'no-store'}),employeeFetch('/api/locations',{cache:'no-store'})]);const data=await Promise.all(responses.map(r=>r.json()));if(responses.some(r=>!r.ok))throw Error(data.find(d=>d.error)?.error||'Could not load schedules.');setEmployees(data[0].employees);setShifts(data[1].schedules);setLocations(data[2].locations);return true}catch(e){setMessage(e instanceof Error?e.message:'Could not load schedules.');return false}finally{setLoading(false)}}

 useEffect(()=>{void load()},[]);

 async function save(url:string,method:string,body:object){setBusy(true);setMessage('');try{const r=await employeeFetch(url,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const d=await r.json();if(!r.ok)throw Error(d.error||'Save failed.');const refreshed=await load();setForm(null);setSelected(null);setMessage(refreshed?'Saved.':'Saved. Reopen Schedule to load the latest employee details.')}catch(e){const message=e instanceof Error?e.message:'Save failed.';setMessage(message);if(url==='/api/employees')window.dispatchEvent(new CustomEvent('groompro:save-error',{detail:{message}}))}finally{setBusy(false)}}

 return <section><div ref={navigationRef} className="gp-staff-week-toolbar gp-employee-navigation"><h2>Employee schedules</h2><button className="gp-btn primary" onClick={()=>setForm({...blank,locationId:locations.find(location=>/^main\b|groompro/i.test(location.name))?.id||locations[0]?.id||""})}>+ Add Employee</button></div>{message&&!form&&<p role="status">{helpfulError(message)}</p>}{form&&<FloatingEditorWindow windowKey="employee" className="gp-employee-window" initialSize={{width:960,height:760}} title={form.id?'Edit Employee':'Add Employee'} onClose={()=>setForm(null)} closeDisabled={busy}>{message&&<p role="status">{helpfulError(message)}</p>}<EmployeeEditor key={form.id||'new'} initial={form} locations={locations} busy={busy} onSave={f=>save('/api/employees',f.id?'PATCH':'POST',f)} onCancel={()=>setForm(null)}/></FloatingEditorWindow>} {<ScheduleBoard kind="employee" resources={employees.map(e=>({id:e.id,name:e.displayName||employeeName(e),detail:e.jobTitle||e.role,active:e.active,slots:shifts.filter(s=>s.userId===e.id)}))} onReload={async()=>{await load()}} onEdit={id=>{const e=employees.find(e=>e.id===id)!;setForm({...blank,...e,jobTitle:e.jobTitle||'',locationId:e.locationId||'',pin:''})}}/>}</section>
}

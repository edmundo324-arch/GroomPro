"use client";
import {MovablePreview} from './movable-preview';
import {useRef,useState} from "react";
import {AppointmentFieldPicker} from './appointment-field-picker';
import {canonicalChoice} from '../lib/calendar-hover-fields';
import {appointmentDisplay,appointmentDisplayFields} from '../lib/appointment-display';
import {AppointmentSummary} from './appointment-summary';
import {calendarPopupSample} from '../lib/calendar-popup-sample';
import {appointmentStyle} from '../lib/calendar-presentation';

export function AppointmentDisplayEditor({settings,onChange}:{settings:any;onChange:(settings:any)=>void}){
 const [search,setSearch]=useState('');
 const {fields}=appointmentDisplay(settings),selected=new Set(fields.map(field=>field.key));
 const dragging=useRef('');
 const save=(next:typeof fields)=>onChange({...settings,appointmentDisplay:{fields:next},showCalendarArrivalOrder:next.some(field=>field.key==='ticket.arrivalPriority')});
 const toggle=(key:string,show:boolean)=>save(show?[...fields,{key,row:Math.min(7,Math.max(...fields.map(field=>field.row))+1),bold:key==='ticket.arrivalPriority'}]:fields.filter(field=>field.key!==key));
 const update=(key:string,patch:{row?:number;bold?:boolean})=>save(fields.map(field=>field.key===key?{...field,...patch}:field));
 function move(key:string,direction:number){const index=fields.findIndex(field=>field.key===key),same=fields.filter(field=>field.row===fields[index].row),other=same[same.findIndex(field=>field.key===key)+direction];if(!other)return;const target=fields.findIndex(field=>field.key===other.key),next=fields.slice();[next[index],next[target]]=[next[target],next[index]];save(next);}
 function drop(target:string){
  const from=fields.findIndex(field=>field.key===dragging.current),to=fields.findIndex(field=>field.key===target);
  if(from<0||to<0||from===to)return;
  const next=fields.slice(),[field]=next.splice(from,1);
  next.splice(to,0,{...field,row:fields[to].row});save(next);
 }
 const preview={...calendarPopupSample,status:'CHECKED_IN',pickupAt:null,closedAt:null,previewStage:'CHECKED_IN',presentationServiceType:'GR'};
 return <section className="gp-appointment-details-editor" aria-label="Appointment Details">
  <h3>Appointment Details</h3>
  <p>Choose what appears on appointments and arrange it by line. The same choices are used in Calendar, List and Tickets. Use Popup Content for the hover details.</p>
  <input className="gp-search-input" aria-label="Find appointment information" placeholder="Find information…" value={search} onChange={event=>setSearch(event.target.value)}/>
  <div className="gp-appointment-details-grid">
   <div className="gp-appointment-field-choices"><AppointmentFieldPicker search={search} fieldsSelected={[...selected]} toggle={(key,checked)=>toggle(canonicalChoice(key),checked)} disabled={key=>fields.length===1&&selected.has(canonicalChoice(key))}/></div>
   <div>
    <h4>Arrange Selected Details</h4>
    <p>Details on the same line appear together. Put Arrival Order beside Scheduled Time and select Bold for both.</p>
    <div className="gp-appointment-arrange" role="list" aria-label="Selected Appointment Details">{Array.from({length:8},(_,row)=>fields.filter(field=>field.row===row).map((field,index,same)=><div role="listitem" className="gp-appointment-field-row gp-settings-list-row" key={field.key} draggable onDragStart={event=>{dragging.current=field.key;event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('text/plain',field.key)}} onDragOver={event=>event.preventDefault()} onDrop={event=>{event.preventDefault();drop(field.key);dragging.current=''}} onDragEnd={()=>{dragging.current=''}}>
     <span className="gp-popup-order-grip" aria-hidden="true">↕</span><strong>{appointmentDisplayFields[field.key]}</strong>
     <label>Line<select aria-label={'Line for '+appointmentDisplayFields[field.key]} value={field.row} onChange={e=>update(field.key,{row:Number(e.target.value)})}>{Array.from({length:8},(_,line)=><option key={line} value={line}>{line+1}</option>)}</select></label>
     <label><input type="checkbox" aria-label={'Bold '+appointmentDisplayFields[field.key]} checked={field.bold} onChange={e=>update(field.key,{bold:e.target.checked})}/>Bold</label>
     <span className="gp-appointment-field-move"><button type="button" className="gp-btn" disabled={index===0} aria-label={'Move '+appointmentDisplayFields[field.key]+' Earlier on Line '+(row+1)} onClick={()=>move(field.key,-1)}>←</button><button type="button" className="gp-btn" disabled={index===same.length-1} aria-label={'Move '+appointmentDisplayFields[field.key]+' Later on Line '+(row+1)} onClick={()=>move(field.key,1)}>→</button></span>
    </div>))}</div>
   </div>
   <div className="gp-arranged-preview"><MovablePreview title="Appointment details preview" fullPopup>
    <div className="gp-appointment-details-preview" style={appointmentStyle(preview,settings)}><AppointmentSummary ticket={preview} settings={settings}/></div></MovablePreview>
   </div>
  </div>
 </section>;
}

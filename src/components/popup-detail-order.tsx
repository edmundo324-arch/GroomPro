"use client";
import {useRef} from 'react';
import {popupFields} from '../lib/calendar-popup-layout';
import {informationLabel,informationGroups,selectedInformation} from '../lib/calendar-hover-fields';
const friendlyHoverLabel=(key:string)=>informationLabel(key==='pet.name'?'pet':key);
export function PopupDetailOrder({fields,onChange,bold,onBold}:{fields:string[];bold:string[];onBold:(keys:string[])=>void;onChange:(fields:string[])=>void}){
 function movePopupField(fields:string[],key:string,target:string){
  const ordered=popupFields(fields),from=ordered.indexOf(key),to=ordered.indexOf(target);
  if(from<0||to<0||!informationGroups.some(group=>group.match(key)&&group.match(target)))return ordered;
  ordered.splice(from,1);ordered.splice(to,0,key);return ordered;
 }
 const dragging=useRef('');
 return <div className="gp-popup-detail-order"><h4>Order of selected details</h4><small>Drag a field or use its arrows to change the order.</small>
 {informationGroups.map(group=>{const section=group.name,title=section.replace('information','details');const selected=selectedInformation(fields,group);return selected.length?<section key={section}><strong>{title}</strong><ol aria-label={title+' order'}>{selected.map((key,index)=><li className="gp-settings-list-row" key={key} draggable onDragStart={event=>{dragging.current=key;event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('text/plain',key)}} onDragEnd={()=>{dragging.current=''}} onDragOver={event=>event.preventDefault()} onDrop={event=>{event.preventDefault();if(dragging.current)onChange(movePopupField(fields,dragging.current,key));dragging.current=''}}>
 <span className="gp-popup-order-grip" aria-hidden="true">↕</span><span>{friendlyHoverLabel(key)}</span>
 <label><input type="checkbox" aria-label={'Bold '+friendlyHoverLabel(key)} checked={bold.includes(key)} onChange={e=>onBold(e.target.checked?[...bold,key]:bold.filter(item=>item!==key))}/>Bold</label>
 <button type="button"  className="gp-btn" aria-label={'Move '+friendlyHoverLabel(key)+' earlier in '+title} disabled={index===0} onClick={()=>onChange(movePopupField(fields,key,selected[index-1]))}>↑</button>
 <button type="button" className="gp-btn" aria-label={'Move '+friendlyHoverLabel(key)+' later in '+title} disabled={index===selected.length-1} onClick={()=>onChange(movePopupField(fields,key,selected[index+1]))}>↓</button>
 </li>)}</ol></section>:null})}</div>;
}

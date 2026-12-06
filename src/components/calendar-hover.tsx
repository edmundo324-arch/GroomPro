"use client";
import {Fragment} from 'react';
import {informationGroups,selectedInformation,informationLabel,defaultPopupBold} from '../lib/calendar-hover-fields';
import {appointmentDetailValue} from '../lib/appointment-display';
import {popupPosition} from '../lib/calendar-interaction';
import {DismissButton} from './dismiss-button';
import {useLayoutEffect,useRef} from 'react';
import {packageSummaries,serviceLabel} from '../lib/package-display';
import {HoverDetail,hoverValue} from '../lib/calendar-hover-details';
import {popupFields} from '../lib/calendar-popup-layout';
import {petVipStatus} from '../lib/pet-vip-status';
import {PetTint} from './family-pet-color';
import {PetVipBadge} from './pet-vip-badge';
export function CalendarHover({hover,fields,labels,bold,details,onEnter,onLeave,onOpen,onClose,arrivalPosition='TIME'}:{onEnter?:()=>void;onLeave?:()=>void;onOpen?:()=>void;onClose?:()=>void;hover:any;fields:string[];labels?:boolean;bold?:string[]|null;arrivalPosition?:string;details:HoverDetail[]}){
 const ref=useRef<HTMLElement>(null);
 useLayoutEffect(()=>{
  const popup=ref.current,anchor=hover.anchor as HTMLElement|undefined;
  if(!popup||!anchor)return;
  function place(){
   if(!popup||!anchor)return;
   const rect=anchor.getBoundingClientRect();
   const vw=window.innerWidth,vh=window.innerHeight,height=popup.scrollHeight+2;
   let pos=popupPosition(rect,vw,vh,height);
   const grid=anchor.closest('.gp-day-grid');
   if(grid&&anchor.dataset.calendarTicket){
    const bounds=grid.parentElement!.getBoundingClientRect();
    const family=Array.from(grid.querySelectorAll<HTMLElement>('[data-calendar-ticket]'))
     .filter(card=>card.dataset.calendarTicket===anchor.dataset.calendarTicket)
     .map(card=>card.getBoundingClientRect())
     .filter(r=>r.right>Math.max(0,bounds.left)&&r.left<Math.min(vw,bounds.right)&&r.bottom>Math.max(0,bounds.top)&&r.top<Math.min(vh,bounds.bottom));
    if(family.length>1){
     const group=popupPosition({left:Math.min(...family.map(r=>r.left)),right:Math.max(...family.map(r=>r.right)),top:Math.min(...family.map(r=>r.top)),bottom:Math.max(...family.map(r=>r.bottom))},vw,vh,height);
     if(group.width>=Math.min(pos.width,180)&&group.maxHeight>=Math.min(height,96))pos=group;
    }
   }
   Object.assign(popup.style,{left:pos.left+'px',top:pos.top+'px',width:pos.width+'px',maxWidth:pos.width+'px',maxHeight:pos.maxHeight+'px',overflowY:'auto',visibility:pos.width>0&&pos.maxHeight>0?'visible':'hidden'});
  }
  place();
  const observer=new ResizeObserver(place);
  observer.observe(popup);observer.observe(anchor);
  window.addEventListener('resize',place);window.addEventListener('scroll',place,true);
  return ()=>{observer.disconnect();window.removeEventListener('resize',place);window.removeEventListener('scroll',place,true)};
 },[hover.anchor,details,fields,hover.ticket]);
 const chosen=popupFields(fields),selected=new Set(chosen),rank=new Map(chosen.map((key,index)=>[key,index]));
 const ordered=(items:HoverDetail[])=>items.slice().sort((a,b)=>(rank.get(a.key)??chosen.length)-(rank.get(b.key)??chosen.length));
 const show=(items:HoverDetail[],omit:string[]=[])=>{const seen=new Set<string>();return ordered(items).filter(d=>!omit.includes(d.key)&&!seen.has(d.key+':'+d.value)&&!!seen.add(d.key+':'+d.value)).map((d,i)=><span key={d.key+':'+i}>{labels?<><b>{d.label}:</b> </>:null}{d.value}</span>)};
 const t=hover.ticket;
 const arrival=selected.has('ticket.arrivalPriority')?(t.arrivalPriority||(t.arrivalPriorityPending?t.localArrivalOrder:null)||details.find(d=>d.key==='ticket.arrivalPriority')?.value):null;
 const showArrivalAtTime=arrivalPosition!=='DETAILS'&&Number(arrival)>0;
 function orderedInformation(){
  const emphasis=new Set(bold??defaultPopupBold);
  const renderField=(key:string,pet?:any)=>{
   let content:React.ReactNode;
   const matches=details.filter(detail=>detail.key===key&&(!pet||detail.petId===pet.id));
   if(key==='pet.vipEligible'&&hover.showVip===false)return null;
   if(pet&&key==='pet.name')content=<PetTint area="calendar" id={pet.id}>{pet.name}</PetTint>;
   else if(pet&&key==='pet.vipEligible')content=<PetVipBadge label={matches[0]?.value||petVipStatus(pet).label}/>;
   else if(key==='package'){
    const pets=t.pets||[];
    const services=(lines:any[])=>packageSummaries(lines).map(s=>s.name+' $'+(s.totalCents/100).toFixed(2)).join(' · ');
    content=pets.length>1?[...pets.map(({pet}:any)=>{
     const value=services((t.lines||[]).filter((line:any)=>line.petId===pet?.id));
     return value?pet.name+': '+value:'';
    }),services((t.lines||[]).filter((line:any)=>!line.petId))].filter(Boolean).join(' · '):services(t.lines||[]);
   }
   else if(key==='ticket.arrivalPriority')content=Number(arrival)>0?'Order '+arrival:'';
   else content=matches.map(detail=>detail.value).join(' · ')||appointmentDetailValue(pet?{...t,pets:[{pet}]}:t,key);
   if(!content)return null;
   return <span key={key} data-popup-field={key} style={{fontWeight:emphasis.has(key)?700:400}}>{labels&&informationLabel(key==='pet.name'?'pet':key)+': '}{content}</span>;
  };
  return informationGroups.map(group=>{
   const keys=selectedInformation(chosen,group);
   if(!keys.length)return null;
   if(group.match('pet.name'))return (t.pets||[]).map(({pet}:any)=>{
    if(!pet)return null;
    const seenNotes=new Set<string>();
    return <section key={pet.id}><div className="gp-hover-facts">{keys.map(key=>{
     if(['todayNotes','pet.notes','notes'].includes(key)){
      const note=appointmentDetailValue({...t,pets:[{pet}]},key).trim().replace(/\s+/g,' ').toLowerCase();
      if(note&&seenNotes.has(note))return null;
      seenNotes.add(note);
     }
     return renderField(key,pet);
    })}</div></section>;
   });
   const beside=showArrivalAtTime&&keys.includes('time');
   return <div key={group.name} className="gp-hover-facts">{keys.map(key=>key==='ticket.arrivalPriority'&&beside?null:<Fragment key={key}>{renderField(key)}{key==='time'&&beside&&renderField('ticket.arrivalPriority')}</Fragment>)}</div>;
  });
 }
 const primary=new Set(['pet.name','pet.weightLbs','pet.breed','pet.vipEligible','pet.notes','pet.groomingNotes']);
 return <aside ref={ref} onPointerEnter={onEnter} onPointerLeave={e=>{if(e.pointerType==='mouse')onLeave?.()}} role={hover.touch?"dialog":"tooltip"} aria-label={hover.touch?"Appointment preview":undefined} className="gp-appointment-hover gp-human-hover" style={{pointerEvents:onEnter||hover.touch?"auto":undefined,left:hover.x,top:hover.y,width:hover.width,maxWidth:hover.width}}>
 <header>{hover.touch&&<div className="gp-touch-preview-actions"><button type="button" className="gp-btn" onClick={onOpen}>Open</button><DismissButton label="Close appointment preview" onClick={onClose}/></div>}</header>{bold||selected.has('date')?orderedInformation():<><header>{(selected.has('time')||showArrivalAtTime)&&<div className="gp-hover-time-row">{selected.has('time')&&<strong className="gp-hover-time">{t.scheduledStart?new Date(t.scheduledStart).toLocaleTimeString([],{hour:'numeric',minute:'2-digit',...(t.appointmentTimezone?{timeZone:t.appointmentTimezone}:{})}):'Unscheduled'}</strong>}{showArrivalAtTime&&<strong className="gp-hover-time">Order {arrival}</strong>}</div>}{selected.has('customer')&&t.customer&&<strong>{[t.customer.firstName,t.customer.lastName].filter(Boolean).join(' ')}</strong>}<div className="gp-hover-facts">{show(details.filter(d=>d.key.startsWith('customer.')&&d.key!=='customer.vipStatus'),selected.has('customer')?['customer.firstName','customer.lastName']:[])}</div><div className="gp-hover-facts">{show(details.filter(d=>!d.petId&&!d.lineId&&!d.key.startsWith('customer.')),showArrivalAtTime?['ticket.arrivalPriority']:[])}</div></header>
 {(t.pets||[]).map(({pet}:any,i:number)=>{
  if(!pet)return null;
  const petDetails=details.filter(d=>d.petId===pet.id&&!d.lineId);
  const value=(key:string,fallback:any)=>petDetails.find(d=>d.key===key)?.value||hoverValue(key,fallback);
  const lines=(t.lines||[]).filter((line:any)=>line.petId===pet.id);
  const services=packageSummaries(lines).map(service=>service.name+' $'+(service.totalCents/100).toFixed(2));
  const lineDetails=details.filter(d=>d.petId===pet.id&&d.lineId&&!(selected.has('package')&&['line.packageName','line.description','line.unitPriceCents','line.totalCents'].includes(d.key)));
  const vip=value('pet.vipEligible',null)||petVipStatus(pet).label;
  const permanent=value('pet.notes',pet.notes);
  const usual=pet.groomingNotes||petDetails.find(d=>d.key==='pet.groomingNotes')?.value;
  const seenNotes=new Set<string>();
  const distinct=(text:string|undefined)=>{const key=text?.trim().replace(/\s+/g,' ').toLowerCase();if(!key||seenNotes.has(key))return '';seenNotes.add(key);return text};
  const today=selected.has('todayNotes')?distinct(pet.todaysGroomingNotes):'';
  const standing=selected.has('pet.notes')?distinct(permanent):'';
  const earlier=selected.has('notes')?distinct(usual):'';
  return <section key={pet.id||i}>
   <div className="gp-hover-facts gp-hover-pet-identity">
    {selected.has('pet.name')&&<strong>{labels?'Name: ':''}<PetTint area="calendar" id={pet.id}>{value('pet.name',pet.name)}</PetTint></strong>}
    {selected.has('pet.weightLbs')&&value('pet.weightLbs',pet.weightLbs)&&<span>{labels?'Weight: ':''}{value('pet.weightLbs',pet.weightLbs)}</span>}
    {selected.has('pet.breed')&&value('pet.breed',pet.breed)&&<span>{labels?'Breed: ':''}{value('pet.breed',pet.breed)}</span>}
    {(hover.showVip??selected.has('pet.vipEligible'))&&<PetVipBadge label={vip}/>}
   </div>
   {selected.has('package')&&<div className="gp-hover-services">{labels&&services.length?'Services: ':''}{services.join(' · ')}</div>}
   {today&&<p>{labels?"Today’s Grooming Notes: ":''}{today}</p>}
   {standing&&<p>{labels?'Permanent notes: ':''}{standing}</p>}
   <div className="gp-hover-facts">{show([...petDetails.filter(d=>!primary.has(d.key)),...(earlier?[{key:'notes',label:'Earlier free-text instructions',value:earlier,petId:pet.id}]:[])])}</div>
   {Object.entries(ordered(lineDetails).reduce((groups:Record<string,HoverDetail[]>,d)=>{(groups[d.lineId!]??=[]).push(d);return groups},{})).map(([id,items])=><div className="gp-hover-facts" key={id}>{new Set(lineDetails.map(d=>d.lineId)).size>1&&<strong>{serviceLabel(lines.find((line:any)=>line.id===id)||{})} </strong>}{show(items,selected.has('package')?['line.packageName']:[])}</div>)}
  </section>;
 })}
 {details.some(d=>d.lineId&&!d.petId)&&<section><div className="gp-hover-facts">{show(details.filter(d=>d.lineId&&!d.petId))}</div></section>}
 </>}</aside>;
}

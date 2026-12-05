"use client";
import {PetSurface} from './family-pet-color';
import {useEffect,useId,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {petVipStatus} from '../lib/pet-vip-status';
import {petIndicatorSettings} from '../lib/pet-indicators';
import {PetCare} from './pet-care';
import {DismissButton} from './dismiss-button';
type Props={mobileDog?:string;bookedPackages?:string[];onChooseDog?:(id:string)=>void;onPhoto?:(pet:any)=>void;customerNotes?:string;permanentNotes?:Record<string,string>;notesPopup?:boolean;tapNotesPopup?:boolean;indicators?:ReturnType<typeof petIndicatorSettings>;pets:any[];includedIds:string[];packageIds:string[];disabled:boolean;warnVet:boolean;summaries:Record<string,string>;onInclude:(pet:any,included:boolean)=>void;onPackage:(id:string)=>void;onNotes:()=>void};
export function PosPetStrip({mobileDog,bookedPackages,onChooseDog,onPhoto,pets,customerNotes='',permanentNotes={},notesPopup=false,tapNotesPopup=false,indicators,includedIds,packageIds,disabled,warnVet,summaries,onInclude,onPackage,onNotes}:Props){
 const [indicatorLabel,setIndicatorLabel]=useState('');
 const [notePopup,setNotePopup]=useState<{id:string;left:number;top:number;above:boolean;tapped:boolean;customer?:boolean}|null>(null);
 const hideTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const tooltipId=useId(),popup=useRef<HTMLDivElement>(null),notesButton=useRef<HTMLButtonElement>(null);
 function showNote(id:string,anchor:HTMLElement,tapped=false,customer=false){
  if(!notesPopup||(!tapped&&notePopup?.tapped))return;
  if(hideTimer.current)clearTimeout(hideTimer.current);
  const box=anchor.getBoundingClientRect(),above=box.bottom>window.innerHeight-160;
  setNotePopup({id,left:Math.max(8,Math.min(box.left,window.innerWidth-328)),top:above?box.top-6:box.bottom+6,above,tapped,customer});
 }
 function hideHoverNote(){if(hideTimer.current)clearTimeout(hideTimer.current);hideTimer.current=setTimeout(()=>setNotePopup(current=>current?.tapped?current:null),180);}
 useEffect(()=>()=>{if(hideTimer.current)clearTimeout(hideTimer.current)},[]);
 function dismissTappedNote(){setNotePopup(null);notesButton.current?.focus({preventScroll:true});}
 useEffect(()=>{
  if(!notePopup)return;
  if(!notesPopup){setNotePopup(null);return;}
  const close=()=>setNotePopup(null);
  const outside=(event:PointerEvent)=>{
   if(notePopup.tapped&&!popup.current?.contains(event.target as Node)&&!notesButton.current?.contains(event.target as Node))close();
  };
  const scrolled=(event:Event)=>{if(!popup.current?.contains(event.target as Node))close();};
  const escape=(event:KeyboardEvent)=>{if(event.key==='Escape'&&notePopup.tapped){event.stopPropagation();dismissTappedNote();}};
  if(notePopup.tapped)popup.current?.focus({preventScroll:true});
  window.addEventListener('scroll',scrolled,true);
  window.addEventListener('resize',close);
  document.addEventListener('pointerdown',outside);
  document.addEventListener('keydown',escape,true);
  return()=>{
   window.removeEventListener('scroll',scrolled,true);
   window.removeEventListener('resize',close);
   document.removeEventListener('pointerdown',outside);
   document.removeEventListener('keydown',escape,true);
  };
 },[notePopup,notesPopup]);
 const [selected,setSelected]=useState(''),scroll=useRef<HTMLDivElement>(null),[edges,setEdges]=useState({left:false,right:false});
 const measure=()=>{const el=scroll.current;if(el)setEdges({left:el.scrollLeft>1,right:el.scrollLeft+el.clientWidth<el.scrollWidth-1})};
 useEffect(()=>{const el=scroll.current;if(!el)return;measure();const observer=new ResizeObserver(measure);observer.observe(el);el.addEventListener('scroll',measure,{passive:true});return()=>{observer.disconnect();el.removeEventListener('scroll',measure)}},[pets]);

 const pet=pets.find(p=>p.id===(onChooseDog?mobileDog:selected))||(onChooseDog?pets.find(p=>includedIds.includes(p.id)):undefined)||pets[0];
 const popupPet=notesPopup&&notePopup?pets.find(p=>p.id===notePopup.id):null;
 const instructions=<div className="gp-pos-pet-instructions" aria-label="Selected pet grooming instructions">
   {pet?<><button ref={notesButton} aria-label="Customer Notes" title="Customer Notes" type="button" className="gp-btn gp-pos-pet-notes-button"
    aria-expanded={tapNotesPopup||notePopup?.tapped?!!notePopup?.tapped:undefined}
    aria-controls={notePopup?.tapped?tooltipId:undefined}
    onPointerEnter={event=>{if(event.pointerType==='mouse')showNote(pet.id,event.currentTarget,false,true)}} onPointerLeave={hideHoverNote} onFocus={event=>showNote(pet.id,event.currentTarget,false,true)} onBlur={hideHoverNote}
    onClick={event=>{
     if(notePopup?.tapped&&notePopup.customer)setNotePopup(null);
     else showNote(pet.id,event.currentTarget,true,true);
    }}>{onChooseDog?'▧':'Customer Notes'}</button>{!notesPopup&&<span>{summaries[pet.id]||'No grooming instructions yet'}</span>}{tapNotesPopup&&<button type="button" className="gp-btn" aria-label="Today’s Grooming Notes" onClick={event=>showNote(pet.id,event.currentTarget,true)}>▤</button>}<PetCare pet={pet}/>{warnVet&&!pet.veterinarian&&<span role="status">Veterinarian information missing</span>}{indicatorLabel&&<span role="status">{indicatorLabel}</span>}</>:<span>Grooming instructions</span>}
  </div>;
 return <section className="gp-pos-pet-strip" aria-label="Customer pets">
  <div className="gp-pos-pet-row">{!onChooseDog&&(edges.left||edges.right)&&<button type="button" className="gp-btn gp-pet-strip-nav" aria-label="Previous pets" disabled={!edges.left} onClick={()=>scroll.current?.scrollBy({left:-(scroll.current.clientWidth*.75),behavior:'smooth'})}>‹</button>}<div ref={scroll} className="gp-pos-pet-scroll" aria-label="Pet choices" tabIndex={0}>
   {pets.length?pets.map(p=>{const vip=indicators?.[petVipStatus(p).code];return <PetSurface key={p.id} id={p.id} area="tabs"><div className="gp-pos-pet-chip" onContextMenu={onPhoto?e=>{e.preventDefault();e.stopPropagation();setNotePopup(null);onPhoto(p)}:undefined} data-selected={pet?.id===p.id} tabIndex={0} onPointerDown={()=>{setSelected(p.id);setIndicatorLabel('')}} onFocus={()=>{if(pet?.id!==p.id)setIndicatorLabel('');setSelected(p.id)}}>
    <button type="button" className="gp-btn" disabled={disabled||p.active===false} aria-pressed={onChooseDog?pet?.id===p.id:packageIds.includes(p.id)} title={popupPet?.id===p.id?undefined:p.active===false?'Inactive pet':onChooseDog?'Select this dog':'Add or remove this dog’s assigned grooming package'} onFocus={event=>{if(event.currentTarget.matches(':focus-visible'))showNote(p.id,event.currentTarget)}} onBlur={hideHoverNote} onKeyDown={event=>{if(event.key==='Escape'&&notePopup){event.stopPropagation();setNotePopup(null);}}} aria-describedby={popupPet?.id===p.id?tooltipId:undefined} onClick={()=>{setSelected(p.id);if(onChooseDog)onChooseDog(p.id);else onPackage(p.id)}}><span onPointerEnter={event=>{if(event.pointerType==='mouse')showNote(p.id,event.currentTarget)}} onPointerLeave={hideHoverNote}>{p.name}{onChooseDog&&vip?.enabled&&<span className="pmi-pet-vip" title={vip.label} aria-label={vip.label} style={{color:vip.color}}>{vip.symbol} VIP</span>}</span><small>{[p.weightLbs!=null?`${Number(p.weightLbs)} lb`:'',p.breed].filter(Boolean).join(' · ')}</small></button>
    <span className="gp-pet-strip-indicators">{[...(onChooseDog?[]:[petVipStatus(p).code]),
     ...(p.careFlags?.vipConversationAt?['CONVERSATION']:[]),...(!p.veterinarian?['VET']:[]),
     ...(summaries[p.id]?['GROOMING']:[]),...(p.careFlags&&Object.entries(p.careFlags).some(([key,value])=>!key.startsWith('vip')&&value===true)?['HANDLING']:[])
    ].map(key=>{const icon=indicators?.[key];return icon?.enabled?<button key={key} type="button" className="gp-pet-indicator" aria-label={p.name+': '+icon.label} title={icon.label} style={{color:icon.color}} onClick={()=>{setSelected(p.id);onChooseDog?.(p.id);setIndicatorLabel(icon.label)}}>{icon.symbol==='★'?<svg aria-hidden="true" width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="m10 2.5 2.3 4.7 5.2.7-3.8 3.7.9 5.2-4.6-2.5-4.6 2.5.9-5.2-3.8-3.7 5.2-.7z"/></svg>:icon.symbol==='💬'?<svg aria-hidden="true" width="13" height="13" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M17.5 9c0 3.3-3.2 5.8-7.5 5.8H8l-4 2.5v-3.8C2.9 12.4 2.5 11 2.5 9c0-3.3 3.2-5.8 7.5-5.8s7.5 2.5 7.5 5.8Z"/><path d="m7.3 9.2 1.8 1.7 3.5-3.4"/></svg>:<span className={['?','✓','✕'].includes(icon.symbol)?'gp-pet-indicator-circle':undefined}>{icon.symbol}</span>}</button>:null})}</span>
   </div></PetSurface>}):<div className="gp-pos-pet-chip gp-pos-empty-pet"><button type="button" className="gp-btn" disabled><span>Pet name</span><small>Weight · Breed</small></button></div>}
  </div>{!onChooseDog&&(edges.left||edges.right)&&<button type="button" className="gp-btn gp-pet-strip-nav" aria-label="More pets" disabled={!edges.right} onClick={()=>scroll.current?.scrollBy({left:scroll.current.clientWidth*.75,behavior:'smooth'})}>›</button>}</div>
  {onChooseDog&&pet&&<div className="pmi-dog-actions"><strong>{pet.name}</strong>{!includedIds.includes(pet.id)&&<button type="button" className="gp-btn" disabled={disabled} onClick={()=>onInclude(pet,true)}>Add to this visit</button>}<button type="button" className="gp-btn" disabled={disabled} onClick={()=>onPackage(pet.id)}>{bookedPackages?.includes(pet.id)?'Remove package':'Add package'}</button>{instructions}</div>}
  {!onChooseDog&&instructions}

  {popupPet&&notePopup&&createPortal(<div id={tooltipId} ref={popup} onPointerEnter={()=>{if(hideTimer.current)clearTimeout(hideTimer.current)}} onPointerLeave={hideHoverNote} className="gp-pos-grooming-popup" data-tap={notePopup.tapped}
   role={notePopup.tapped?'dialog':'tooltip'} aria-label={notePopup.tapped?popupPet.name+' · '+(notePopup.customer?'Customer Notes':'Today’s Grooming Notes'):undefined} tabIndex={notePopup.tapped?-1:undefined}
   style={{left:notePopup.left,top:notePopup.top,maxHeight:Math.max(60,notePopup.above?notePopup.top-8:window.innerHeight-notePopup.top-8),overflowY:'auto',transform:notePopup.above?'translateY(-100%)':undefined}}>
   <header><strong>{popupPet.name} · {notePopup.customer?'Customer Notes':'Today’s Grooming Notes'}</strong>{notePopup.tapped&&<DismissButton label={notePopup.customer?'Close Customer Notes':'Close Today’s Grooming Notes'} onClick={dismissTappedNote}/>}</header>
   {notePopup.customer?<div style={{whiteSpace:'pre-wrap'}}><section style={{padding:10,background:'#fff9ed',borderBottom:'1px solid #cbd9e5'}}><strong>Customer Permanent Notes</strong><p>{customerNotes||'No permanent customer notes recorded.'}</p></section><section style={{padding:10,background:'#f0f7fa',borderBottom:'1px solid #cbd9e5'}}><strong>{popupPet.name} — Permanent Notes</strong><p>{permanentNotes[popupPet.id]||'No permanent pet notes recorded.'}</p></section><section style={{padding:10,background:'#fff9ed'}}><strong>Warnings</strong><PetCare pet={popupPet}/>{warnVet&&!popupPet.veterinarian&&<p>Veterinarian information missing</p>}{indicatorLabel&&<p>{indicatorLabel}</p>}</section></div>:<div>{summaries[popupPet.id]||'No grooming instructions yet'}</div>}
   {notePopup.tapped&&<button type="button" className="gp-btn" onClick={()=>{setNotePopup(null);onNotes();}}>Open Notes</button>}
  </div>,document.body)}
 </section>;
}

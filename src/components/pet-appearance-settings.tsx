'use client';
import {useState} from 'react';
import {factoryPetAppearance,petAppearance,petColorAreas,type PetColorArea} from '../lib/family-pet-appearance';
export function PetAppearanceSettings({value,onChange}:{value:unknown;onChange:(value:typeof factoryPetAppearance)=>void}){
 const settings=petAppearance(value);
 const [preview,setPreview]=useState<PetColorArea>('tabs');
 return <fieldset className="gp-workflow-section gp-pet-appearance-settings"><legend>Family pet colors</legend>
 <p>Choose the four repeating colors for each family. Select a view to preview how its pet colors look.</p>
 <div className="gp-pet-palette">{settings.colors.map((color,i)=>{
  const update=(event:React.SyntheticEvent<HTMLInputElement>)=>{
   const next=event.currentTarget.value;
   if(next!==color)onChange({...settings,colors:settings.colors.map((c,j)=>i===j?next:c)});
  };
  return <label key={i}>Pet {i+1}
   <input type="color" value={color} onInput={update} onChange={e=>{if(e.nativeEvent.type!=='input')update(e)}}/>
  </label>;
 })}</div>
 <div className="gp-pet-area-options">{(Object.keys(petColorAreas) as PetColorArea[]).map(area=><label key={area}>
 <input type="checkbox" checked={settings.areas[area]} onChange={e=>{setPreview(area);onChange({...settings,areas:{...settings.areas,[area]:e.target.checked}})}}/>{petColorAreas[area]}</label>)}</div>
 <label>Preview <select value={preview} onChange={e=>setPreview(e.target.value as PetColorArea)}>{(Object.keys(petColorAreas) as PetColorArea[]).map(key=><option key={key} value={key}>{petColorAreas[key]}</option>)}</select></label>
 <div className="gp-pet-preview" data-view={preview} aria-label="Family color preview">{['Ajax','Cash','Penny','Tilly'].map((name,i)=>{
 const color=settings.areas[preview]?settings.colors[i]:undefined;
 const badge=['calendar','history','other'].includes(preview);
 return <div key={name} style={{background:badge&&preview!=='other'?'#dce8ef':badge?undefined:color||(preview==='items'?(i%2?'#f2f7ed':'#eef5fb'):'white')}}><strong style={{background:badge?color:undefined}}>{name}</strong>
 {preview==='notes'?' · Body · Ears · Tail':preview==='items'?' · Bath':preview==='vip'?' · VIP eligibility':preview==='profiles'?' · Edit pet':preview==='history'?' · Previous visit':preview==='calendar'?' · 9:00 AM':''}</div>
 })}</div><button type="button" className="gp-btn" onClick={()=>onChange(petAppearance(null))}>Restore factory pet colors and choices</button>
 </fieldset>
}

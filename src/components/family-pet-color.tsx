'use client';
import {deviceFetch} from '../lib/offline-device';
import {employeeFetch} from '../lib/employee-fetch';
import {cloneElement,type ReactElement,type CSSProperties,createContext,useContext,useEffect,useMemo,useState,type ReactNode} from 'react';
import {factoryPetAppearance,petAppearance,type PetColorArea} from '../lib/family-pet-appearance';
const Appearance=createContext(factoryPetAppearance);
export function usePetAppearance(){return useContext(Appearance)}
function familyColors(){
 const slots=new Map<string,number>(),pending=new Set<string>(),loading=new Set<string>(),listeners=new Set<()=>void>();
 let timer:ReturnType<typeof setTimeout>|undefined;
 async function flush(){
  timer=undefined;
  const ids=Array.from(pending).slice(0,100);
  for(const id of ids){pending.delete(id);loading.add(id)}
  if(pending.size)timer=setTimeout(flush,25);
  try{
   const params=new URLSearchParams(ids.map(id=>['id',id]));
   const response=await deviceFetch('/api/pets/colors?'+params);
   if(!response.ok)return;
   const result=await response.json();
   for(const [id,value] of Object.entries(result.colors||{}))if(typeof value==='number')slots.set(id,value);
   listeners.forEach(fn=>fn());
  }catch{}finally{ids.forEach(id=>loading.delete(id))}
 }
 return {slots,watch(id:string,fn:()=>void){
  listeners.add(fn);
  if(!slots.has(id)&&!loading.has(id)){pending.add(id);if(!timer)timer=setTimeout(flush,25)}
  return ()=>{listeners.delete(fn)};
 }};
}
const Context=createContext<ReturnType<typeof familyColors>|null>(null);
export function FamilyPetColors({scope,children}:{scope:string;children:ReactNode}){
 const store=useMemo(familyColors,[scope]);
 const [appearance,setAppearance]=useState(factoryPetAppearance);
 useEffect(()=>{
  let sequence=0;
  async function refresh(){
   const version=++sequence;
   try{const r=await employeeFetch('/api/workflow-settings');if(!r.ok)return;
    const d=await r.json();if(version===sequence)setAppearance(petAppearance(d.businessSettings?.petAppearance));
   }catch{}
  }
  void refresh();window.addEventListener('groompro:appearance-changed',refresh);
  return ()=>{sequence++;window.removeEventListener('groompro:appearance-changed',refresh)};
 },[scope]);
 return <Appearance.Provider value={appearance}><Context.Provider value={store}>{children}</Context.Provider></Appearance.Provider>
}
function usePetColor(id:string|undefined,area:PetColorArea){
 const appearance=usePetAppearance();
 if(!appearance.areas[area])id=undefined;
 const store=useContext(Context),[,refresh]=useState(0);
 useEffect(()=>{if(store&&id)return store.watch(id,()=>refresh(v=>v+1))},[store,id]);
 const slot=id?store?.slots.get(id):undefined;
 return slot===undefined?undefined:appearance.colors[slot];
}
export function PetSurface({id,area,variable,children}:{id?:string;area:PetColorArea;variable?:string;children:ReactElement<{style?:CSSProperties}>}){
 const color=usePetColor(id,area);
 return color?cloneElement(children,{style:{...children.props.style,...(variable?{[variable]:color}:{backgroundColor:color,'--gp-family-surface':color})} as CSSProperties}):children;
}
export function PetTint({id,area='other',children}:{id?:string;area?:PetColorArea;children:ReactNode}){
 const color=usePetColor(id,area);
 if(!color)return <>{children}</>;
 return <span className="gp-family-pet-tint" style={{backgroundColor:color,color:'#172b3a',borderRadius:4,paddingInline:4}}>{children}</span>
}

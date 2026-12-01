'use client';
import {deviceFetch} from '../lib/offline-device';
import {createContext,useContext,useEffect,useMemo,useState,type ReactNode} from 'react';
const palette=['#e6f3e8','#e5effa','#eee8f7','#f8e8ef'];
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
 return <Context.Provider value={store}>{children}</Context.Provider>
}
export function PetTint({id,children}:{id?:string;children:ReactNode}){
 const store=useContext(Context),[,refresh]=useState(0);
 useEffect(()=>{if(store&&id)return store.watch(id,()=>refresh(v=>v+1))},[store,id]);
 const slot=id?store?.slots.get(id):undefined;
 return <span className="gp-family-pet-tint" style={slot===undefined?undefined:{backgroundColor:palette[slot],color:'#172b3a',borderRadius:4,paddingInline:4}}>{children}</span>
}

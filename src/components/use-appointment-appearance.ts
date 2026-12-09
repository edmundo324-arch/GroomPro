'use client';
import {useEffect} from 'react';
import {employeeFetch} from '../lib/employee-fetch';

export function useAppointmentAppearance(apply:(settings:any)=>void,enabled=true,scope=''){
 useEffect(()=>{
  if(!enabled)return;
  let revision=0;
  async function refresh(){
   const version=++revision;
   try{
    const response=await employeeFetch('/api/workflow-settings');
    if(!response.ok)return;
    const data=await response.json();
    if(revision===version&&data.settings)apply(data.settings);
   }catch{/* Keep the last loaded appearance during connection changes. */}
  }
  function changed(event:Event){
   const url=(event as CustomEvent).detail?.url;
   if(url?.startsWith('/api/workflow-settings')||url?.startsWith('/api/appearance'))void refresh();
  }
  void refresh();
  window.addEventListener('online',refresh);
  window.addEventListener('focus',refresh);
  window.addEventListener('groompro:data-changed',changed);
  window.addEventListener('groompro:appearance-changed',refresh);
  return ()=>{
   ++revision;
   window.removeEventListener('online',refresh);
   window.removeEventListener('focus',refresh);
   window.removeEventListener('groompro:data-changed',changed);
   window.removeEventListener('groompro:appearance-changed',refresh);
  };
 },[apply,enabled,scope]);
}

'use client';
import {useEffect} from 'react';
import {employeeFetch} from '../lib/employee-fetch';

export function useAppointmentAppearance(apply:(settings:any)=>void,enabled=true){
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
  void refresh();
  window.addEventListener('groompro:appearance-changed',refresh);
  return ()=>{++revision;window.removeEventListener('groompro:appearance-changed',refresh)};
 },[apply,enabled]);
}

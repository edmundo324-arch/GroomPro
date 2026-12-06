"use client";
import {useEffect,useState} from 'react';

// Report only visible editors with unsaved work. A quiet or disconnected tab expires.
export function useCustomerEditors(id:string|undefined,visible:boolean,dirty:boolean){
 const [editors,setEditors]=useState<string[]|null>(null);
 useEffect(()=>{
  setEditors(null);
  if(!visible||!id)return;
  const url='/api/customers/'+encodeURIComponent(id)+'/edit-presence?view='+crypto.randomUUID();
  let live=true,active=false,chain=Promise.resolve();
  function update(){
   chain=chain.then(async()=>{
    if(!live)return;
    const shown=document.visibilityState==='visible';
    const method=shown?(dirty?'POST':'GET'):'DELETE';
    if(method==='DELETE'&&!active)return;
    active=method==='POST';
    try{
     const response=await fetch(url,{method,cache:'no-store'});
     const names=response.ok&&shown?(await response.json()).employees:null;
     if(live)setEditors(Array.isArray(names)?names:null);
    }catch{if(live)setEditors(null)}
   });
  }
  update();const timer=setInterval(update,15000);
  document.addEventListener('visibilitychange',update);
  return()=>{live=false;clearInterval(timer);document.removeEventListener('visibilitychange',update);void chain.then(()=>{if(active)return fetch(url,{method:'DELETE',keepalive:true}).catch(()=>{})})};
 },[id,visible,dirty]);
 return editors;
}

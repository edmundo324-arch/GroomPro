'use client';
// WHITEBOARD DAILY QUOTE STARTS HERE
import {useEffect,useState} from 'react';
import {boardDefaults,quoteForDate} from '../lib/board-display';
export function BoardQuote({settings,scope,zone,visible}:{settings:typeof boardDefaults;scope?:{tenantId:string;locationId:string};zone?:string;visible:boolean}){
 const [date,setDate]=useState('');const quote=quoteForDate(settings,date);
 useEffect(()=>{if(!visible)return;const formatter=new Intl.DateTimeFormat('en-CA',{timeZone:zone});const tick=()=>setDate(formatter.format(new Date()));tick();const timer=setInterval(tick,30000);return()=>clearInterval(timer)},[zone,visible]);
 useEffect(()=>{
  if(!quote||!date||!scope||!visible)return;
  const key='pmi-quote:'+scope.tenantId+':'+scope.locationId+':',entry=key+date+':'+quote;
  let busy=false;
  async function stamp(){
   if(document.hidden||busy)return;
   busy=true;
   try{
    if(!localStorage.getItem(entry))localStorage.setItem(entry,JSON.stringify({date,quote}));
    if(!navigator.onLine)return;
    for(const k of Object.keys(localStorage).filter(k=>k.startsWith(key))){
     const raw=localStorage.getItem(k);if(!raw||raw==='seen'){if(raw==='seen'&&k!==entry)localStorage.removeItem(k);continue}
     const r=await fetch('/api/whiteboard/quotes?locationId='+encodeURIComponent(scope!.locationId),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...scope,...JSON.parse(raw)})});
     if(r.ok)localStorage.setItem(k,'seen');else break;
    }
   }catch{}finally{busy=false}
  }
  void stamp();const timer=setInterval(stamp,60000);window.addEventListener('online',stamp);document.addEventListener('visibilitychange',stamp);
  return()=>{clearInterval(timer);window.removeEventListener('online',stamp);document.removeEventListener('visibilitychange',stamp)}
 },[scope?.tenantId,scope?.locationId,quote,date,visible]);
 return <div style={{fontWeight:800,overflowWrap:'anywhere'}}>{quote}</div>;
}
// WHITEBOARD DAILY QUOTE ENDS HERE

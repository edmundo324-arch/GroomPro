'use client';
import {useEffect,useState,type ReactNode} from 'react';
import {pinLocked as pinIsLocked,preparedShiftScopes,recheckPreparedPins,localShiftExpired,recordShiftActivity,clearShift,finishCloudSignOut,guardShiftRequests,lockedForPin,localPinSession,resumeOnline} from '../lib/offline-pin-device';
import {requestEmployeePin} from '../lib/employee-fetch';
import {syncOffline} from '../lib/offline-device';
import {ActionPin} from './action-pin';

export function OfflineShiftGate({children}:{children:ReactNode}){
 const [view,setView]=useState<{locked:boolean;generation:number}|null>(null);
 useEffect(()=>{
   const restore=guardShiftRequests();
   const update=()=>setView(old=>({locked:lockedForPin(),generation:(old?.generation||0)+1}));
   const storage=(event:StorageEvent)=>{if(event.key==='pmi-employee-locked'||event.key==='pmi-pin-transition')location.reload()};
   let busy=false,checkedAt=0;
   const interrupted=()=>{checkedAt=0};
   const reconnect=async()=>{
     if(localShiftExpired()){clearShift();update()}
     if(busy || !navigator.onLine)return;
     busy=true;
     try{
       if(Date.now()-checkedAt>300000){await recheckPreparedPins();checkedAt=Date.now()}
       if(lockedForPin())await finishCloudSignOut();
       if(lockedForPin() || localPinSession())await syncOffline();
       if(localPinSession() && await resumeOnline())location.reload();
     }catch{}finally{busy=false}
   };
   const activity=(e:Event)=>{if(e.isTrusted){if(localShiftExpired()){clearShift();update()}else recordShiftActivity()}};
   const events=['pointerdown','keydown','input','wheel','touchstart'];
   for(const name of events)document.addEventListener(name,activity,true);
   void (async()=>{if(!navigator.onLine&&!pinIsLocked()&&(await preparedShiftScopes()).length)clearShift();update();void reconnect()})().catch(update);
   window.addEventListener('offline',interrupted);
   const timer=setInterval(reconnect,15000);
   window.addEventListener('online',reconnect);window.addEventListener('storage',storage);window.addEventListener('pmi:shift-changed',update);
   return ()=>{window.removeEventListener('offline',interrupted);for(const name of events)document.removeEventListener(name,activity,true);restore();clearInterval(timer);window.removeEventListener('online',reconnect);window.removeEventListener('storage',storage);window.removeEventListener('pmi:shift-changed',update)};
 },[]);
 if(!view)return null;
 if(view.locked)return <main><h1>Employee sign-in</h1><button className="gp-btn primary" onClick={()=>void requestEmployeePin('SIGN_IN')}>Sign in with PIN</button><ActionPin onSignedIn={()=>{}}/></main>;
 return <div key={view.generation} style={{display:'contents'}}>{children}</div>;
}

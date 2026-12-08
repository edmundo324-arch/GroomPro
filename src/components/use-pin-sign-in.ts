"use client";
import {useEffect,useRef,useState} from 'react';
import {responseObject} from '../lib/response-object';

export function usePinSignIn(open:boolean,onSignedIn:(result:any)=>void, options?:{platformOnly?:boolean;mode?:string;requestHash?:string;onDeviceRequired?:()=>void}){
 const [pin,setPin]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const attempted=useRef('');
 const callback=useRef(onSignedIn),current=useRef(pin),visible=useRef(open),inFlight=useRef(false);
 callback.current=onSignedIn;current.current=pin;visible.current=open;
 useEffect(()=>{if(open){setPin('');setError('');setNotice('');attempted.current=''}},[open]);
 async function submit(automatic=false){
  const value=current.current;if(inFlight.current)return;
  if(!/^\d{3,10}$/.test(value)){if(!automatic)setError('Enter your 3 to 10 digit PIN.');return}
  if(automatic&&attempted.current===value)return;attempted.current=value;
  inFlight.current=true;setBusy(true);setNotice('');if(!automatic)setError('');
  try{
   let response:Response;
   const auth=await import('../lib/offline-pin-device');
   const ordinary=!options?.platformOnly && (!options?.mode || ['SIGN_IN','SWITCH'].includes(options.mode)) && !window.location?.pathname?.startsWith('/platform');
   const local=async()=>{
     if(!ordinary)throw Error('Reconnect to verify this protected action.');
     if(automatic){setNotice('Press Continue to sign in offline.');return}
     await auth.unlockPin(value);
     window.dispatchEvent(new Event('pmi:shift-changed'));
     callback.current({employee:(await (await import('../lib/offline-device')).offlineBootstrap())?.employee});
   };
   if(navigator.onLine===false){await local();return}
   try{if(auth.pinLocked())await auth.finishCloudSignOut();response=await auth.shiftFetch('/api/employee/session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({pin:value,automatic,prepareOfflinePin:ordinary,...options})})}
   catch{await local();return}
   if(response.status>=500 && ordinary && (await auth.preparedShiftScopes()).length){await local();return}
   const result=await responseObject(response,'PoodleMeIn did not return a completed sign-in response. Wait a moment, then press Continue again.');
   if(current.current!==value||!visible.current)return;
   if(result.pending){setNotice(result.message||'Press Continue to verify this PIN.');return}
   if(result.deviceVerificationRequired){options?.onDeviceRequired?.();setPin('');return}
   if(!response.ok){setError(result.error||'PIN not recognized.');return}
   if(result.employee){
     if(result.offlinePin)await auth.enrollPin(value,result.offlinePin).catch(()=>{});
     if(auth.pinLocked()){auth.onlineShift();window.dispatchEvent(new Event('pmi:shift-changed'))}
   }
   if(result.employee)window.dispatchEvent(new CustomEvent('groompro:identity-changed'));
   if(result.employee||result.approval){setPin('');setError('');try{callback.current(result)}catch{setError('Your PIN was accepted, but this screen could not finish opening. Refresh PoodleMeIn to continue.')}}
   else setError('PoodleMeIn did not return a completed sign-in response. Wait a moment, then press Continue again.');
  }catch(error){if(current.current===value&&visible.current)setError(error instanceof Error?error.message:'PoodleMeIn could not be reached. Press Continue to try again.')}
  finally{inFlight.current=false;setBusy(false)}
 }
 useEffect(()=>{if(!open||pin.length<3||options?.mode==='APPROVAL')return;const timer=setTimeout(()=>void submit(true),650);return()=>clearTimeout(timer)},[open,pin,busy,options?.mode]);
 return {pin,setPin,error,setError,notice,busy,submit};
}

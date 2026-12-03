'use client';
import {useRef,useState} from 'react';
import {employeeFetch} from '../lib/employee-fetch';
import {CustomerPortal} from './customer-portal';

export function CustomerPortalSupport({customerId}:{customerId:string}){
 const dialog=useRef<HTMLDialogElement>(null);
 const [data,setData]=useState<any>(),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 async function run(action:'preview'|'reset'){
  if(busy)return;
  if(action==='reset'&&!window.confirm('End this customer’s portal sessions and invalidate their current sign-in code?'))return;
  if(action==='preview'){dialog.current?.showModal();setData(undefined)}
  setBusy(true);setMessage('');
  try{
   const response=await employeeFetch('/api/customer-portal/support',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({customerId,action})});
   const result=await response.json();
   if(!response.ok)throw Error(result.error||'Could not open customer access.');
   if(action==='preview')setData(result);
   else setMessage('Login reset. The customer can sign in with their main mobile number and request a fresh text code.');
  }catch(error){setMessage(error instanceof Error?error.message:'Portal support is unavailable.')}
  finally{setBusy(false)}
 }
 return <><button type="button" className="gp-btn" onClick={()=>void run('preview')}>View customer portal</button>
 <dialog ref={dialog} aria-label="Customer portal preview" style={{width:'min(960px,94vw)',maxHeight:'90vh',overflow:'auto'}}>
 <header style={{position:'sticky',top:0,background:'white',zIndex:1,display:'flex',alignItems:'center',gap:8}}><strong>Customer view · read-only</strong>
 {data?.manage&&<button type="button" disabled={busy} onClick={()=>void run('reset')}>Reset customer login</button>}
 <button type="button" style={{marginLeft:'auto'}} aria-label="Close customer view" onClick={()=>dialog.current?.close()}>×</button></header>
 <p role="status">{message||(busy?'Loading…':'')}</p>{data&&<CustomerPortal tenant={data.tenant} location={data.location} preview={data.view}/>}
 </dialog></>;
}

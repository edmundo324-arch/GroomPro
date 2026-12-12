"use client";
import {helpfulError} from '../lib/human-communication';
import {useEffect,useRef,useState} from 'react';
import {usePinSignIn} from './use-pin-sign-in';
import {DeviceAuthorization} from './device-authorization';
import {PinRequest} from '../lib/employee-fetch';
export function ActionPin({onSignedIn}:{onSignedIn:(employee:any)=>void}){
 const [deviceRequired,setDeviceRequired]=useState(false),[platformSignIn,setPlatformSignIn]=useState(true),[explicitPlatform,setExplicitPlatform]=useState(false);
 const [request,setRequest]=useState<PinRequest|null>(null);
 const queue=useRef<PinRequest[]>([]),active=useRef<PinRequest|null>(null),previous=useRef<HTMLElement|null>(null),dialog=useRef<HTMLDivElement>(null);
 function next(){const r=queue.current.shift()||null;active.current=r;setPlatformSignIn(true);setExplicitPlatform(false);setRequest(r)}
 function finish(result:false|{approval?:string}){const current=active.current;active.current=null;setRequest(null);current?.complete(result);previous.current?.focus();if(queue.current.length)setTimeout(next,0)}
 const {pin,setPin,error,setError,notice,busy,submit}=usePinSignIn(!!request&&(!deviceRequired||platformSignIn),result=>{if(result.employee)onSignedIn(result.employee);finish(result.approval?{approval:result.approval}:{});},{platformOnly:explicitPlatform&&request?.mode!=='APPROVAL',mode:request?.mode,requestHash:request?.requestHash,onDeviceRequired:()=>{setDeviceRequired(true);setPlatformSignIn(false)}});
 useEffect(()=>{const listener=(event:Event)=>{queue.current.push((event as CustomEvent<PinRequest>).detail);if(!active.current){previous.current=document.activeElement as HTMLElement;next()}};window.addEventListener('groompro:request-pin',listener);return()=>{window.removeEventListener('groompro:request-pin',listener);active.current?.complete(false);queue.current.splice(0).forEach(r=>r.complete(false))}},[]);
 useEffect(()=>{if(!request)return;let cancelled=false;fetch('/api/device-authorization',{cache:'no-store'}).then(r=>r.json()).then(d=>{if(!cancelled)setDeviceRequired(d.approved!==true&&d.platformAccess!==true)}).catch(()=>{});return()=>{cancelled=true}},[request]);
 if(!request)return null;
 const title=deviceRequired&&!platformSignIn?'Verify this device':request.mode==='APPROVAL'?'Manager approval':explicitPlatform?'Platform Owner / Developer PIN':request.mode==='SWITCH'?'Switch employee':'Employee PIN';
 return <div className="gp-modal-backdrop gp-action-pin" style={{zIndex:10000}} onKeyDown={e=>{if(e.key==='Escape'&&!busy)finish(false);if(e.key==='Tab'){const items=dialog.current?.querySelectorAll<HTMLElement>('input,button:not(:disabled)');if(!items?.length)return;const first=items[0],last=items[items.length-1];if(e.shiftKey&&(document.activeElement===first||document.activeElement===dialog.current)){e.preventDefault();last.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}}}}><div ref={dialog} tabIndex={-1} className="gp-pin-window" role="dialog" aria-modal="true" aria-labelledby="action-pin-title"><h2 id="action-pin-title">{title}</h2>{deviceRequired&&!platformSignIn?<DeviceAuthorization onPlatformSignIn={()=>{setExplicitPlatform(true);setPlatformSignIn(true)}} onClose={()=>finish(false)}/>:<><p>{request.mode==='APPROVAL'?'Enter a manager PIN to approve this action. Your employee session stays the same.':explicitPlatform?'Enter your Platform Owner or Developer PIN.':'Enter your 3–10 character PIN.'}</p><form onSubmit={e=>{e.preventDefault();void submit()}}><input aria-label="Employee PIN" autoFocus autoComplete="off" type="password" inputMode="text" autoCapitalize="none" spellCheck={false} maxLength={10} className="gp-search-input" value={pin} onChange={e=>{setPin(e.target.value);setError('')}}/>{notice&&<p role="status">{notice}</p>}{error&&<p role="alert" className="gp-form-error">{helpfulError(error)}</p>}<div className="gp-modal-actions"><button type="button" className="gp-btn" disabled={busy} onClick={()=>finish(false)}>Cancel</button><button className="gp-btn primary" disabled={busy}>{busy?'Verifying…':'Continue'}</button></div></form>{request?.mode==='SWITCH'&&<button type="button" className="gp-btn" onClick={async()=>{
 const auth=await import('../lib/offline-pin-device');
 auth.clearShift();
 await (await import('../lib/offline-device')).stopOfflineAccess();
 finish(false);
 window.dispatchEvent(new Event('pmi:shift-changed'));
 if(navigator.onLine)void auth.finishCloudSignOut().catch(()=>{});
 }}>Sign out</button>}{!explicitPlatform&&<button type="button" className="gp-btn" onClick={()=>{setExplicitPlatform(true);setPin('');setError('')}}>Platform Owner / Developer Sign-In</button>}{explicitPlatform&&<button type="button" className="gp-btn" onClick={()=>{setExplicitPlatform(false);setPin('');setError('')}}>Employee Sign-In</button>}{deviceRequired&&platformSignIn&&<button type="button" className="gp-btn" onClick={()=>setPlatformSignIn(false)}>Verify owner email for employee access</button>}</>}</div></div>;
}

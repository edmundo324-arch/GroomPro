import {deviceRead,deviceUpdate,deviceSnapshotTime} from './offline-device-store';
import {offlineScopeKey,type OfflineCommand,type OfflineScope} from './offline-actions';
import {shiftMaterial,type ShiftGrant} from './offline-pin-proof';

type Credential={grant:ShiftGrant;key:string};
type Entry={grant:ShiftGrant;salt:Uint8Array<ArrayBuffer>;iv:Uint8Array<ArrayBuffer>;cipher:ArrayBuffer};
const roster='offline-pin-roster-v1', lock='pmi-employee-locked', shop='pmi-pin-shop';
let current:Credential|undefined;
let unlocked=false;
let lastUse=0;
let closing:Promise<void>|undefined;
const utf=()=>new TextEncoder();
const hex=(bytes:ArrayBuffer)=>Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
const fromHex=(s:string)=>Uint8Array.from(s.match(/../g)||[],n=>parseInt(n,16));
export const pinLocked=()=>typeof localStorage!=='undefined' && localStorage.getItem(lock)==='yes';
export const localPinSession=()=>pinLocked()&&unlocked;
export function localShiftExpired(){
 return localPinSession() && !!current && (Date.now()>=current.grant.expires || Date.now()-lastUse>=current.grant.idleMinutes*60000);
}
export function recordShiftActivity(){if(localPinSession()&&!localShiftExpired())lastUse=Date.now()}
export async function finishCloudSignOut(){
 if(!localStorage.getItem('pmi-pending-signout'))return;
 if(!closing)closing=(async()=>{
   const response=await shiftFetch('/api/employee/session',{method:'DELETE',signal:AbortSignal.timeout(6000)});
   if(response.ok)localStorage.removeItem('pmi-pending-signout');
   else throw Error('Sign-out is waiting for the server.');
 })().finally(()=>{closing=undefined});
 return closing;
}
export function noteShop(tenantId:string,locationId:string){
 if(localStorage.getItem(shop)!==JSON.stringify([tenantId,locationId])){
   current=undefined;localStorage.setItem(shop,JSON.stringify([tenantId,locationId]));
 }
}
export const lockedForPin=()=>pinLocked()&&!unlocked;
let transport:typeof fetch|undefined;
export function shiftFetch(input:RequestInfo|URL,init?:RequestInit){return (transport||fetch)(input,init)}
// While a different employee owns the local screen, never fall back to the previous cloud cookie.
export function guardShiftRequests(){
 const original=window.fetch;
 transport=original.bind(window);
 window.fetch=function(input,init){
   const url=new URL(input instanceof Request?input.url:String(input),location.href);
   if(pinLocked()&&url.origin===location.origin&&url.pathname.startsWith('/api/'))return Promise.reject(Error('Local employee session'));
   return original.call(window,input,init);
 };
 return ()=>{window.fetch=original};
}
function sameShop(g:OfflineScope){return JSON.stringify([g.tenantId,g.locationId])===localStorage.getItem(shop)}
async function wrapKey(pin:string,salt:Uint8Array<ArrayBuffer>){
 let pepper=await deviceRead<CryptoKey>('offline-pin-device-key');
 if(!pepper){
   const fresh=await crypto.subtle.generateKey({name:'HMAC',hash:'SHA-256'},false,['sign']);
   pepper=await deviceUpdate<CryptoKey>('offline-pin-device-key',old=>old||fresh);
 }
 const material=await crypto.subtle.sign('HMAC',pepper!,utf().encode(pin));
 const base=await crypto.subtle.importKey('raw',material,'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:310000},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
async function rememberSigner(c:Credential){
 const key=await crypto.subtle.importKey('raw',fromHex(c.key),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 await deviceUpdate('offline-shift-signer',()=>({grant:c.grant,key}));
}
export async function enrollPin(pin:string,credential:Credential){
 const g=credential.grant,salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
 const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:utf().encode(JSON.stringify(g))},await wrapKey(pin,salt),fromHex(credential.key));
 await deviceUpdate<Entry[]>(roster,rows=>[...(rows||[]).filter(row=>row.grant.expires>Date.now()&&offlineScopeKey(row.grant)!==offlineScopeKey(g)),{grant:g,salt,iv,cipher}]);
 localStorage.setItem(shop,JSON.stringify([g.tenantId,g.locationId]));current=credential;await rememberSigner(credential);
}
export async function unlockPin(pin:string){
 const tries='offline-pin-retries';
 const attempt=await deviceUpdate<{count:number;until:number}>(tries,old=>{
   if(old&&old.until>Date.now())return old;
   const count=(old?.count||0)+1;
   return count>5?{count:0,until:Date.now()+60000}:{count,until:0};
 });
 if(attempt!.until>Date.now())throw Error('Too many PIN attempts. Wait a minute and try again.');
 const rows=(await deviceRead<Entry[]>(roster)||[]).filter(e=>sameShop(e.grant)&&e.grant.expires>Date.now());
 let match:Credential|undefined;
 for(const e of rows){
   const key=await wrapKey(pin,e.salt);
   let bytes:ArrayBuffer;
   try{bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:e.iv,additionalData:utf().encode(JSON.stringify(e.grant))},key,e.cipher)}catch{continue}
   if(match)throw Error('Two employees have this PIN. Reconnect and ask a manager to assign unique PINs.');
   match={grant:e.grant,key:hex(bytes)};
 }
 if(!match||!await deviceSnapshotTime(match.grant))throw Error('PIN unavailable here. Each employee must first sign in online on this PC and wait for Ready offline.');
 await deviceUpdate(tries,()=>undefined);
 await rememberSigner(match);
 await (await import('./offline-device')).activateLocalEmployee(match.grant);
 localStorage.setItem(lock,'yes');localStorage.setItem('pmi-pin-transition',crypto.randomUUID());current=match;unlocked=true;lastUse=Date.now();
 return match.grant;
}
export function clearShift(){localStorage.setItem('pmi-pending-signout','yes');void deviceUpdate('offline-shift-signer',()=>undefined);unlocked=false;current=undefined;localStorage.setItem(lock,'yes');localStorage.setItem('pmi-pin-transition',crypto.randomUUID())}
export function onlineShift(){unlocked=false;localStorage.removeItem(lock)}
export async function resumeOnline(){
 if(!localPinSession()||!current)return false;
 if(current.grant.expires<=Date.now()){clearShift();location.reload();return false}
 const c=current;
 await finishCloudSignOut();
 if(current!==c)return false;
 const res=await shiftFetch('/api/employee/session?locationId='+encodeURIComponent(c.grant.locationId),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({mode:'RESUME_OFFLINE',...c})});
 if(current!==c)return false;
 if(res.ok && (await res.json()).employee?.id===c.grant.employeeId){onlineShift();return true}
 if([401,403].includes(res.status)){clearShift();location.reload()}
 return false;
}
export async function signChange(c:OfflineCommand){
 if(typeof localStorage==='undefined'||!localStorage.getItem(shop)||lockedForPin())return;
 const signer=await deviceRead<{grant:ShiftGrant;key:CryptoKey}>('offline-shift-signer');
 if(!signer||signer.grant.expires<=Date.now()||!sameShop(signer.grant)||offlineScopeKey(c)!==offlineScopeKey(signer.grant))return;
 const {grant,key:k}=signer,url=new URL(c.url,location.origin);if(!url.searchParams.has('locationId'))url.searchParams.set('locationId',c.locationId);
 const base=c.version??null;
 const signature=hex(await crypto.subtle.sign('HMAC',k,utf().encode(shiftMaterial(grant,c.id,c.method,url.pathname+url.search,c.body,c.createdAt,base,c.follows))));
 return {grant,signature,base,follows:c.follows};
}
export async function preparedShiftScopes(){
 if(typeof localStorage==='undefined'||!localStorage.getItem(shop))return [];
 return (await deviceRead<Entry[]>(roster)||[]).filter(e=>sameShop(e.grant)).map(e=>e.grant);
}

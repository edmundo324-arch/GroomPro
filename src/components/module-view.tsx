"use client";
// MODULE NAVIGATION AND REFRESH STARTS HERE
import {useVisualRoot} from './visual-layout-studio';
import {createContext,useContext,useLayoutEffect,useRef,useEffect,useState} from 'react';
const VisibleModule=createContext(true);
export const useModuleVisible=()=>useContext(VisibleModule);
// Nested retained sections use the same visibility contract without changing page scroll.
export function RetainedSection({active,visited,children}:{active:boolean;visited:boolean;children:React.ReactNode}){
 const parentVisible=useModuleVisible();
 return visited?<VisibleModule.Provider value={parentVisible&&active}>{children}</VisibleModule.Provider>:null;
}
const compactModules = new Set(["Tickets", "Customers", "Pets", "Services", "Products", "Packages", "VIP Memberships", "Inventory", "Reports", "Settings", "Messaging"]);
export function ModuleView({active,children,name=''}:{active:boolean;children:React.ReactNode;name?:string}){
 const visualRoot=useRef<HTMLDivElement>(null);useVisualRoot(visualRoot,name,active);
 const visited=useRef(active),scroll=useRef({x:0,y:0});if(active)visited.current=true;
 useLayoutEffect(()=>{if(!active)return;window.scrollTo(scroll.current.x,scroll.current.y);const remember=()=>{scroll.current={x:window.scrollX,y:window.scrollY}};window.addEventListener('scroll',remember,{passive:true});return()=>window.removeEventListener('scroll',remember)},[active]);
 return visited.current?<VisibleModule.Provider value={active}><div className={compactModules.has(name) ? "gp-compact-workspace" : undefined} data-module-name={name} ref={visualRoot} hidden={!active} style={active?{display:'contents'}:{display:'none'}}>{children}</div></VisibleModule.Provider>:null;
}

// A denied or failed first read is not a snapshot. Retry only on a later visit,
// never in a loop while a staff member is dismissing an approval prompt.
export function useRetryOnReturn(failed:boolean){
 const visible=useModuleVisible(),previous=useRef(visible);
 const [attempt,setAttempt]=useState(0);
 useEffect(()=>{
  if(visible&&!previous.current&&failed)setAttempt(n=>n+1);
  previous.current=visible;
 },[visible,failed]);
 return attempt;
}

// Visibility controls subscriptions, never the identity of a read. Keep the last
// committed revision while hidden and collapse invalidations into one on return.
export function useModuleRefresh(paths:string[]){
 const visible=useModuleVisible(),[revision,setRevision]=useState(0),pathKey=paths.join('|');
 const dirty=useRef(false);
 useEffect(()=>{
  const invalidate=()=>{dirty.current=true};
  const paths=pathKey.split('|').filter(Boolean);
  const refresh=()=>{dirty.current=false;setRevision(v=>v+1)};
  const mark=visible?refresh:invalidate;
  if(visible&&dirty.current)refresh();
  const changed=(event:Event)=>{
   const url=(event as CustomEvent).detail?.url||'';
   if(paths.some(path=>url.startsWith(path)))mark();
  };
  if(visible)window.addEventListener('focus',refresh);
  window.addEventListener('groompro:integration-changed',mark);
  window.addEventListener('groompro:data-changed',changed);
  return ()=>{
   window.removeEventListener('focus',refresh);
   window.removeEventListener('groompro:integration-changed',mark);
   window.removeEventListener('groompro:data-changed',changed);
  };
 },[visible,pathKey]);
 return {visible,revision};
}
// MODULE NAVIGATION AND REFRESH ENDS HERE

"use client";
import {useEffect,useState,useRef} from "react";
import {dragWindow} from "../lib/window-geometry";
import {useWindowRecovery} from "./window-recovery";
export function MovablePreview({title,children,fullPopup=false}:{title:string;children:React.ReactNode;fullPopup?:boolean}){
 const [expanded,setExpanded]=useState(false),[position,setPosition]=useState<{x:number;y:number}|null>(null),ref=useRef<HTMLDivElement>(null),drag=useRef<{x:number;y:number;left:number;top:number}|null>(null);
 const move=(left:number,top:number)=>{const r=ref.current!.getBoundingClientRect(),g=dragWindow({left,top,width:r.width,height:r.height},document.documentElement.clientWidth,window.innerHeight);setPosition({x:g.left,y:g.top})};
 useEffect(()=>{window.dispatchEvent(new Event("groompro:windows-changed"))},[position,expanded]);
 useWindowRecovery(ref,()=>{setPosition(null);setExpanded(false)});
 return <aside className={'gp-preview-anchor'+(fullPopup?' gp-full-popup-anchor':'')}><div ref={ref} data-floating-recoverable={position||expanded?true:undefined} className={'gp-movable-preview'+(fullPopup?' gp-full-popup-preview':'')+(expanded?' gp-preview-expanded':'')} style={position?{position:'fixed',left:position.x,top:position.y,right:'auto'}:undefined}>
 <div className="gp-preview-handle" role="button" tabIndex={0} aria-label={'Move '+title} onKeyDown={e=>{if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home'].includes(e.key))return;e.preventDefault();if(e.key==='Home'){setPosition(null);return}const r=ref.current!.getBoundingClientRect();move(r.left+(e.key==='ArrowLeft'?-10:e.key==='ArrowRight'?10:0),r.top+(e.key==='ArrowUp'?-10:e.key==='ArrowDown'?10:0))}}
 onPointerDown={e=>{if((e.target as HTMLElement).closest('button'))return;const r=ref.current!.getBoundingClientRect();drag.current={x:e.clientX,y:e.clientY,left:r.left,top:r.top};e.currentTarget.setPointerCapture(e.pointerId)}} onPointerMove={e=>{if(drag.current)move(drag.current.left+e.clientX-drag.current.x,drag.current.top+e.clientY-drag.current.y)}} onPointerUp={()=>drag.current=null} onPointerCancel={()=>drag.current=null}>{title} <small>Drag to move</small>{!fullPopup&&<button type="button" className="gp-btn gp-preview-expand" aria-label={(expanded?'Compact ':'Expand ')+title} aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}>{expanded?'Compact':'Expand'}</button>}</div>
 <div className="gp-preview-content">{children}</div>{position&&<button type="button" className="gp-preview-reset" onClick={()=>setPosition(null)}>Return to corner</button>}</div></aside>
}

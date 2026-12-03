'use client';
import {useEffect,useState} from 'react';

export function useWhiteboardDisplay(shop:string,available:boolean,openBoard:()=>void){
 const key=shop?'poodlemein:whiteboard-display:'+shop:'';
 const [enabledKey,setEnabledKey]=useState('');
 useEffect(()=>{
  if(!key||!available){setEnabledKey('');return}
  try{
   if(localStorage.getItem(key)==='on'){setEnabledKey(key);openBoard()}
   else setEnabledKey('');
  }catch{setEnabledKey('')}
 },[key,available,openBoard]);
 function change(enabled:boolean){
  setEnabledKey(enabled?key:'');
  try{if(enabled)localStorage.setItem(key,'on');else localStorage.removeItem(key)}catch{}
 }
 return {enabled:!!key&&enabledKey===key,change};
}

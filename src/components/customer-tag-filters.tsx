"use client";
import {helpfulError} from '../lib/human-communication';
import {useEffect,useState} from 'react';
import {employeeFetch} from '../lib/employee-fetch';
import {deviceFetch} from '../lib/offline-device';
import type {CustomerTag,CustomerAudience} from '../lib/customer-tags';
import {CustomerTagManager} from './customer-tag-manager';
import {HelpPopup} from './help-popup';
export function CustomerTagFilters({onChange}:{onChange:(filter:{tagIds:string[];match:string})=>void}){const [tags,setTags]=useState<CustomerTag[]>([]),[audiences,setAudiences]=useState<CustomerAudience[]>([]),[manage,setManage]=useState(false),[allowed,setAllowed]=useState(false),[error,setError]=useState(''),[selected,setSelected]=useState(''),[ids,setIds]=useState<string[]>([]),[match,setMatch]=useState('ANY');
 const [locked,setLocked]=useState(false);
 async function loadFilters(interactive:boolean,signal?:AbortSignal){
   const response=await (interactive?employeeFetch:deviceFetch)('/api/customer-tags',{signal});
   if(signal?.aborted)return;
   if(response.status===401||response.status===403){setLocked(true);setAllowed(false);return;}
   const result=await response.json();
   if(!response.ok)throw Error(result.error||'Could not load customer filters.');
   if(signal?.aborted)return;
   setLocked(false);setError('');setTags(result.tags);setAudiences(result.audiences);setAllowed(result.canManage);
 }
 useEffect(()=>{if(manage)return;const controller=new AbortController();
   loadFilters(false,controller.signal).catch(e=>{if(!controller.signal.aborted)setError(e.message)});
   return()=>controller.abort();
 },[manage]);
 if(locked)return <div><button type="button" className="gp-btn" onClick={()=>loadFilters(true).catch(e=>setError(e.message))}>Open saved filters</button>{error&&<p role="alert">{helpfulError(error)}</p>}</div>;
 function apply(next:string[],mode:string){setIds(next);setMatch(mode);onChange({tagIds:next,match:mode});}
 return <div><label>Saved customer filter<HelpPopup label="Saved customer filter">Narrow the Customers list using your business’s saved tag choices. Your phone or name search still applies. Choose All customers to clear the tag filter.</HelpPopup><select value={selected||(ids.length?'__custom':'')} onChange={e=>{const a=audiences.find(a=>a.id===e.target.value);setSelected(e.target.value);apply(a?.tagIds||[],a?.match||'ANY')}}><option value="">All customers</option>{!selected&&ids.length>0&&<option value="__custom" disabled>Custom tag choices</option>}{audiences.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label><details><summary>Filter by tags{ids.length?' · '+ids.length+' selected':''}</summary><label>Match<select data-help="Choose whether a customer needs any one of the selected tags or every selected tag to appear in the filtered list." value={match} onChange={e=>{setSelected('');apply(ids,e.target.value)}}><option value="ANY">Any selected tag</option><option value="ALL">All selected tags</option></select></label>{tags.map(t=><label style={{display:'block'}} key={t.id}><input type="checkbox" checked={ids.includes(t.id)} onChange={e=>{setSelected('');apply(e.target.checked?[...ids,t.id]:ids.filter(id=>id!==t.id),match)}}/>{t.name}{t.active?'':' (inactive)'}</label>)}</details>{allowed&&<button type="button" className="gp-btn" onClick={()=>setManage(true)}>Manage tags and filters</button>}{manage&&<CustomerTagManager onClose={()=>{setSelected('');setManage(false)}}/>}{error&&<p role="alert">{helpfulError(error)}</p>}</div>;}

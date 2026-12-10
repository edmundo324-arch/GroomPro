"use client";
import {helpfulError} from '../lib/human-communication';
import {moduleFields} from '../lib/module-field-index';
import {discoverFields,revealField} from '../lib/field-discovery';
import {createPortal} from 'react-dom';
import {useEffect,useRef,useState} from 'react';
import {FloatingEditorWindow,usePreferenceScope} from './floating-editor-window';
import {findFields,type FieldGuide} from '../lib/field-guide';
export function NavigationTools({items,visibleKeys,order,onOrder,onSelect,role,featureCatalog}:{visibleKeys:string[];items:{key:string;label:string;select:()=>void}[];order:string[];onOrder:(value:string[])=>void;onSelect:(module:string)=>void;role?:string;featureCatalog?:{code?:string;name?:string}[]}){
 const draggedKey=useRef<string|null>(null);
 function moveItem(key:string,targetIndex:number){
  const next=items.map(item=>item.key),index=next.indexOf(key);
  if(index<0||targetIndex<0||targetIndex>=next.length||index===targetIndex)return;
  next.splice(index,1);next.splice(targetIndex,0,key);onOrder(next);
 }
 const [front,setFront]=useState(true);
 const scope=usePreferenceScope(),[menu,setMenu]=useState<{x:number;y:number}|null>(null),[mode,setMode]=useState(''),[query,setQuery]=useState(''),[message,setMessage]=useState('');
 useEffect(()=>{setMode('');setTarget(null);setQuery('');try{setQuery(sessionStorage.getItem('groompro:find:'+scope)||'')}catch{}},[scope]);
 useEffect(()=>{const show=(e:MouseEvent)=>{if(!(e.target as HTMLElement).closest('.gp-topbar'))return;e.preventDefault();setMenu({x:Math.min(e.clientX,window.innerWidth-190),y:Math.min(e.clientY,window.innerHeight-110)})};const close=(e:PointerEvent)=>{if(!(e.target as HTMLElement).closest('.gp-nav-context'))setMenu(null)};const escape=(e:KeyboardEvent)=>{if(e.key==='Escape')setMenu(null)};document.addEventListener('keydown',escape);document.addEventListener('contextmenu',show);document.addEventListener('pointerdown',close);return()=>{document.removeEventListener('keydown',escape);document.removeEventListener('contextmenu',show);document.removeEventListener('pointerdown',close)}},[]);
 useEffect(()=>{
  if(mode!=='Search')return;
  const activate=(event:PointerEvent)=>{
   const dialog=(event.target as HTMLElement).closest('[role="dialog"]');
   if(dialog)setFront(dialog.getAttribute('aria-label')==='Search');
  };
  document.addEventListener('pointerdown',activate,true);
  return()=>document.removeEventListener('pointerdown',activate,true);
 },[mode]);
 function search(value:string){setQuery(value);setMessage('');setTarget(null);try{sessionStorage.setItem('groompro:find:'+scope,value)}catch{}}
 function context(){return [...document.querySelectorAll<HTMLElement>('[data-customer-id]')].reverse().find(e=>e.getClientRects().length&&e.dataset.customerId)?.dataset.customerId;}
 function openCustomerField(customerId:string,entry:FieldGuide){
  const headers=[...document.querySelectorAll<HTMLElement>('.gp-customer-profile-head[data-customer-id]')];
  const header=headers.reverse().find(el=>el.dataset.customerId===customerId&&el.getClientRects().length);
  if(header)header.dispatchEvent(new CustomEvent('groompro:reveal-profile-field',{detail:entry}));
  else window.dispatchEvent(new CustomEvent('groompro:find-customer-field',{detail:{customerId,entry}}));
  setFront(false);setMessage(entry.path);
 }
 function field(entry:FieldGuide){
  setTarget(null);const customerId=context();
  if(customerId){openCustomerField(customerId,entry);return;}
  // The picker must be clickable even when Search covered the Customers list.
  // Dismissing via onClose would also clear the field we still need to reveal.
  setFront(false);onSelect('Customers');setTarget({module:'Customers',name:entry.name,guide:entry});
  setMessage('Choose the customer to open this field.');
 }
 const discovered=mode==='Search'?discoverFields().filter(f=>visibleModule(f.element,f.module)&&f.module!=='Settings'&&!f.element.closest('[data-module-name="Settings"]')&&query.trim()&&query.toLowerCase().trim().split(/\s+/).every(w=>[f.name,...f.aliases,f.path].join(' ').toLowerCase().includes(w))):[];
 const indexed=moduleFields.filter(f=>f.module!=='Settings'&&!f.settingsPath&&items.some(i=>i.key===f.module||i.label===f.module)&&query.trim()&&query.toLowerCase().trim().split(/\s+/).every(w=>(f.path+' '+f.name+' '+(f.aliases||[]).join(' ')).toLowerCase().includes(w)));
 function visibleModule(element:HTMLElement,module:string){let matched=false;for(let parent:HTMLElement|null=element;parent;parent=parent.parentElement){if(parent.dataset.moduleName){if(parent.hidden||getComputedStyle(parent).display==='none')return false;if(parent.dataset.moduleName===module)matched=true;}}return matched;}
 const [target,setTarget]=useState<{module:string;name:string;guide?:FieldGuide;action?:string}|null>(null);
 useEffect(()=>{if(!target)return;let finished=false;const reveal=()=>{if(finished)return;if(target.guide){const customerId=context();if(customerId){finished=true;openCustomerField(customerId,target.guide);setTarget(null);}return;}if(target.action){
 const button=[...document.querySelectorAll<HTMLButtonElement>('button[data-search-action]')].find(el=>el.dataset.searchAction===target.action&&visibleModule(el,target.module)&&el.getClientRects().length);
 if(button&&!button.disabled){finished=true;setTarget(null);setFront(false);button.click();revealField(button);setMessage(target.module+' → '+target.name);}
 return;
 }const found=discoverFields().find(f=>f.element.closest<HTMLElement>('[data-module-name]')?.dataset.moduleName===target.module&&visibleModule(f.element,target.module)&&[f.name,...f.aliases].some(n=>n.toLowerCase()===target.name.toLowerCase())&&!f.element.closest('.gp-whiteboard'));if(found){finished=true;revealField(found.element);setMessage(target.module+' → '+target.name);setTarget(null);}};const observer=new MutationObserver(reveal);observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','style','class']});reveal();return()=>observer.disconnect()},[target]);
 const fields=findFields(query),matches=items.filter(i=>i.key!=='Settings'&&query.trim()&&i.label.toLowerCase().includes(query.toLowerCase().trim()));
 return <>{mode==='Search'&&!front&&createPortal(<button type="button" className="gp-btn" aria-label="Bring Search to front" style={{position:'fixed',right:12,bottom:12,zIndex:2000}} onClick={()=>setFront(true)}>Bring Search to front</button>,document.body)}{target&&<div role="status" style={{position:'fixed',bottom:8,left:8,zIndex:2200,background:'white',color:'#17202a',padding:12,border:'1px solid #bac8d4'}}>Choose a record in {target.module} to highlight {target.name}. <button type="button" onClick={()=>{setTarget(null);setFront(true);setMessage('')}}>Cancel search destination</button></div>}{menu&&<div className="gp-nav-context" role="menu" style={{position:'fixed',left:menu.x,top:menu.y,zIndex:2000,padding:6,background:'white',color:'#18364a',border:'1px solid #bac8d4',borderRadius:6}}>{['Reorder tabs','Search'].map(label=><button type="button" role="menuitem" className="gp-btn" key={label} style={{display:'block'}} onClick={()=>{setMenu(null);setTarget(null);setMessage('');setFront(true);setMode(label)}}>{label==='Reorder tabs'?'Reorder Menu':label}</button>)}</div>}{mode&&!(mode==='Search'&&target?.guide&&!front)&&createPortal(<FloatingEditorWindow windowKey={'navigation-'+mode} title={mode==='Reorder tabs'?'Reorder Menu':mode} onClose={()=>{setMode('');setTarget(null);}} onActivate={()=>setFront(true)} style={{zIndex:mode==='Search'&&!front?24:2000,color:'#17202a'}}>{mode==='Reorder tabs'?<><p>Drag a menu item or use its arrows to change the order. Changes save automatically.</p>{items.map((item,index)=><div key={item.key} className="gp-reorder-row" draggable onDragStart={e=>{draggedKey.current=item.key;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',item.key)}} onDragEnd={()=>{draggedKey.current=null}} onDragOver={e=>{if(draggedKey.current)e.preventDefault()}} onDrop={e=>{e.preventDefault();if(draggedKey.current)moveItem(draggedKey.current,index);draggedKey.current=null}}><span style={{flex:1}}>{item.label}</span><small>{visibleKeys.includes(item.key)?'Blue Menu':'More (⋯)'}</small>{[-1,1].map(offset=><button type="button" className="gp-btn" key={offset} disabled={index+offset<0||index+offset>=items.length} aria-label={'Move '+item.label+(offset<0?' earlier':' later')} onClick={()=>moveItem(item.key,index+offset)}>{offset<0?'↑':'↓'}</button>)}</div>)}<button type="button" className="gp-btn" onClick={()=>onOrder([])}>Restore default order</button></>:<><label>Search<input type="search" className="gp-search-input" value={query} onChange={e=>search(e.target.value)}/></label><button type="button" className="gp-btn" onClick={()=>search('')}>Clear</button>{message&&<p role="status">{helpfulError(message)}</p>}<div className="gp-universal-results">{matches.map(item=><button type="button" className="gp-btn" key={item.key} onClick={()=>{setTarget(null);item.select();setMessage('Opened '+item.label+'. Choose another result or close Search when you are finished.')}}>{item.label}</button>)}{(fields.length>0||indexed.some(f=>f.module!=='Settings')||discovered.some(f=>f.module!=='Settings'))&&<h3>Fields in PoodleMeIn</h3>}{discovered.filter(f=>f.module!=='Settings'&&visibleModule(f.element,f.module)&&!fields.some(g=>g.path===f.path)).map(f=><button type="button" className="gp-btn" key={f.path} onClick={()=>{setFront(false);setTarget(null);onSelect(f.module);revealField(f.element);setMessage(f.path)}}><strong>{f.name}</strong><small>{f.path}</small></button>)}{fields.map(entry=><button type="button" className="gp-btn" key={JSON.stringify([entry.path,entry.name])} onClick={()=>field(entry)}><strong>{entry.name}</strong><small>{entry.path}</small></button>)}{indexed.filter(f=>f.module!=='Settings'&&!discovered.some(d=>d.module===f.module&&[d.name,...d.aliases].some(name=>name.toLowerCase()===f.name.toLowerCase())&&visibleModule(d.element,d.module))&&!(f.module==='Customers'&&fields.some(d=>d.name===f.name))).map((entry,index)=><button type="button" className="gp-btn" key={'index-'+index} onClick={()=>{const item=items.find(i=>i.key===entry.module||i.label===entry.module);item?.select();setFront(false);setTarget(entry);setMessage(entry.path)}}><strong>{entry.name}</strong><small>{entry.path}</small></button>)}</div>{query&&!fields.length&&!matches.length&&!discovered.length&&!indexed.length&&<p>No matching fields or modules.</p>}</>}</FloatingEditorWindow>,document.body)}<style>{`.gp-reorder-row{display:flex;align-items:center;gap:8px;padding:4px 12px;border-bottom:1px solid #c4d2dc}.gp-reorder-row:nth-of-type(odd){background:#eff5f9}.gp-reorder-row small{color:#40566a}.gp-universal-results{display:flex;flex-direction:column;gap:6px}.gp-universal-results button{text-align:left;white-space:normal}.gp-universal-results small{display:block}`}</style></>;
}

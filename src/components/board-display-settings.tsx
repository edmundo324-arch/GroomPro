'use client';
import {ColorSwatch} from './floating-color-picker';
import {employeeFetch} from '../lib/employee-fetch';
import {useEffect,useState} from 'react';
import {boardDefaults,outcomes,outcomeLabels,quoteForDate} from '../lib/board-display';
export function BoardDisplaySettings({value=boardDefaults,onChange}:{value?:typeof boardDefaults;onChange:(v:typeof boardDefaults)=>void}){
 const [index,setIndex]=useState(0),g=value.quotes[index];
 const [history,setHistory]=useState<Array<{quote:string;first:string;last:string;days:number}>>([]);
 const [historyStatus,setHistoryStatus]=useState('Loading display history…');
 const [zone,setZone]=useState<string>();
 useEffect(()=>{let active=true;employeeFetch('/api/whiteboard/quotes').then(async r=>{if(!r.ok)throw Error();const d=await r.json();if(active){setHistory(d.history);setZone(d.timezone);setHistoryStatus('')}}).catch(()=>{if(active)setHistoryStatus('Display history is unavailable.')});return()=>{active=false}},[]);
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:zone}).format(new Date());
 const set=(v:Partial<typeof value>)=>onChange({...value,...v});
 const types=Object.keys(boardDefaults.typeColors);
 const mixed= new Set(types.map(k=>value.typeColors[k])).size>1;
 const sharedColor=mixed?'#000000':value.typeColors[types[0]];
 const applyColor=(color:string)=>set({typeColors:Object.fromEntries(types.map(k=>[k,color]))});
 return <><fieldset><legend>Whiteboard rows</legend><label>Pattern <select value={value.mode} onChange={e=>set({mode:e.target.value})}><option value="alternating">Alternating colors</option><option value="solid">Single color</option></select></label>
 <span>Row color <ColorSwatch label="Row Color" value={value.first} onChange={color=>set({first:color})}/></span>
 <span>Alternate color <ColorSwatch label="Alternate Color" disabled={value.mode==='solid'} value={value.second} onChange={color=>set({second:color})}/></span>
 <div aria-label="Row preview">{[0,1,2].map(i=><div key={i} style={{height:16,border:'1px solid #85869b',background:i===1&&value.mode==='alternating'?value.second:value.first}}/>)}</div></fieldset>
 <fieldset><legend>Whiteboard text colors</legend><span>Scheduled time <ColorSwatch label="Scheduled Time Color" value={value.timeColor} onChange={color=>set({timeColor:color})}/></span>
 {Object.keys(boardDefaults.typeColors).map(k=><div key={k}><strong>{{'GR/FFT VIP':'VIP GR','FW VIP':'VIP FW','FFT VIP':'VIP FFT'}[k]||k}</strong> <span>Name, breed and grooming type <ColorSwatch label={k+" name, breed and grooming type"} value={value.typeColors[k]} onChange={color=>set({typeColors:{...value.typeColors,[k]:color}})}/></span></div>)}
 <span>Use one color for all grooming types <ColorSwatch label="Use One Color for All Grooming Types" value={sharedColor} onChange={color=>applyColor(color)}/></span>
 {mixed&&<div>Grooming types currently use different colors. <button type="button" onClick={()=>applyColor(sharedColor)}>Use black for all grooming types</button></div>}</fieldset>
 <fieldset><legend>Quote of the day</legend><label>Quote bank <select value={index} onChange={e=>setIndex(Number(e.target.value))}>{value.quotes.map((group,i)=><option key={i} value={i}>{group.category}</option>)}</select></label>
 {g&&<label>Edit or add quotes, one per line<textarea rows={7} style={{width:'100%'}} value={g.quotes.join('\n')} onChange={e=>{const lines=e.target.value.split('\n');const quotes=value.quotes.map((group,i)=>i===index?{...group,quotes:lines}:group);const bank=new Set(quotes.flatMap(group=>group.quotes));const sequence=value.sequence.map(q=>bank.has(q)?q:lines[g.quotes.indexOf(q)]||'');set({quotes,sequence})}}/></label>}
 <label>Change quote <select value={value.frequency} onChange={e=>set({frequency:e.target.value,startsOn:today})}>{['daily','weekly','monthly'].map(f=><option key={f}>{f}</option>)}</select></label>
 <label>Start rotation on <input type="date" value={value.startsOn} onChange={e=>set({startsOn:e.target.value})}/></label>
 <details><summary>Next 12 quotes</summary>{Array.from({length:12},(_,i)=><label key={i} style={{display:'block'}}>Quote {i+1} <select value={value.sequence[i]||''} onChange={e=>{const sequence=Array.from({length:12},(_,n)=>value.sequence[n]||'');sequence[i]=e.target.value;set({sequence,startsOn:value.startsOn||today})}}><option value="">Unused</option>{value.quotes.map(group=><optgroup key={group.category} label={group.category}>{group.quotes.filter(Boolean).map((q,k)=><option key={k}>{q}</option>)}</optgroup>)}</select></label>)}</details>
 <p>Whiteboard preview · {quoteForDate(value,today)}</p><details><summary>Quote display history</summary><p>{historyStatus||(!history.length?'No display days recorded yet.':'Each day counts once per shop, across all its screens.')}</p>{history.map(h=><p key={h.quote}>{h.quote}<br/>First displayed {h.first} · Last displayed {h.last} · {h.days} {h.days===1?'day':'days'} displayed</p>)}</details></fieldset>
 <fieldset><legend>Anal Gland</legend><label><input type="checkbox" checked={value.analEnabled} onChange={e=>set({analEnabled:e.target.checked})}/> Enable Whiteboard Anal Gland workflow</label>
 {outcomes.map(k=><div key={k}><label><input type="checkbox" disabled={!value.analEnabled} checked={value.notices[k].enabled} onChange={e=>set({notices:{...value.notices,[k]:{...value.notices[k],enabled:e.target.checked}}})}/> Show {outcomeLabels[k]} in Ready for Pick-Up</label> <label>Front desk message <input maxLength={500} disabled={!value.analEnabled||!value.notices[k].enabled} value={value.notices[k].text} onChange={e=>set({notices:{...value.notices,[k]:{...value.notices[k],text:e.target.value}}})}/></label></div>)}</fieldset></>;
}

'use client';
import {useState} from 'react';
import {HelpPopup} from './help-popup';
import {informationGroups,informationLabel,calendarHoverChoices,hoverChoiceSelected} from '../lib/calendar-hover-fields';
export function AppointmentFieldPicker({search,fieldsSelected,toggle,disabled}:{search:string;fieldsSelected:string[];toggle:(key:string,checked:boolean)=>void;disabled?:(key:string)=>boolean}){
 const [selectedOnly,setSelectedOnly]=useState<Record<string,boolean>>({});
 const [expanded,setExpanded]=useState<Record<string,boolean>>({});
 const query=search.trim().toLowerCase();
 const groups=informationGroups,label=informationLabel;
 return <div className="gp-hover-groups">{groups.map(group=>{const fields=calendarHoverChoices.filter(group.match);const selected=fields.filter(key=>hoverChoiceSelected(fieldsSelected,key));
 const visible=query?fields.filter(key=>label(key).toLowerCase().includes(query)):selectedOnly[group.name]?selected:fields;
 return <details className="gp-hover-group" key={group.name} open={!!query||!!expanded[group.name]}><summary onClick={event=>{event.preventDefault();if(!query)setExpanded(v=>({...v,[group.name]:!v[group.name]}))}}>{group.name}
 <span className="gp-popup-group-filters" role="group" aria-label={group.name+' filter'}>{[false,true].map(only=><button type="button" key={String(only)} aria-pressed={!!selectedOnly[group.name]===only} onClick={event=>{event.preventDefault();event.stopPropagation();setSelectedOnly(v=>({...v,[group.name]:only}));setExpanded(v=>({...v,[group.name]:true}))}}>{only?'Selected ('+selected.length+')':'All'}</button>)}</span></summary><div className="gp-group-help"><HelpPopup label="Help">{group.help}</HelpPopup></div><div className="gp-setting-choices">{!visible.length&&<small>{query?"No matching fields.":"No fields selected."}</small>}{visible.map(key=><label className="gp-settings-list-row" key={key}><input type="checkbox" aria-label={label(key)} disabled={disabled?.(key)} checked={hoverChoiceSelected(fieldsSelected,key)} onChange={e=>toggle(key,e.target.checked)}/><span>{label(key)}</span></label>)}</div></details>})}</div>;
}

'use client';
import {useEffect,useState} from 'react';
import {employeeFetch} from '../lib/employee-fetch';
import type {addonSummary} from '../lib/subscription-addons';

const money=(cents:number)=>(cents/100).toLocaleString('en-US',{style:'currency',currency:'USD'});
export function MonthlyAddons(){
 const [subscription,setSubscription]=useState<Awaited<ReturnType<typeof addonSummary>>>(null);
 const [status,setStatus]=useState('Loading monthly add-ons…'),[busy,setBusy]=useState(false);
 useEffect(()=>{let live=true;async function load(){try{const r=await employeeFetch('/api/subscription-addons',{cache:'no-store'}),d=await r.json();if(!r.ok)throw Error(d.error);if(live){setSubscription(d.subscription);setStatus(d.subscription?'':'Choose an active subscription plan to add modules.')}}catch(e){if(live)setStatus((e as Error).message)}}void load();window.addEventListener('groompro:features-changed',load);return()=>{live=false;window.removeEventListener('groompro:features-changed',load)}},[]);
 async function change(item:NonNullable<typeof subscription>['items'][number]){
 if(!subscription)return;
 const delta=item.included?0:item.added?-item.cents:item.cents;
 if(!window.confirm((item.added?'Remove ':'Add ')+item.name+'? Your '+subscription.name+' subscription will total '+money(subscription.total+delta)+' per month.'))return;
 setBusy(true);try{const r=await employeeFetch('/api/subscription-addons',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({plan:subscription.plan,code:item.code,cents:item.cents,action:item.added?'REMOVE':'ADD'})}),d=await r.json();if(!r.ok)throw Error(d.error);setSubscription(d.subscription);setStatus('Monthly subscription updated.');window.dispatchEvent(new CustomEvent('groompro:features-changed'));}catch(e){setStatus((e as Error).message)}finally{setBusy(false)}
 }
 return <section data-settings-target="monthly-addons"><h3>Monthly add-ons</h3>{subscription&&<><p>{subscription.name} · {money(subscription.base)} base + {money(subscription.total-subscription.base)} in add-ons = <strong>{money(subscription.total)} per month</strong></p><div className="gp-tier-grid">{subscription.items.map(item=><article className="gp-tier" key={item.code}><strong>{item.name}</strong><p>{item.included?'Included in your current plan':money(item.cents)+' / month'}</p><button type="button" disabled={busy||(!item.added&&item.blocked)} onClick={()=>change(item)}>{item.added?'Remove add-on':item.blocked?'Unavailable':'Add to my plan'}</button></article>)}</div>{!subscription.items.length&&<p>No additional modules are priced for this plan.</p>}</>}<p role="status">{status}</p></section>;
}

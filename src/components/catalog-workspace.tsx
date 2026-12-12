"use client";
import {helpfulError} from '../lib/human-communication';
import {CatalogSyncChoice,CatalogSyncSummary,VipCatalogSyncChoice,type CatalogSyncScope,type CatalogSyncResult} from './catalog-sync-choice';
import {SearchableSelect} from './searchable-select';
import {TypeFilters} from './type-filters';
import {matchesCatalogSearch} from '../lib/catalog-search';
import type {PrepaidOffer} from '../lib/prepaid-offers';
import {OnlineBookingClasses} from './online-booking-classes';
import "./catalog-filters.css";
import {PrepaidOffers} from "./prepaid-offers";
import {FloatingEditorWindow} from './floating-editor-window';
import {serviceIsCurrentOffer,serviceIsPreviousOffer,serviceIsPromoting} from '../lib/service-promotion';
import {GroomingRuleEditor} from './grooming-rule-editor';
import {Breed,GroomingRules,groomingEligibility} from '../lib/breed-classification';
import {useModuleRefresh,useRetryOnReturn} from "./module-view";
import {useEffect,useState,useRef} from "react";
import {employeeFetch} from "../lib/employee-fetch";
import {PackageItemsEditor} from "./package-items-editor";
import {openPosTicket} from "../lib/workspace-navigation";
import {CatalogKind} from "../lib/catalog-input";
const titles={services:"Services",products:"Products",packages:"Packages",plans:"VIP Memberships"};
import {membershipGroups,type MembershipGroup} from '../lib/vip-activation-payout';
const blank=()=>({membershipGroup:"",_catalogVersion:"",groomingRules:null as GroomingRules|null,serviceTaxable:undefined as boolean|undefined,taxConfiguration:null as {taxable?:boolean}|null,workflowRole:"ADD_ON",favorite:false,promotingServices:false,offerTodayLabel:"",minimumWeightLbs:"",maximumWeightLbs:"",id:"",name:"",code:"",commissionExemptRoles:[] as string[],defaultForBreeds:"",description:"",price:"",durationMin:"30",category:"",commissionPct:"",sku:"",quantity:"0",cost:"0",active:true,billingDay:"1",billingDaySecond:"15",items:[] as {serviceId:string;quantity:number;role?:string;unlimited?:boolean}[]});
const filterIcons={
 favorite:'m12 3 2.8 5.8 6.4.9-4.6 4.5 1.1 6.3-5.7-3-5.7 3 1.1-6.3-4.6-4.5 6.4-.9Z',
 current:'M3 4h8l10 10-7 7L3 10Zm4 4h.01m9-5v5m-2.5-2.5h5',
 previous:'M3 12a9 9 0 1 1 3 6.7M3 5v7h7m2-5v5l3 2',
 inactive:'m3 3 18 18M10 10a3 3 0 0 0 4 4M9 5a12 12 0 0 1 3-.4c5.6 0 9 5.1 9 7.4a12 12 0 0 1-2 3.4M6 7a12 12 0 0 0-3 5c0 2.3 3.4 7.4 9 7.4a10 10 0 0 0 4-.8',
};
function ServiceFilter({label,icon,checked,onChange}:{label:string;icon:keyof typeof filterIcons;checked:boolean;onChange:(value:boolean)=>void}){
 return <label className="gp-service-filter" title={label}>
  <input type="checkbox" checked={checked} onChange={event=>onChange(event.target.checked)}/>
  <svg className="gp-service-filter-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={filterIcons[icon]}/></svg>
  <span className="gp-service-filter-label">{label}</span>
 </label>;
}
export function CatalogWorkspace({kind,createOnly=false,onCreated}:{kind:CatalogKind;createOnly?:boolean;onCreated?:()=>void}){
 const {revision:moduleRevision}=useModuleRefresh(['/api/catalog','/api/products','/api/breeds','/api/prepaid-offers']);const loaded=useRef(false),loadVersion=useRef(0),openedStock=useRef<number|undefined>(undefined);
 const[breeds,setBreeds]=useState<Breed[]>([]);useEffect(()=>{employeeFetch('/api/breeds').then(r=>r.json()).then(d=>setBreeds(d.breeds||[]))},[]);
 const [prepaidOpen,setPrepaidOpen]=useState(false),[prepaidOffers,setPrepaidOffers]=useState<PrepaidOffer[]>([]),[selectedPrepaid,setSelectedPrepaid]=useState<PrepaidOffer|undefined>(),[packageTypes,setPackageTypes]=useState(['packages','prepaid']);
 const prepaidVersion=useRef(0);
 async function loadPrepaid(){const version=++prepaidVersion.current;try{const r=await employeeFetch('/api/prepaid-offers',{cache:'no-store'}),d=await r.json();if(!r.ok)throw Error(d.error);if(version===prepaidVersion.current)setPrepaidOffers(d.offers||[])}catch(e){if(version===prepaidVersion.current)setError(e instanceof Error?e.message:'PrePaid Packages could not load.')}}
 const [applyTo,setApplyTo]=useState<CatalogSyncScope>('NONE'),[syncResult,setSyncResult]=useState<CatalogSyncResult|null>(null);
 const [updateVipBenefits,setUpdateVipBenefits]=useState(false),[updateVipPrice,setUpdateVipPrice]=useState(false);
 const [offerFilter,setOfferFilter]=useState<'current'|'previous'|null>(null);
 const showPreviousOffers=kind==='services'&&offerFilter==='previous';
 const[favoritesOnly,setFavoritesOnly]=useState(false),[categories,setCategories]=useState<any[]>([]);const {revision:categoryRevision}=useModuleRefresh(['/api/categories']);
 useEffect(()=>{
  if(kind!=='services')return;
  let current=true;
  void employeeFetch('/api/categories').then(r=>r.json()).then(d=>{if(current)setCategories(d.SERVICE||[])}).catch(()=>{});
  return()=>{current=false};
 },[kind,categoryRevision]);
 const[data,setData]=useState<Record<CatalogKind,any[]>>({services:[],products:[],packages:[],plans:[]}),[form,setForm]=useState<ReturnType<typeof blank>|null>(null),[query,setQuery]=useState(""),[inactive,setInactive]=useState(false),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 async function load(force=false){if(kind==='packages')void loadPrepaid();const version=++loadVersion.current;setLoading(!loaded.current||showPreviousOffers);try{const r=await employeeFetch(showPreviousOffers?"/api/catalog?offerHistory=1":"/api/catalog",{cache:force?"reload":"no-store"}),d=await r.json();if(!r.ok)throw new Error(d.error);if(version!==loadVersion.current)return;loaded.current=true;setData(d)}catch(e){setError(e instanceof Error?e.message:"Catalog could not load.")}finally{if(version===loadVersion.current)setLoading(false)}}
 const retry=useRetryOnReturn(!!error&&!loaded.current);
 useEffect(()=>{if(!loaded.current)setError("");void load()},[moduleRevision,showPreviousOffers,retry]);useEffect(()=>{setForm(null);setQuery("");setOfferFilter(null);setApplyTo('NONE');setSyncResult(null);setUpdateVipBenefits(false);setUpdateVipPrice(false);setError("");setNotice("")},[kind]);
 const [canEditTax,setCanEditTax]=useState(false);
 useEffect(()=>{
  if(kind!=='services'||!form)return;
  let live=true;
  setCanEditTax(false);
  employeeFetch('/api/workflow-settings').then(async r=>r.ok&&(await r.json()).canConfigure===true).then(ok=>{if(live)setCanEditTax(ok)}).catch(()=>{});
  return ()=>{live=false};
 },[kind,form?.id]);
 function edit(item:any){openedStock.current=item.quantity;setError("");setNotice("");setApplyTo('NONE');setSyncResult(null);setUpdateVipBenefits(false);setUpdateVipPrice(false);setForm({...blank(),...item,promotingServices:serviceIsPromoting(item),offerTodayLabel:String(item.customFields?.offerTodayLabel||""),code:item.code||"",commissionExemptRoles:Array.isArray(item.commissionExemptRoles)?item.commissionExemptRoles:[],description:item.description||"",category:item.category||"",sku:item.sku||"",price:(item.priceCents/100).toFixed(2),cost:((item.costCents||0)/100).toFixed(2),quantity:String(item.quantity||0),durationMin:String(item.durationMin||30),commissionPct:item.commissionPct==null?"":String(item.commissionPct),items:(item.items||[]).map((i:any)=>({serviceId:i.serviceId,quantity:i.quantity,role:i.role||"ADD_ON",unlimited:!!i.unlimited}))})}
 async function save(){
  if(!form||busy)return;
  setBusy(true);setError("");setNotice("");setSyncResult(null);
  try{
   const dollars=(v:string)=>{if(!/^\d+(\.\d{1,2})?$/.test(v.trim()))throw new Error("Enter prices in dollars, with no more than two decimal places.");return Math.round(Number(v)*100)};
   const syncable=Boolean(form.id)&&(kind==='services'||kind==='packages'),vipEdit=Boolean(form.id)&&kind==='plans';
   const body={...form,kind,...(form.id&&kind==="products"?{expectedQuantity:openedStock.current}:{}),...(syncable?{applyTo,catalogVersion:form._catalogVersion}:{}),...(vipEdit?{updateVipBenefits,updateVipPrice,catalogVersion:form._catalogVersion}:{}),priceCents:dollars(form.price),costCents:kind==="products"?dollars(form.cost):0,durationMin:Number(form.durationMin),quantity:Number(form.quantity),commissionPct:form.commissionPct===""?null:Number(form.commissionPct)};
   const r=await employeeFetch("/api/catalog",{method:form.id?"PATCH":"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}),d=await r.json();
   if(!r.ok)throw new Error(d.error||"Save failed.");
   if(d.offlinePending){
    setNotice(`${form.name} saved on this device; waiting to sync.${syncable&&applyTo!=='NONE'?' Existing appointments have not been updated yet.':''}`);
   }else{
    setNotice(`${form.name} saved.${syncable&&applyTo==='NONE'?' Existing appointments were left unchanged.':''}`);
    if(d.sync){
     setSyncResult(d.sync);
     const membershipsChanged=Number(d.sync.vipBenefitsUpdated)>0||Number(d.sync.vipPricesUpdated)>0;
     if(d.sync.ticketIds?.length||membershipsChanged)window.dispatchEvent(new CustomEvent('groompro:catalog-synced',{detail:{ticketIds:d.sync.ticketIds||[],membershipsChanged}}));
     if(d.sync.ticketIds?.length)window.dispatchEvent(new CustomEvent('groompro:data-changed',{detail:{url:'/api/tickets'}}));
    }
   }
   setForm(createOnly?blank():null);setApplyTo('NONE');setUpdateVipBenefits(false);setUpdateVipPrice(false);onCreated?.();
  }catch(e){setError(e instanceof Error?e.message:"Save failed.")}finally{setBusy(false)}
 }
 const listedItems=kind==='packages'?[...(packageTypes.includes('packages')?data.packages:[]),...(packageTypes.includes('prepaid')?prepaidOffers.map(o=>({...o,_prepaid:true})):[])]:data[kind];
 const items=listedItems.filter(x=>(inactive||x.active)&&(!favoritesOnly||x.favorite)&&
 (kind!=='services'||!offerFilter||(showPreviousOffers?serviceIsPreviousOffer(x):serviceIsCurrentOffer(x)))&&matchesCatalogSearch(kind==='plans'?{...x,category:membershipGroups[x.membershipGroup as MembershipGroup]||'Ungrouped'}:x,query));
 const field=(label:string,key:keyof ReturnType<typeof blank>,type="text")=><label className="gp-field"><span className="gp-label">{label}</span><input required={["name","price","durationMin","quantity","cost"].includes(key)} min={type==="number"?0:undefined} step={type==="number"?1:undefined} type={type} className="gp-search-input" value={String(form?.[key]??"")} onChange={e=>setForm(f=>f?{...f,[key]:e.target.value}:f)}/></label>;
 const editor=form&&<FloatingEditorWindow className="gp-compact-editor" windowKey={'catalog-'+kind} title={`${form.id?'Edit':'New'} ${kind==='plans'?'VIP Plan':kind.charAt(0).toUpperCase()+kind.slice(1,-1)}`} onClose={()=>setForm(null)} closeDisabled={busy}>{error&&<div role="alert" className="gp-form-error">{helpfulError(error)}</div>}<form className="gp-settings-card gp-editor-form" style={{marginBottom:16}} onSubmit={e=>{e.preventDefault();save()}}><h2>{form.id?"Edit":"New"} {kind==="plans"?"VIP Plan":kind.charAt(0).toUpperCase()+kind.slice(1,-1)}</h2><fieldset disabled={busy} className="gp-editor-fieldset" style={{border:0,padding:0,margin:0}}><div className="gp-editor-fields"><div className="gp-catalog-fields">{field("Name","name")}{kind==="plans"&&<label className="gp-field">Membership Group<select value={form.membershipGroup||''} onChange={e=>setForm({...form,membershipGroup:e.target.value})}><option value="">Ungrouped</option>{Object.entries(membershipGroups).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>}{(kind==="packages"||kind==="plans")&&<>{kind==="packages"&&field("Default for breeds (comma separated)","defaultForBreeds")}{field("Minimum weight (lb, optional)","minimumWeightLbs")}{field("Maximum weight (lb, optional)","maximumWeightLbs")}</>}{field(kind==="plans"?"Price per billing ($)":"Price ($)","price")}{kind==="services"&&<>{field("Duration (minutes)","durationMin","number")}{field("Service ID / short code","code")}<label><input type="checkbox" disabled={!canEditTax} title={canEditTax?undefined:"Only a shop administrator can change sales tax."} checked={form.serviceTaxable??(form.taxConfiguration?.taxable!==false)} onChange={e=>setForm({...form,serviceTaxable:e.target.checked})}/> Apply sales tax to this service</label><label className="gp-field"><span className="gp-label">Workflow designation</span><select className="gp-search-input" value={form.workflowRole} onChange={e=>setForm({...form,workflowRole:e.target.value})}>{[["ADD_ON","Add-on / Other"],["PREP","Prep"],["BATH","Bath"],["DRY","Dry"],["GROOM","Groom"]].map(([value,label])=><option key={value} value={value}>{label}</option>)}</select><small style={{display:"block"}}>Used automatically in packages and VIP plans.</small></label><label className="gp-field">Category<select value={form.category} onChange={e=>setForm({...form,category:e.target.value})}><option value="">Uncategorized</option>{[...new Set([...categories.filter(c=>c.active).map(c=>c.name),...data.services.map(s=>s.category).filter(Boolean),"VIP Groom","VIP Bath","VIP Self-Service","VIP Brush Out"])].filter(name=>name===form.category||!categories.some(c=>c.name===name&&c.active===false)).sort().map(c=><option key={c}>{c}</option>)}</select></label><label><input type="checkbox" checked={form.favorite} onChange={e=>setForm({...form,favorite:e.target.checked})}/>Favorite service</label><label><input type="checkbox" checked={form.promotingServices} onChange={e=>setForm({...form,promotingServices:e.target.checked})}/>Offer Today<small style={{display:"block"}}>Shown in the Offer Today strip in POS Tickets.</small></label>{field("Offer Today label","offerTodayLabel")}<fieldset className="gp-commission-roles"><legend>No commission for</legend>{["BACK","GROOMER","MASTER_GROOMER","SALES","FRONT"].map(role=><label key={role}><input type="checkbox" checked={form.commissionExemptRoles.includes(role)} onChange={e=>setForm({...form,commissionExemptRoles:e.target.checked?[...form.commissionExemptRoles,role]:form.commissionExemptRoles.filter(r=>r!==role)})}/>{role==="BACK"?"Back / Bath team":role.replaceAll("_"," ")}</label>)}</fieldset></>}{kind==="products"&&<>{field("SKU","sku")}{field("Stock quantity","quantity","number")}{field("Unit cost ($)","cost")}</>}</div><label className="gp-field"><span className="gp-label">{kind==="plans"?"Plan benefits / description":kind==="services"?"Report card description":"Description"}</span><textarea className="gp-search-input" value={form.description} onChange={e=>setForm({...form,description:e.target.value})}/></label>{(kind==="packages"||kind==="plans")&&<GroomingRuleEditor rules={form.groomingRules} breeds={breeds} onChange={groomingRules=>setForm({...form,groomingRules})}/>}
 {(kind==="packages"||kind==="plans")&&<PackageItemsEditor allowUnlimited={kind==="plans"} key={form.id||"new"} services={data.services} items={form.items} onChange={items=>setForm({...form,items})}/>}{kind==="plans"&&<p className="gp-subtitle">New enrollments use this plan’s saved services and price. Existing members keep their current services and price unless you select an update below.</p>}{form.id&&(kind==='services'||kind==='packages')&&<CatalogSyncChoice value={applyTo} onChange={setApplyTo}/>}{form.id&&kind==='plans'&&<VipCatalogSyncChoice benefits={updateVipBenefits} price={updateVipPrice} onBenefitsChange={setUpdateVipBenefits} onPriceChange={setUpdateVipPrice}/>}<label className="gp-radio-row"><input type="checkbox" checked={form.active} onChange={e=>setForm({...form,active:e.target.checked})}/>Active — available for new use</label></div><div className="gp-modal-actions"><button type="button" className="gp-btn" onClick={()=>setForm(null)}>Cancel</button><button className="gp-btn primary">{busy?"Saving…":"Save"}</button></div>{kind==='services'&&<OnlineBookingClasses kind="service" id={form.id}/>}</fieldset></form></FloatingEditorWindow>;
 if(createOnly)return <>{error&&!form&&<div role="alert" className="gp-form-error">{helpfulError(error)}</div>}{notice&&<div role="status" className="gp-form-success">{notice}</div>}{editor||<button className="gp-btn" onClick={()=>setForm(blank())}>Add product</button>}</>;
 return <section className="gp-settings gp-catalog-page"><div className="gp-calendar-head"><div><h1 className="gp-title">{titles[kind]}</h1><p className="gp-subtitle">{kind==="services"?"Create grooming services, prices, and appointment lengths.":kind==="products"?"Manage retail products, prices, and stock.":kind==="packages"?"Manage Packages and PrePaid visit offers, prices and descriptions.":"Manage VIP plans and customer memberships."}</p></div><div className="gp-actions"><button className="gp-btn primary" disabled={busy} onClick={()=>{setForm(blank());setApplyTo('NONE');setSyncResult(null);setUpdateVipBenefits(false);setUpdateVipPrice(false);setError("");setNotice("")}}>+ Add {kind==="plans"?"VIP Plan":kind.charAt(0).toUpperCase()+kind.slice(1,-1)}</button>{kind==="packages"&&<button className="gp-btn" onClick={()=>{setSelectedPrepaid(undefined);setPrepaidOpen(true)}}>+ PrePaid Package</button>}</div></div>{notice&&<div role="status" className="gp-form-success">{notice}</div>}{syncResult&&<CatalogSyncSummary result={syncResult}/>} {error&&!form&&<div role="alert" className="gp-form-error">{helpfulError(error)}</div>}
 {editor}{kind==="packages"&&prepaidOpen&&<PrepaidOffers services={data.services} packages={data.packages} initialOffer={selectedPrepaid} onSaved={setPrepaidOffers} onClose={()=>setPrepaidOpen(false)}/>}
 <div className="gp-calendar-options"><input aria-label={`Search ${titles[kind]}`} className="gp-search-input" style={{marginLeft:0}} placeholder={`Search ${titles[kind].toLowerCase()}`} value={query} onChange={e=>setQuery(e.target.value)}/>{kind==="packages"&&<TypeFilters label="Package Types" choices={[{value:"packages",label:"Packages"},{value:"prepaid",label:"PrePaid"}]} selected={packageTypes} onChange={setPackageTypes}/>} {kind==="services"?<div className="gp-service-filters" role="group" aria-label="Service filters">
 <ServiceFilter label="Favorites Only" icon="favorite" checked={favoritesOnly} onChange={setFavoritesOnly}/>
 <ServiceFilter label="Include Inactive" icon="inactive" checked={inactive} onChange={setInactive}/>
 <ServiceFilter label="Today's Offers" icon="current" checked={offerFilter==='current'} onChange={value=>setOfferFilter(value?'current':null)}/>
 <ServiceFilter label="Previous Offers" icon="previous" checked={showPreviousOffers} onChange={value=>setOfferFilter(value?'previous':null)}/>
 </div>:<label><input type="checkbox" checked={inactive} onChange={e=>setInactive(e.target.checked)}/>Include Inactive</label>}<button className="gp-btn" onClick={()=>{setError("");void load(true)}}>Refresh</button></div>{<div className="gp-list">{items.map(item=><button key={(item._prepaid?"prepaid:":kind+":")+item.id} className="gp-customer-result" disabled={busy||(kind==="products"&&loading)} onClick={()=>{if(item._prepaid){setSelectedPrepaid(item);setPrepaidOpen(true)}else edit(item)}} aria-label={`Edit ${item.name}`}><div><strong>{item.name}{!item.active&&" (inactive)"}</strong><span>{kind==="services"?`${item.durationMin} min · ${item.category||"Uncategorized"}`:kind==="products"?`${item.quantity} in stock · ${item.sku||"No SKU"}`:kind==="packages"?(item._prepaid?`PrePaid - ${item.visits} Visits`:`Package - ${item.items.length} Included Services`):[membershipGroups[item.membershipGroup as MembershipGroup]||"Ungrouped",item.description].filter(Boolean).join(' · ')}</span>{item.description&&kind!=="plans"&&<small style={{display:"block",whiteSpace:"normal"}}>{item.description}</small>}</div><strong>${(item.priceCents/100).toFixed(2)}{kind==="plans"?" / billing":""}</strong></button>)}{!items.length&&<p className="gp-profile-empty">No {titles[kind].toLowerCase()} found. Use Add above to create one.</p>}</div>}{kind==="plans"&&<MembershipEnrollment plans={data.plans.filter(p=>p.active)}/>}</section>;
}
function VipPaymentRow({payment,timezone}:{payment:any;timezone?:string}){
 const date=new Date(payment.processedAt||payment.scheduledFor).toLocaleDateString(undefined,{timeZone:timezone});
 return <p>{date} · ${((payment.amountCents+payment.taxCents)/100).toFixed(2)} · {payment.status.toLowerCase()}</p>;
}

export function MembershipEnrollment({plans,initialCustomerId,ticketId,onEnrolled,ensureTicket,enroll,fixedPet,manageOnly=false}:{fixedPet?:{id:string;name:string};manageOnly?:boolean;plans:any[];initialCustomerId?:string;ticketId?:string;onEnrolled?:(ticketId:string)=>void;ensureTicket?:()=>Promise<string|undefined>;enroll?:(body:any)=>Promise<any>}){
 const [quotedPrice,setQuotedPrice]=useState<string|null>(null),[agreement,setAgreement]=useState<{token:string;path:string;selection:string;documentId?:string}|null>(null);
 const[fullPriceToday,setFullPriceToday]=useState(false);
 const[billingDay,setBillingDay]=useState(""),[billingOptions,setBillingOptions]=useState<string[]>([]);useEffect(()=>{employeeFetch("/api/workflow-settings").then(r=>r.json()).then(d=>{setFullPriceToday(d.businessSettings?.vipStartAtPlanPrice??d.settings?.vipStartAtPlanPrice??false);const days=[...(d.settings?.vipBillingDays||[]).map((n:number)=>'MONTHLY:'+n),...(d.settings?.vipBillingWeekdays||[]).map((n:number)=>'WEEKLY:'+n)];setBillingOptions(days);if(days.length===1)setBillingDay(days[0])})},[]);
 const[q,setQ]=useState(""),[customers,setCustomers]=useState<any[]>([]),[customer,setCustomer]=useState<any>(null),[petId,setPetId]=useState(""),[planId,setPlanId]=useState(""),[memberships,setMemberships]=useState<any[]>([]),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 useEffect(()=>{if(q.length<2||customer){setCustomers([]);return}const controller=new AbortController();const timer=setTimeout(()=>employeeFetch(`/api/customers/search?q=${encodeURIComponent(q)}`,{signal:controller.signal}).then(r=>r.json()).then(d=>setCustomers(d.customers||[])).catch(()=>{}),250);return()=>{clearTimeout(timer);controller.abort()}},[q,customer]);
 useEffect(()=>{if(initialCustomerId)employeeFetch(`/api/customers/${initialCustomerId}`).then(r=>r.json()).then(d=>choose(d.customer)).catch(()=>setError("Customer could not load."))},[initialCustomerId]);
 async function load(id:string){const r=await employeeFetch(`/api/memberships?customerId=${encodeURIComponent(id)}`),d=await r.json();if(!r.ok)throw new Error(d.error);setMemberships(d.memberships||[])}
 useEffect(()=>{
  if(!customer?.id)return;
  let cancelled=false;
  const refresh=(event:Event)=>{
   const change=(event as CustomEvent).detail;
   if(!change?.membershipsChanged||(change.customerId&&change.customerId!==customer.id))return;
   employeeFetch(`/api/memberships?customerId=${encodeURIComponent(customer.id)}`).then(async response=>{
    const result=await response.json();if(!response.ok)throw Error(result.error||'Memberships could not refresh.');
    if(!cancelled)setMemberships(result.memberships||[]);
   }).catch(error=>{if(!cancelled)setError(error instanceof Error?error.message:'Memberships could not refresh.')});
  };
  window.addEventListener('groompro:catalog-synced',refresh);
  return()=>{cancelled=true;window.removeEventListener('groompro:catalog-synced',refresh)};
 },[customer?.id]);
 async function choose(c:any){setCustomer(c);setQ(`${c.firstName} ${c.lastName}`);setPetId(fixedPet?.id||c.pets?.[0]?.id||"");setError("");setMemberships([]);try{await load(c.id)}catch(e){setError(String(e))}}
 const [receipt,setReceipt]=useState("");
 const [signedOffers,setSignedOffers]=useState<any[]>([]),[refreshOffers,setRefreshOffers]=useState(0);
 useEffect(()=>{
  setSignedOffers([]);
  if(!manageOnly||!enroll||!initialCustomerId)return;
  const controller=new AbortController();
  async function refresh(){
   try{
    const r=await employeeFetch('/api/customer-agreement/staff?enrollmentCustomer='+encodeURIComponent(initialCustomerId!),{cache:'no-store',signal:controller.signal});
    const data=await r.json();if(!r.ok)throw Error(data.error||'Could not check signed agreements.');
    if(!controller.signal.aborted)setSignedOffers(data.agreements||[]);
   }catch(e){if(!controller.signal.aborted)setError((e as Error).message)}
  }
  void refresh();
  window.addEventListener('focus',refresh);
  return ()=>{controller.abort();window.removeEventListener('focus',refresh)};
 },[manageOnly,!!enroll,initialCustomerId,refreshOffers]);
 const plan=plans.find(p=>p.id===planId);
 const price=quotedPrice??(plan?(plan.priceCents/100).toFixed(2):'');
 const selection=[petId,planId,billingDay,price].join('|');
 const pending=agreement?.selection===selection?agreement:null;
 useEffect(()=>{
  if(!pending||pending.documentId)return;
  let cancelled=false;
  const check=async()=>{
   if(document.visibilityState!=='visible')return;
   try{
    const response=await fetch('/api/customer-agreement/staff',{headers:{'x-groompro-agreement':pending.token},cache:'no-store'});
    if(!response.ok)return;
    const data=await response.json();
    if(!cancelled&&data.documentId)setAgreement(current=>current?.token===pending.token?{...current,documentId:data.documentId}:current);
   }catch{}
  };
  void check();const timer=setInterval(check,2500);
  return()=>{cancelled=true;clearInterval(timer);};
 },[pending?.token,pending?.documentId]);
 async function checkSignedAgreement(){
  if(!pending)return;
  try{
   const response=await employeeFetch('/api/customer-agreement/staff',{headers:{'x-groompro-agreement':pending.token}});
   const data=await response.json();
   if(!response.ok)throw Error(data.error||'Could not check the signature.');
   if(data.documentId)setAgreement(current=>current?.token===pending.token?{...current,documentId:data.documentId}:current);
   else setError('The agreement is still waiting for a signature.');
  }catch(error){setError((error as Error).message);}
 }
 async function prepareAgreement(channel:'tablet'|'link'){
  if(busy||!customer)return;
  setBusy(true);setError('');
  const tablet=channel==='tablet'?window.open('about:blank','_blank'):null;
  if(tablet)tablet.opener=null;
  try{
   const response=await employeeFetch('/api/customer-agreement/staff',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({kind:'vip',channel,customerId:customer.id,planId,billing:billingDay,prices:{[petId]:price}})});
   const data=await response.json();
   if(!response.ok)throw Error(data.error||'Could not open the agreement.');
   const path=new URL(data.path,window.location.origin).href;
   setAgreement({token:data.token,path,selection});
   if(tablet)tablet.location.href=path;
   else if(channel==='tablet')throw Error('Allow pop-ups to open the tablet agreement.');
  }catch(e){tablet?.close();setError((e as Error).message);}finally{setBusy(false);}
 }
 async function act(body:any,method="POST"){setBusy(true);setError("");try{if(method==="POST"&&enroll){const result=await enroll(body);setAgreement(null);setRefreshOffers(value=>value+1);setReceipt("Enrolled "+(fixedPet?.name||customer.pets?.find((p:any)=>p.id===body.petId)?.name||"dog")+". VIP activation added to Items: $"+(result.startFeeCents/100).toFixed(2)+".");window.dispatchEvent(new CustomEvent("groompro:catalog-synced",{detail:{membershipsChanged:true,customerId:customer.id}}));return}if(method==="POST"&&ensureTicket){body={...body,ticketId:await ensureTicket()}}const r=await employeeFetch("/api/memberships",{method,headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}),d=await r.json();if(!r.ok)throw new Error(d.error);await load(customer.id);if(method==="POST"&&d.ticketId){if(onEnrolled)onEnrolled(d.ticketId);else openPosTicket(d.ticketId)}}catch(e){setError(e instanceof Error?e.message:"Membership update failed.")}finally{setBusy(false)}}
 return <div className="gp-settings-card" style={{marginTop:24}}><h2>{fixedPet?fixedPet.name+'’s VIP plan':'Customer memberships'}</h2>{!fixedPet&&!manageOnly&&<p>Find a customer to enroll a dog or manage an existing membership.</p>}{!initialCustomerId&&<label className="gp-field"><span className="gp-label">Customer</span><input className="gp-search-input" value={q} onChange={e=>{setQ(e.target.value);setCustomer(null);setMemberships([])}} placeholder="Search customer or pet"/></label>}{initialCustomerId&&customer&&<strong>{customer.firstName} {customer.lastName}</strong>}{customers.map(c=><button className="gp-customer-result" key={c.id} onClick={()=>choose(c)}>{c.firstName} {c.lastName} · {c.pets?.map((p:any)=>p.name).join(", ")}</button>)}{error&&<div role="alert" className="gp-form-error">{helpfulError(error)}</div>}{customer&&<>{!manageOnly&&<><div className="gp-catalog-fields">{!fixedPet&&<label className="gp-field"><span className="gp-label">Dog</span><select className="gp-search-input" value={petId} onChange={e=>{setPetId(e.target.value);setPlanId('');setQuotedPrice(null)}}><option value="">Select dog</option>{customer.pets?.map((p:any)=><option key={p.id} data-description={p.description||''} value={p.id}>{p.name}</option>)}</select></label>}<label className="gp-field"><span className="gp-label">VIP plan</span><SearchableSelect className="gp-search-input" value={planId} onChange={e=>{setPlanId(e.target.value);setQuotedPrice(null);}}><option value="">Select plan</option>{plans.map(p=><option disabled={groomingEligibility(customer.pets?.find((pet:any)=>pet.id===petId)||{},p).status!=='eligible'} key={p.id} data-description={p.description||''} value={p.id}>{p.name} · ${(p.priceCents/100).toFixed(2)} / billing {groomingEligibility(customer.pets?.find((pet:any)=>pet.id===petId)||{},p).reason}</option>)}</SearchableSelect></label></div><label>Billing day<select value={billingDay} onChange={e=>setBillingDay(e.target.value)}><option value="">Choose billing day</option>{billingOptions.map(day=><option key={day} value={day}>{day.startsWith('WEEKLY:')?'Every '+['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][Number(day.split(':')[1])]:'Day '+day.split(':')[1]+' of each month'}</option>)}</select></label><p>Today’s starting fee is {fullPriceToday?(price?'$'+price:'the agreed plan price'):'$1.00'}. The next plan payment gets its own dated POS ticket. This screen does not charge a card.</p>{enroll&&<label>Quoted recurring price ($)<input inputMode="decimal" value={price} onChange={e=>setQuotedPrice(e.target.value)}/></label>}
 <button className="gp-btn primary" disabled={busy||!petId||!planId||!billingDay||!!enroll&&!price.trim()} onClick={()=>{
  if(enroll&&!pending?.documentId){if(pending)void checkSignedAgreement();else void prepareAgreement('tablet');return;}
  void act({customerId:customer.id,petId,planId,ticketId,billingCadence:billingDay.split(':')[0],billingDay:Number(billingDay.split(':')[1]),signedAgreementId:pending?.documentId});
 }}>{pending?.documentId?'Finish enrollment':pending?'Check signature':'Enroll Dog'}</button>
 {enroll&&!pending?.documentId&&<button type="button" className="gp-btn" disabled={busy||!petId||!planId||!billingDay||!price.trim()} onClick={()=>void prepareAgreement('link')}>Create Link</button>}
 {pending&&!pending.documentId&&<p role="status">Waiting for the customer to sign the VIP agreement. After signing, choose Finish enrollment to add the fee and schedule billing.</p>}
 {pending?.path&&!pending.documentId&&<label>VIP agreement link<input readOnly value={pending.path} onFocus={e=>e.target.select()}/></label>}
 {receipt&&<p role="status">{receipt}</p>}{pending?.documentId&&<p role="status">Agreement signed. Finish enrollment to add the agreed starting fee to this dog’s ticket items.</p>}</>}{manageOnly&&enroll&&<section><button type="button" className="gp-btn" onClick={()=>setRefreshOffers(value=>value+1)}>Check Signed Agreements</button>{signedOffers.filter(q=>!memberships.some(m=>m.petId===q.petId&&m.status!=='CANCELLED')).map(q=><div key={q.documentId}><strong>{customer.pets?.find((p:any)=>p.id===q.petId)?.name} · {q.planName}</strong><p>Signed {new Date(q.signedAt).toLocaleDateString()} · ${(q.priceCents/100).toFixed(2)} per billing</p><button className="gp-btn primary" disabled={busy} onClick={()=>void act({customerId:customer.id,petId:q.petId,planId:q.planId,ticketId,billingCadence:q.billing.split(':')[0],billingDay:Number(q.billing.split(':')[1]),signedAgreementId:q.documentId})}>Finish enrollment</button></div>)}{receipt&&<p role="status">{receipt}</p>}</section>}{!fixedPet&&memberships.map(m=><div className="gp-list-row" key={m.id}><div><strong>{m.name} · {customer.pets?.find((p:any)=>p.id===m.petId)?.name||"Dog"}</strong><span>{m.billingSchedule?.cadence==='WEEKLY'?'Every '+(m.billingSchedule.days||[]).map((d:number)=>['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][d]).join(', '):'Monthly: '+(m.billingSchedule?.days||[m.billingDay]).join(', ')} · {m.status.replaceAll("_"," ")} · ${(m.recurringPriceCents/100).toFixed(2)} / billing</span><section aria-label="VIP billing"><strong>Upcoming and pending payments</strong>{m.billingSchedule?.ticketId&&<button type="button" className="gp-btn" onClick={()=>openPosTicket(m.billingSchedule.ticketId)}>Open recurring POS ticket</button>}
 {(m.payments||[]).filter((p:any)=>p.status==='PENDING').map((p:any)=><VipPaymentRow key={p.id} payment={p} timezone={m.billingSchedule?.timezone}/>)}
 {!m.payments?.some((p:any)=>p.status==='PENDING')&&<p>No pending payments.</p>}
 <strong>Payment history</strong>
 {(m.payments||[]).filter((p:any)=>p.status!=='PENDING').map((p:any)=><VipPaymentRow key={p.id} payment={p} timezone={m.billingSchedule?.timezone}/>)}
 {!m.payments?.some((p:any)=>p.status!=='PENDING')&&<p>No payments recorded yet.</p>}</section><details style={{marginTop:6}}><summary>Included Services</summary>{m.planSnapshot?.description&&<p>{m.planSnapshot.description}</p>}{m.planSnapshot?.items?.length?<ul style={{paddingLeft:20,marginTop:6}}>{m.planSnapshot.items.map((item:any,index:number)=><li key={String(item.serviceId||'service')+':'+index}>{item.serviceName||'Service Unavailable'}{item.unlimited?' — Unlimited':` × ${item.quantity}`}</li>)}</ul>:<p>No included-service details were saved for this membership.</p>}</details></div><div style={{flexDirection:"row"}}><button className="gp-btn" disabled={busy||m.status!=="ACTIVE"} onClick={()=>act({membershipId:m.id,action:"PAUSE"},"PATCH")}>Request pause</button><button className="gp-btn" disabled={busy||!["PAUSE_REQUESTED","PAUSED"].includes(m.status)} onClick={()=>act({membershipId:m.id,action:"RESUME"},"PATCH")}>Resume</button><button className="gp-btn" disabled={busy||["CANCELLED","CANCELLATION_REQUESTED"].includes(m.status)} onClick={()=>act({membershipId:m.id,action:"CANCEL"},"PATCH")}>Request cancellation</button></div></div>)}</>}</div>;
}


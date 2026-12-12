"use client";
import {MessagingInbox} from './messaging-inbox';
import {PetTint} from './family-pet-color';
import {SearchableSelect} from './searchable-select';
import {TypeFilters} from './type-filters';
import {StockHistory} from './stock-history';
import {emailDeliveryMessage} from '../lib/email-delivery-message';
import {MessageTemplatePicker} from './message-template-picker';
import {ReportsWorkspace} from './reports-workspace';
import {BusinessLibrary} from './business-library';
import {useModuleRefresh,useRetryOnReturn} from "./module-view";
import {employeeFetch} from "../lib/employee-fetch";
import {useEffect,useMemo,useState,useRef} from "react";
import {PetsWorkspace} from "./pets-workspace";
import {CatalogWorkspace} from "./catalog-workspace";
type Module="Pets"|"Messaging"|"Inventory"|"Reports";type Customer={id:string;firstName:string;lastName:string;email?:string|null;phones?:{number:string}[];pets?:{id?:string;name:string;breed?:string|null}[]};type Product={id:string;name:string;description?:string|null;sku:string|null;priceCents:number;quantity:number};type Communication={isCampaign?:boolean;id:string;customerId:string;channel:"SMS"|"EMAIL";direction:"INBOUND"|"OUTBOUND";body:string;createdAt:string;sentAt?:string|null;receivedAt?:string|null;deliveryStatus?:string;customer:{firstName:string;lastName:string}};
export function ModuleWorkspace({module,onOpenCustomer,onNewTicket,ticketCustomer}:{ticketCustomer?:Customer;module:Module;onOpenCustomer:(id:string)=>void;onNewTicket:()=>void}){const {revision:moduleRevision}=useModuleRefresh(module==='Messaging'?['/api/communications','/api/customers']:module==='Inventory'?['/api/products','/api/catalog','/api/ticket','/api/pos-operation']:[]);const loaded=useRef(false);const[stockHistory,setStockHistory]=useState<Product|null>(null);const[editInventory,setEditInventory]=useState(false);const[channels,setChannels]=useState(["SMS","EMAIL","CAMPAIGN"]);const[q,setQ]=useState(""),[data,setData]=useState<any[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(""),[customers,setCustomers]=useState<Customer[]>([]),[message,setMessage]=useState({customerId:ticketCustomer?.id||"",channel:"SMS",body:"",subject:""}),[notice,setNotice]=useState(""),[textingEnabled,setTextingEnabled]=useState(false);
 const [vendorsVisited,setVendorsVisited]=useState(false);
 const drafts=useRef(new Map<string,typeof message>());
 function selectConversation(id:string){
   if(id===message.customerId)return;
   drafts.current.set(message.customerId,message);
   setMessage(drafts.current.get(id)||{customerId:id,channel:textingEnabled?'SMS':'EMAIL',subject:'',body:''});
   setNotice('');
 }
 const retry=useRetryOnReturn(!!error&&!loaded.current);
 const campaignsOnly=channels.length===1&&channels[0]==='CAMPAIGN';
 const {revision:recipientRevision}=useModuleRefresh(module==='Messaging'&&!ticketCustomer?['/api/customers','/api/pets']:[]);
 useEffect(()=>{
  if(module!=='Messaging'||ticketCustomer)return;
  let cancelled=false;
  void employeeFetch('/api/customers/list?purpose=messaging').then(async r=>{
   if(!r.ok)throw Error('Could not load message recipients.');
   const result=await r.json();
   if(!cancelled)setCustomers(result.customers||[]);
  }).catch(e=>{if(!cancelled)setNotice(e.message)});
  return()=>{cancelled=true};
 },[module,ticketCustomer?.id,recipientRevision]);
 useEffect(()=>{
  if(module!=='Messaging'&&module!=='Inventory')return;
  let cancelled=false;
  setLoading(!loaded.current);setError('');
  const url=module==='Inventory'?'/api/products':'/api/communications?'+new URLSearchParams({
   ...ticketCustomer?.id?{customerId:ticketCustomer.id}:{},...campaignsOnly?{campaigns:'1'}:{}
  });
  void employeeFetch(url).then(async r=>{
   const d=await r.json();
   if(!r.ok)throw Error(d.error||'Could not load '+module.toLowerCase()+'.');
   if(cancelled)return;
   loaded.current=true;
   setData(module==='Messaging'?d.communications||[]:d.products||[]);
   if(module==='Messaging'){
    const enabled=d.textingEnabled===true;setTextingEnabled(enabled);
    if(!enabled)setMessage(v=>v.body?v:{...v,channel:'EMAIL'});
   }
  }).catch(e=>{if(!cancelled)setError(e.message)}).finally(()=>{if(!cancelled)setLoading(false)});
  return()=>{cancelled=true};
 },[module,moduleRevision,ticketCustomer?.id,campaignsOnly,retry]);
 const filtered=useMemo(()=>{const term=q.trim().toLowerCase();const rows=module==="Messaging"?data.filter(x=>channels.includes(x.isCampaign?"CAMPAIGN":x.channel)&&(!message.customerId||x.customerId===message.customerId)):data;if(!term)return rows;return rows.filter((x:any)=>`${x.firstName||x.name||x.customer?.firstName||""} ${x.lastName||x.sku||x.customer?.lastName||""} ${x.body||""} ${x.description||""} ${x.pets?.map((p:any)=>`${p.name} ${p.breed||""}`).join(" ")||""}`.toLowerCase().includes(term))},[data,q,module,channels,message.customerId]);
 const pendingSend=useRef(false);
 const [sending,setSending]=useState(false);
 async function sendMessage(){
  if(pendingSend.current)return;
  pendingSend.current=true;setSending(true);setNotice('');
  const sent=message;
  const same=(v:typeof message)=>v.customerId===sent.customerId&&v.body===sent.body&&v.channel===sent.channel&&v.subject===sent.subject;
  try{
    const r=await employeeFetch('/api/communications',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(sent)});
    const result=await r.json();
    if(!r.ok)throw Error(result.error||'Message could not be saved.');
    const stored=drafts.current.get(sent.customerId);
    if(stored&&same(stored))drafts.current.delete(sent.customerId);
    setMessage(v=>same(v)?{...v,body:'',subject:''}:v);
    setNotice(result.message||'Message saved to customer history.');
  }catch(e){setNotice(e instanceof Error?e.message:'Message could not be saved.');}
  finally{pendingSend.current=false;setSending(false);}
 }
 async function adjustStock(x:Product,delta:number){await employeeFetch("/api/products",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:x.id,quantity:Math.max(0,x.quantity+delta)})})}
 if(module==="Reports")return <ReportsWorkspace onNewTicket={onNewTicket}/>;
 const messagePets=(ticketCustomer||customers.find(c=>c.id===message.customerId))?.pets||[];
 if(module==="Messaging"){
 const composer=<div className="gp-settings-card" style={{marginBottom:12}}><h2>{ticketCustomer||!message.customerId?"New Message":"Reply"}</h2><div className="gp-responsive-form-grid" style={{display:"grid",gridTemplateColumns:"minmax(220px,1fr) 130px",gap:8}}>{ticketCustomer?<strong>{ticketCustomer.firstName} {ticketCustomer.lastName}</strong>:<SearchableSelect aria-label="Customer" value={message.customerId} onChange={e=>selectConversation(e.target.value)}><option value="">Select customer</option>{customers.map(c=><option key={c.id} value={c.id} data-description={c.pets?.map(p=>p.name).join(", ")}>{c.firstName} {c.lastName}</option>)}</SearchableSelect>}<select aria-label="Message channel" value={message.channel} onChange={e=>setMessage({...message,channel:e.target.value})}>{(textingEnabled||message.channel==="SMS")&&<option disabled={!textingEnabled}>SMS</option>}<option>EMAIL</option></select></div>{message.customerId&&<p data-customer-id={message.customerId}><strong>Dogs:</strong> {messagePets.length?messagePets.map((p,i)=><span key={p.id||i}>{i>0?", ":""}<PetTint id={p.id}>{p.name}</PetTint></span>):"No active dogs on this customer’s profile."}</p>}<MessageTemplatePicker customerId={message.customerId} channel={message.channel} onInsert={body=>setMessage(v=>v.customerId===message.customerId&&v.channel===message.channel?{...v,body:v.body?v.body+"\n"+body:body}:v)}/>{message.channel==="EMAIL"&&<label>Email subject (optional)<input maxLength={150} value={message.subject} onChange={e=>setMessage({...message,subject:e.target.value})}/></label>}<textarea aria-label="Message" style={{width:"100%",minHeight:90,marginTop:8}} value={message.body} onChange={e=>setMessage({...message,body:e.target.value})} placeholder="Message"/><button className="gp-btn primary" disabled={sending||loading||!!error||!message.customerId||!message.body.trim()||message.channel==="SMS"&&!textingEnabled} onClick={sendMessage}>Send / Save Message</button>{notice&&<span style={{marginLeft:10}}>{notice}</span>}</div>;
 if(!ticketCustomer)return <Shell title="Messaging" sub="">
   <MessagingInbox loading={loading} records={data} customers={customers} selected={message.customerId} channels={channels} onChannels={setChannels} error={error}
     onSelect={selectConversation} composer={composer} revision={moduleRevision} onOpenCustomer={onOpenCustomer}/>
 </Shell>;
 return <Shell embedded={!!ticketCustomer} title="Messaging" sub="Customer communication history stored with PoodleMeIn.">{error&&<ErrorBox text={error}/>}{composer}<Search value={q} setValue={setQ} placeholder="Search Customer or Message"/><TypeFilters label="Message Types" choices={[{value:"SMS",label:"Texts"},{value:"EMAIL",label:"Emails"},{value:"CAMPAIGN",label:"Campaigns"}]} selected={channels} onChange={setChannels}/>{<div className="gp-settings-card gp-message-history">{(filtered as Communication[]).slice(0,100).map(x=><button key={x.id} className="gp-customer-result" onClick={()=>onOpenCustomer(x.customerId)}><div><strong>{x.customer.firstName} {x.customer.lastName}</strong><span>{x.direction==="INBOUND"?"Received":x.deliveryStatus||"Recorded"} · {x.isCampaign?"Campaign · ":""}{x.channel} · {new Date(x.receivedAt||x.sentAt||x.createdAt).toLocaleString()}</span><span>{x.body}</span>{x.channel==='EMAIL'&&x.direction==='OUTBOUND'&&x.deliveryStatus&&<small>{emailDeliveryMessage(x.deliveryStatus)}</small>}</div><b>Open</b></button>)}{!loading&&!filtered.length&&<Empty text="No communications found."/>}</div>}</Shell>;
 }
 if(module==="Inventory"&&editInventory)return <><button className="gp-btn" onClick={()=>{setEditInventory(false)}}>Back to inventory</button><CatalogWorkspace kind="products"/></>;
 if(module==="Inventory")return <Shell title="Inventory" sub="Products, prices, and stock stored in the business database.">{stockHistory&&<StockHistory product={stockHistory} onClose={()=>setStockHistory(null)}/>}{error&&<ErrorBox text={error}/>}<div className="gp-inventory-actions"><button className="gp-btn" onClick={()=>setEditInventory(true)}>Edit products and stock</button><CatalogWorkspace kind="products" createOnly/>{notice&&<div className="gp-form-success">{notice}</div>}</div><details onToggle={e=>{if(e.currentTarget.open)setVendorsVisited(true)}}><summary>Vendors</summary>{vendorsVisited&&<BusinessLibrary kind="vendors" inventory={data as Product[]}/>}</details><Search value={q} setValue={setQ} placeholder="Search product or SKU"/>{<div className="gp-settings-card gp-inventory-list">{(filtered as Product[]).slice(0,100).map(x=><div key={x.id} className="gp-customer-result" style={{cursor:"default"}}><div><strong>{x.name}</strong><span>{x.sku||"SKU not set"}</span></div><div style={{display:"flex",gap:8,alignItems:"center"}}><button type="button" className="gp-btn" onClick={()=>setStockHistory(x)}>Stock history</button><strong>${(x.priceCents/100).toFixed(2)}</strong><button className="gp-btn" onClick={()=>adjustStock(x,-1)}>−</button><b>{x.quantity}</b><button className="gp-btn" onClick={()=>adjustStock(x,1)}>+</button></div></div>)}{!loading&&!filtered.length&&<Empty text="No products found."/>}</div>}</Shell>;
 return <PetsWorkspace/>}

function Search({value,setValue,placeholder}:{value:string;setValue:(v:string)=>void;placeholder:string}){return <input className="gp-search-input" value={value} onChange={e=>setValue(e.target.value)} placeholder={placeholder}/>}function Metric({label,value}:{label:string;value:string}){return <div className="gp-settings-card"><span className="gp-subtitle">{label}</span><h2 style={{marginBottom:0}}>{value}</h2></div>}function Empty({text}:{text:string}){return <div className="gp-search-empty">{text}</div>}function ErrorBox({text}:{text:string}){return <div className="gp-form-error" style={{marginTop:12}}>{text}</div>}function Shell({title,sub,children,embedded=false}:{title:string;sub:string;children:React.ReactNode;embedded?:boolean}){
 if(embedded)return <section className="gp-pos-messages" aria-label="Customer messages">{children}</section>;
 return <section className="gp-settings gp-module-workspace"><div className="gp-calendar-head"><div><h1 className="gp-title">{title}</h1>{sub&&<p className="gp-subtitle">{sub}</p>}</div></div>{children}</section>}

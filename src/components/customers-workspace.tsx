"use client";
import {CustomerTagFilters} from './customer-tag-filters';
import {CustomerIdentification,identificationFields} from "./customer-identification";
import {CustomerToolbarGroup,RecordOptions,ProfileDisplayPreferences,ProfileDisplayTable,profileScalar} from './profile-display-table';
import {customerColumns,customerDefaultColumns,type ProfileColumn} from '../lib/profile-display-fields';
import { useState } from "react";
import {CustomerAgreementTools} from './customer-agreement-tools';
import { CustomerProfile } from "@/src/components/customer-profile";
import { CustomerCreateWindow } from "@/src/components/customer-create-window";
import {useProfileList} from './use-profile-list';

type CustomerResult=Record<string,unknown>&{id:string;firstName:string;lastName:string;email:string|null;phones:{number:string;isPrimary:boolean}[];pets:{name:string}[]};

function customerCell(customer:CustomerResult,column:ProfileColumn){
 if(column.key==='address')return [customer.address1,customer.address2,customer.city,customer.state,customer.postalCode].filter(Boolean).join(', ')||'—';
 if((identificationFields as readonly string[]).includes(column.key))return <CustomerIdentification customer={customer} fields={[column.key]} showPetLabel={false}/>;
 return profileScalar(customer[column.key],column);
}

export function CustomersWorkspace({onCreateTicket}:{onCreateTicket:(customerId:string)=>void}){
 const[displayFields,setDisplayFields]=useState(customerDefaultColumns),[displayOptions,setDisplayOptions]=useState(customerColumns);
 const[query,setQuery]=useState("");const[selectedId,setSelectedId]=useState<string|null>(null);const[showCreate,setShowCreate]=useState(false);
 const [tagFilter,setTagFilter]=useState<{tagIds:string[];match:string}>({tagIds:[],match:'ANY'});
 const [limit,setLimit]=useState("50");

 const searchQuery=query.trim().length>=2 ? query.trim() : "";

 const params = new URLSearchParams({q: searchQuery, limit});
 for (const id of tagFilter.tagIds) params.append('tag', id);
 params.set('tagMatch', tagFilter.match);
 const {rows: results, loading: searching, error: listError} = useProfileList<CustomerResult>(
   `/api/customers/search?${params}`, 'customers', searchQuery ? 200 : 0
 );
 return <><section className="gp-calendar gp-record-list gp-customers-workspace"><header className="gp-record-head"><h1 className="gp-title">Customers</h1><input aria-label="Search customers" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Phone, customer name, email, or pet" className="gp-search-input"/><button type="button" className="gp-btn primary" title="New Customer" aria-label="New Customer" onClick={()=>setShowCreate(true)}>+</button><RecordOptions><ProfileDisplayPreferences endpoint="/api/customer-display" title="Customer display fields" fields={displayFields} options={displayOptions} onChange={(fields,options)=>{setDisplayFields(fields);setDisplayOptions(options)}}/><label>Customers to display{" "}<select value={limit} onChange={e=>setLimit(e.target.value)}>{["50","100","200","all"].map(size=><option key={size} value={size}>{size==="all"?"All":size}</option>)}</select></label><CustomerToolbarGroup label={tagFilter.tagIds.length ? "Filters (" + tagFilter.tagIds.length + ")" : "Filters"}>
  <CustomerTagFilters onChange={setTagFilter}/>
 </CustomerToolbarGroup>
 <CustomerToolbarGroup label="Agreements"><CustomerAgreementTools/></CustomerToolbarGroup></RecordOptions></header><div className="gp-record-body">{listError&&<div className="gp-search-empty" role="alert">{listError}</div>}{searching&&<p role="status">Searching customers…</p>}<ProfileDisplayTable label={searchQuery?"Matching customers":"Customers"} rows={results} fields={displayFields} options={displayOptions} busy={searching} name={customer=>customer.firstName+" "+customer.lastName} render={customerCell} onOpen={customer=>setSelectedId(customer.id)}/>{!searching&&!results.length&&!listError&&<div className="gp-search-empty">{searchQuery?"No matching customers found.":"No customers to display."}</div>}</div></section>{selectedId&&<><CustomerProfile customerId={selectedId} onClose={()=>setSelectedId(null)} onNewAppointment={id=>{setSelectedId(null);onCreateTicket(id)}} onCreateTicket={id=>{setSelectedId(null);onCreateTicket(id)}}/></>}{showCreate&&<CustomerCreateWindow onClose={()=>setShowCreate(false)}/>}</>}

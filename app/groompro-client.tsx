"use client";
// SHOP WORKSPACE STARTS HERE
import {TestingGuide} from "../src/components/testing-guide";
import {PickupNotices} from "../src/components/pickup-notices";
import {FamilyPetColors} from '../src/components/family-pet-color';
import {VisualLayoutProvider} from '../src/components/visual-layout-studio';
import '../src/components/visual-layout-studio.css';
import {HelpfulHints} from '../src/components/help-popup';
import {AppNavigation} from "../src/components/app-navigation";
import {ActionMessage} from "../src/components/action-message";
import {OfflineIndicator} from "../src/components/offline-indicator";
import {clearShift,preparedShiftScopes} from '../src/lib/offline-pin-device';
import {offlineBootstrap,stopOfflineAccess} from "../src/lib/offline-device";
import {IntegrationRefresh} from "../src/components/integration-refresh";
import {returnToGroomPro} from '../src/lib/return-to-groompro';
import {businessId,platformUserPrefix} from '../src/lib/business-context';
import {isPlatformRole} from '../src/lib/roles';
import {employeeName} from "../src/lib/employee-name";
import {EmployeeActivity} from "../src/components/employee-activity";
import {ModuleView} from "../src/components/module-view";
import {visibleModules,FeatureSetting} from "../src/lib/module-navigation";
import {useWhiteboardDisplay} from '../src/components/use-whiteboard-display';
import {useEffect,useState,useRef,useCallback} from "react";
import {StaffAvailabilitySettings} from "../src/components/staff-availability-settings";
import {CatalogWorkspace} from "../src/components/catalog-workspace";
import {employeeFetch,requestEmployeePin,clearEmployeeReads} from "../src/lib/employee-fetch";
import {WindowLayoutScope} from '../src/components/floating-editor-window';
import {ActionPin} from "../src/components/action-pin";
import {CalendarWorkspace} from "../src/components/calendar-workspace";
import {CustomersWorkspace} from "../src/components/customers-workspace";
import {CustomerCreateWindow} from "../src/components/customer-create-window";
import {CustomerProfile} from "../src/components/customer-profile";
import {PosTicketWindow} from "../src/components/pos-ticket-window";
import {WaitlistNotices} from '../src/components/waitlist-notices';
import {StaffTaskNotices} from '../src/components/staff-task-notices';
import {FloatingEditorWindow} from '../src/components/floating-editor-window';
import {StaffTasks} from '../src/components/staff-tasks';
import {TicketsWorkspace} from "../src/components/tickets-workspace";
import {Whiteboard} from "../src/components/whiteboard";
import {Settings} from "../src/components/settings";
import {ModuleWorkspace} from "../src/components/module-workspaces";
import {MasterAdministration} from '../src/components/master-administration';
import {WORKSPACE_MODULES,PLATFORM_WORKSPACE_MODULES} from '../src/lib/module-catalog';
const modules=[...WORKSPACE_MODULES,...PLATFORM_WORKSPACE_MODULES] as const;
type Module=typeof modules[number];
type Employee={id:string;firstName:string;lastName:string;role:string;active:boolean};
import {OfflineShiftGate} from '../src/components/offline-shift-gate';
export default function Home(){return <OfflineShiftGate><ShopWorkspace/></OfflineShiftGate>}
function ShopWorkspace(){
 // Register on first visit so the browser can offer installation before employee sign-in.
 useEffect(()=>{if(window.isSecureContext && 'serviceWorker' in navigator)
   void navigator.serviceWorker.register('/groompro-offline-worker.js').catch(()=>{});
 },[]);
 const[guideOpen,setGuideOpen]=useState(false),[guideVisited,setGuideVisited]=useState(false);
 const[findCustomer,setFindCustomer]=useState<any>(null);
 useEffect(()=>{const find=(event:Event)=>{const detail=(event as CustomEvent).detail;setFindCustomer({...detail,request:Date.now()});};window.addEventListener('groompro:find-customer-field',find);return()=>window.removeEventListener('groompro:find-customer-field',find)},[]);
 const[brand,setBrand]=useState('Poodle Me In');
 useEffect(()=>{
  const controller=new AbortController();
  fetch('/api/platform-brand',{signal:controller.signal,cache:'no-store'}).then(r=>r.json()).then(d=>{if(d.name&&!controller.signal.aborted)setBrand(d.name)}).catch(()=>{});
  const changed=(event:Event)=>setBrand((event as CustomEvent).detail.name);
  window.addEventListener('groompro:brand-changed',changed);
  return()=>{controller.abort();window.removeEventListener('groompro:brand-changed',changed)};
 },[]);
 useEffect(()=>{document.title=brand},[brand]);

 const [scope,setScope]=useState(''),[employeeScope,setEmployeeScope]=useState('anonymous');const scopeRef=useRef(''),employeeScopeRef=useRef('anonymous');
 useEffect(()=>{setFindCustomer(null);setGuideOpen(false);setGuideVisited(false)},[scope,employeeScope]);
 const[calendarShortcut,setCalendarShortcut]=useState<{view:'Day'|'Week'|'Map'}>();
 const[requestsOnly,setRequestsOnly]=useState(false);
 const[posPanel,setPosPanel]=useState("Items");
 const navigationRef=useRef<{key?:number;active:string}>({active:"Calendar"});const ticketSequence=useRef(0),openTicketRef=useRef<(id?:string,date?:Date,customerId?:string,employeeId?:string,fromHistory?:boolean)=>void>(()=>{});const[openTickets,setOpenTickets]=useState<{ticketId?:string;date:Date;customerId?:string;employeeId?:string;focusPet?:{id:string};key:number}[]>([]);
 const[posTicket,setPosTicket]=useState<{ticketId?:string;date:Date;customerId?:string;employeeId?:string;focusPet?:{id:string};key:number}|null>(null);
 const[calendarRevision,setCalendarRevision]=useState(0);
 const[scheduledCalendarDate,setScheduledCalendarDate]=useState<string>();
 useEffect(()=>{const navigate=(event:Event)=>{const date=(event as CustomEvent).detail?.date;if(date)setScheduledCalendarDate(date)};window.addEventListener('groompro:calendar-date',navigate);return()=>window.removeEventListener('groompro:calendar-date',navigate)},[]);
 const[whiteboardDate,setWhiteboardDate]=useState<Date>(()=>new Date());
 const[business,setBusiness]=useState<{id:string;name:string}|null>(null);
 const[contextReady,setContextReady]=useState(false),[contextError,setContextError]=useState("");
 const [taskOwner,setTaskOwner]=useState('');
 const[active,setActive]=useState<Module>("Calendar"),[employee,setEmployee]=useState<Employee|null>(null),[customer,setCustomer]=useState<string|null>(null),[createCustomer,setCreateCustomer]=useState(false),[features,setFeatures]=useState<FeatureSetting[]>([]);
 useEffect(()=>{let cancelled=false;async function initialize(){
  const resumeOffline=async()=>{
   const saved=await offlineBootstrap().catch(()=>null);
   if(cancelled)return false;
   if(!saved){
     if(!cancelled&&(await preparedShiftScopes()).length){clearShift();window.dispatchEvent(new Event('pmi:shift-changed'));return true}
     return false;
   }
   const key=saved.scope.tenantId+':'+saved.scope.locationId;
   scopeRef.current=key;setScope(key);signedIn(saved.employee as Employee);setFeatures(saved.features);setContextReady(true);
   return true;
  };
  try{if(!navigator.onLine&&await resumeOffline())return;const r=await fetch("/api/setup/context",{cache:"no-store"});if(r.status>=400&&r.status<500&&r.status!==408&&r.status!==429){const denied=await r.json().catch(()=>({}));if(!cancelled)setContextError(denied.error||'Business access could not be verified.');return;}const d=await r.json();if(!r.ok && d?.code==="BUSINESS_HOST_ROUTING"){if(!cancelled)setContextError(d.error||"This shop address could not be verified.");return;}if(!r.ok)throw new Error(d.error||"Business setup could not be checked.");if(d.setupRequired){window.location.replace("/setup");return}if(cancelled)return;setBusiness(d.tenant||null);setContextReady(true);fetch("/api/employee/session").then(r=>r.ok?r.json():{employee:null}).then(d=>signedIn(d.employee||null)).catch(()=>{});fetch("/api/features").then(r=>r.ok?r.json():{features:[]}).then(d=>{setFeatures(d.features||[])}).catch(()=>{});}catch(e){if(!await resumeOffline()&&!cancelled)setContextError(e instanceof Error?e.message:"Business setup could not be checked.")}}initialize();return()=>{cancelled=true}},[]);
 const [posInFront,setPosInFront]=useState(false);
 useEffect(()=>{
  const activate=(event:PointerEvent)=>{
   const target=event.target;
   if(!(target instanceof Element))return;
   if(target.closest('[data-pos-window-group]'))setPosInFront(true);
   else if(target.closest('.gp-customer-profile-head,.gp-pet-window,.gp-editor-window'))setPosInFront(false);
  };
  document.addEventListener('pointerdown',activate,true);
  return()=>document.removeEventListener('pointerdown',activate,true);
 },[]);
 const [followCalendarTickets,setFollowCalendarTickets]=useState(true);
 const [openedFrom,setOpenedFrom]=useState<Module|null>(null);
 useEffect(()=>{
  let current=true,request=0;
  async function read(){
   const version=++request;
   try{const r=await employeeFetch('/api/workflow-settings');if(!r.ok)return;
    const data=await r.json();if(current&&version===request)setFollowCalendarTickets(data.settings?.posLayout?.followCalendarTickets!==false);
   }catch{}
  }
  setFollowCalendarTickets(true);if(scope)void read();
  window.addEventListener('groompro:appearance-changed',read);
  return()=>{current=false;window.removeEventListener('groompro:appearance-changed',read)};
 },[scope,employee?.id]);
 useEffect(()=>{setOpenedFrom(module=>module===active?module:null)},[active]);
 const visibleTicket=(!followCalendarTickets||active==='Calendar'||active==='Tickets'||openedFrom===active)?posTicket:null;
 const openTicket=(id?:string,date=new Date(),customerId?:string,employeeId?:string,fromHistory=false,petId?:string)=>{setOpenedFrom(active);setPosInFront(fromHistory);if(!fromHistory)setCustomer(null);const existing=id?openTickets.find(t=>t.ticketId===id):undefined;const next=existing||{ticketId:id,date,customerId,employeeId,key:++ticketSequence.current};const editor=petId?{...next,focusPet:{id:petId}}:next;if(!existing)setOpenTickets(t=>[...t,editor]);else if(petId)setOpenTickets(t=>t.map(v=>v.key===editor.key?editor:v));setPosTicket(editor)};const newForCustomer=(id:string)=>openTicket(undefined,new Date(),id);
 openTicketRef.current=openTicket;
 useEffect(()=>{const handler=(event:Event)=>{const d=(event as CustomEvent).detail||{};openTicketRef.current(d.ticketId,new Date(),d.customerId,undefined,d.fromPetHistory===true)};window.addEventListener("groompro:open-ticket",handler);return()=>window.removeEventListener("groompro:open-ticket",handler)},[]);
 useEffect(()=>{window.dispatchEvent(new CustomEvent('groompro:ticket-window-active',{detail:{active:!!visibleTicket}}))},[visibleTicket]);
 const closeTicket=()=>{setPosTicket(null)};
 const signedIn=useCallback((next:Employee|null)=>{setEmployee(next);if(!next){void stopOfflineAccess();return;}const key=`${next.id}:${next.role}`;if(employeeScopeRef.current!=='anonymous'&&employeeScopeRef.current!==key){clearEmployeeReads();setOpenTickets([]);setPosTicket(null);setCustomer(null);setCreateCustomer(false);setEmployeeScope(key)}employeeScopeRef.current=key},[]);
 const expireEmployee=useCallback(()=>signedIn(null),[signedIn]);
 useEffect(()=>{let cancelled=false;const check=async()=>{try{const r=await fetch('/api/ui-context',{cache:'no-store'});if(!r.ok)return;const d=await r.json(),key=`${d.tenantId}:${d.locationId}`;if(cancelled)return;if(scopeRef.current&&scopeRef.current!==key){clearEmployeeReads();setOpenTickets([]);setPosTicket(null);setCustomer(null);setCreateCustomer(false);setScheduledCalendarDate(undefined);setWhiteboardDate(new Date());window.dispatchEvent(new Event("groompro:clear-messages"));setActive('Calendar')}(await import('../src/lib/offline-pin-device')).noteShop(d.tenantId,d.locationId);scopeRef.current=key;setScope(key)}catch{}};void check();window.addEventListener('focus',check);window.addEventListener('groompro:context-changed',check);return()=>{cancelled=true;window.removeEventListener('focus',check);window.removeEventListener('groompro:context-changed',check)}},[employee?.id]);
 navigationRef.current={key:visibleTicket?.key,active};
 useEffect(()=>{const refresh=()=>fetch('/api/features').then(r=>r.json()).then(d=>setFeatures(d.features||[]));window.addEventListener('groompro:features-changed',refresh);window.addEventListener('groompro:identity-changed',refresh);return()=>{window.removeEventListener('groompro:features-changed',refresh);window.removeEventListener('groompro:identity-changed',refresh)}},[]);
 useEffect(()=>{const handler=(event:Event)=>{const name=(event as CustomEvent).detail?.module;if(name==='Testing Guide'){setGuideVisited(true);setGuideOpen(true)}else if(modules.includes(name)&&name!=='Settings')setActive(name);else if(name==='Customer Profile'||name==='Pet Profile')setActive('Customers');else if(name==='Employee'||name==='Booking asset'||name?.endsWith('shift'))setActive('Schedule');else if(name==='POS Ticket')setActive('Calendar');else {const target=({'Service editor':'Services','Product editor':'Products','Package editor':'Packages','VIP editor':'VIP Memberships'} as any)[name];if(target)setActive(target)}};window.addEventListener('groompro:visual-navigate',handler);return()=>window.removeEventListener('groompro:visual-navigate',handler)},[]);
 const [returningHome,setReturningHome]=useState(false);
 const inTenantBusiness=businessId(business?.id);
 const canReturnHome=inTenantBusiness&&(!employee||(isPlatformRole(employee.role)&&employee.id.startsWith(platformUserPrefix)));
 async function returnHome(){
  setReturningHome(true);
  try{
   await returnToGroomPro(Boolean(employee));
   window.location.reload();
  }catch(error){
   setReturningHome(false);
   window.dispatchEvent(new CustomEvent('groompro:save-error',{detail:{message:(error as Error).message}}));
  }
 }
 const canAdminister=isPlatformRole(employee?.role);
 const allowed=[...visibleModules(WORKSPACE_MODULES,features),...(canAdminister?PLATFORM_WORKSPACE_MODULES:[])];
 const openWhiteboard=useCallback(()=>setActive('Whiteboard'),[]);
 const boardDisplay=useWhiteboardDisplay(scope,contextReady&&allowed.includes('Whiteboard'),openWhiteboard);
 useEffect(()=>{if(active==='Master Administration'&&!canAdminister)setActive('Calendar')},[active,canAdminister]);
 if(!contextReady)return <main style={{padding:32}}><h1><img className="pmi-wordmark" src="/icons/poodlemein-wordmark.png" alt="Poodle Me In"/></h1><p>{contextError||"Opening your business…"}</p>{contextError&&<a href="/setup">Open setup</a>}</main>;
 return <VisualLayoutProvider key={scope+':'+employeeScope} scope={scope+':'+employeeScope}><FamilyPetColors scope={scope}><HelpfulHints excluded={active==="Whiteboard"}><WindowLayoutScope scope={employee&&scope?`${scope}:${employee.id}`:''}><div data-module={active} data-whiteboard-only={active==="Whiteboard"&&boardDisplay.enabled} className={`gp-shell ${active==="Whiteboard"?"gp-whiteboard-shell":""}`}><IntegrationRefresh key={employee?.id||'anonymous'} scope={scope} enabled={!!employee}/><EmployeeActivity employee={employee} scope={scope} onExpired={expireEmployee} onEmployeeChange={signedIn}/><ActionMessage/><PickupNotices scope={scope}/><header data-business-name={business?.name||brand} className="gp-topbar"><div className="gp-brand" title={business?.name||brand}>{business?.id.startsWith("pilot_")?business.name:brand==="Poodle Me In"?<img className="pmi-wordmark" src="/icons/poodlemein-wordmark.png" alt="Poodle Me In"/>:brand}</div>{canReturnHome&&<button type="button" className="gp-module" disabled={returningHome} onClick={()=>void returnHome()}>Back to Poodle Me In</button>}<OfflineIndicator key={scope+':'+(employee?.id||'')} scope={scope} employeeId={employee?.id}/><button type="button" className="gp-switch gp-header-employee" title={employee?employeeName(employee):undefined} onClick={()=>void requestEmployeePin(employee?'SWITCH':'SIGN_IN')}>{employee&&<span className="gp-status-dot" aria-hidden="true"/>}<span>{employee?employeeName(employee):"PIN"}</span></button><AppNavigation featureCatalog={features} role={employee?.role} modules={allowed} active={active}
 onSelect={module=>{if(module==='Testing Guide'){setGuideVisited(true);setGuideOpen(true);return}setRequestsOnly(false);setActive(module)}}
 onCalendarView={view=>{setActive('Calendar');setCalendarShortcut({view})}}
 onRequests={()=>{setRequestsOnly(true);setActive('Tickets')}}/></header><main className="gp-main">{employee&&active!=='Whiteboard'&&allowed.includes('Tickets')&&<WaitlistNotices key={scope+':waitlist:'+employee.id} onOpen={()=>{setRequestsOnly(true);setActive('Tickets');requestAnimationFrame(()=>document.querySelector('[data-waitlist]')?.scrollIntoView({block:'start'}))}}/>}{employee&&active!=='Whiteboard'&&allowed.includes('Schedule')&&<StaffTaskNotices key={scope+':'+employee.id} employeeId={employee.id} onOpenTasks={()=>{setActive('Schedule');setTaskOwner(scope+':'+employee.id)}}/>}
 {modules.filter(m=>allowed.includes(m)).map(m=><ModuleView key={`${scope}:${employeeScope}:${m}`} active={active===m} name={m}>
 {(["Services","Products","Packages","VIP Memberships"] as string[]).includes(m)&&<CatalogWorkspace kind={m==="Services"?"services":m==="Products"?"products":m==="Packages"?"packages":"plans"}/>}

 {m==="Calendar"&&<CalendarWorkspace activeTicketId={openTickets.find(t=>t.key===visibleTicket?.key)?.ticketId} employeeRole={employee?.role} viewShortcut={calendarShortcut} onWhiteboardPrepared={date=>setWhiteboardDate(new Date(date+"T12:00:00"))} requestedDate={scheduledCalendarDate} refreshKey={calendarRevision} onSlot={(date,resource)=>{if(!navigationRef.current.key)return false;window.dispatchEvent(new CustomEvent('groompro:calendar-slot',{detail:{date,resource}}));return true}} onNewTicket={(date,employeeId)=>openTicket(undefined,date,undefined,employeeId)} onOpenTicket={(id,petId)=>openTicket(id,undefined,undefined,undefined,false,petId)}/>}
 {m==="Customers"&&<CustomersWorkspace onCreateTicket={newForCustomer}/>}
 {m==="Tickets"&&<TicketsWorkspace onOpenCustomer={id=>setCustomer(id)} requestsOnly={requestsOnly} refreshKey={calendarRevision} date={new Date()} onOpenTicket={id=>openTicket(id)} onNewTicket={()=>openTicket()}
   draftActions={openTickets.filter(editor=>!editor.ticketId && editor.key!==visibleTicket?.key).map(editor=>(
    <button key={editor.key} className="gp-btn" onClick={()=>{
     setOpenedFrom("Tickets");
     setPosInFront(false);
     setCustomer(null);
     setPosTicket(editor);
    }}>
     Resume draft {editor.key} · {editor.date.toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})}
    </button>
   ))}
  />}
 {m==="Whiteboard"&&<section className="gp-whiteboard-host" style={{height:"calc(100vh - 140px)",minHeight:400,background:"var(--gp-secondary)"}}><Whiteboard date={whiteboardDate} boardOnly={boardDisplay.enabled} onBoardOnlyChange={boardDisplay.change}/></section>}
 {m==="Schedule"&&<section className="gp-settings"><h1 className="gp-title">Schedule</h1><StaffAvailabilitySettings key={scope+':'+(employee?.id||'')} taskOpen={!!employee&&taskOwner===scope+':'+employee.id} onToggleTask={employee?()=>setTaskOwner(current=>current===scope+':'+employee.id?'':scope+':'+employee.id):undefined}/>{active==='Schedule'&&employee&&taskOwner===scope+':'+employee.id&&<FloatingEditorWindow windowKey="schedule-staff-tasks" avoidOnOpen="[data-staff-task-toggle]" title="Staff tasks" onClose={()=>setTaskOwner('')}><StaffTasks/></FloatingEditorWindow>}</section>}
 {m==="Settings"&&<Settings featureCatalog={features} role={employee?.role} campaignAccess={features.some(f=>(f.code||f.featureCode)==="VISUAL_CAMPAIGNS"&&f.enabled===true)&&!features.some(f=>(f.code||f.featureCode)==="MESSAGING"&&f.enabled===false)}/>}
 {m==='Master Administration'&&canAdminister&&<MasterAdministration employeeRole={employee?.role} onOpenWorkspace={()=>setActive('Calendar')}/>}
 {(m==="Pets"||m==="Messaging"||m==="Inventory"||m==="Reports")&&<ModuleWorkspace module={m} onOpenCustomer={id=>setCustomer(id)} onNewTicket={()=>openTicket()}/>}
 </ModuleView>)} </main>{guideVisited&&<div hidden={!guideOpen} style={guideOpen?{display:"contents"}:{display:"none"}}><TestingGuide onClose={()=>setGuideOpen(false)}/></div>}<ActionPin onSignedIn={signedIn}/>
 {openTickets.map(editor=><div data-pos-window-group="" key={editor.key} hidden={visibleTicket?.key!==editor.key} style={visibleTicket?.key===editor.key?(posInFront?{position:'relative',zIndex:80}:{display:'contents'}):{display:'none'}}><PosTicketWindow focusPet={editor.focusPet} messagingEnabled={allowed.includes("Messaging")} preferredPanel={posPanel} onPanelChange={setPosPanel} active={visibleTicket?.key===editor.key} ticketId={editor.ticketId} date={editor.date} initialEmployeeId={editor.employeeId} initialCustomerId={editor.customerId} onClose={()=>{setPosTicket(current=>current?.key===editor.key?null:current)}} onScheduled={date=>{if(navigationRef.current.key===editor.key&&navigationRef.current.active!=="Calendar"){setActive("Calendar")}}} onSaved={id=>{window.dispatchEvent(new CustomEvent('groompro:ticket-changed',{detail:{ticketId:id}}));setOpenTickets(all=>all.map(t=>t.key===editor.key?{...t,ticketId:id}:t));setCalendarRevision(v=>v+1)}}/></div>)} {createCustomer&&<CustomerCreateWindow onClose={()=>setCreateCustomer(false)}/>}{customer&&<CustomerProfile customerId={customer} onClose={()=>setCustomer(null)} onNewAppointment={newForCustomer} onCreateTicket={newForCustomer}/>}
 {findCustomer&&<CustomerProfile key={findCustomer.request} customerId={findCustomer.customerId} initialPetId={findCustomer.petId} initialDestination={findCustomer.entry} onClose={()=>setFindCustomer(null)}/>}
 </div></WindowLayoutScope></HelpfulHints></FamilyPetColors></VisualLayoutProvider>;
}
// SHOP WORKSPACE ENDS HERE

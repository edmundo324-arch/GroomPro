"use client";
// REPORTS WORKSPACE STARTS HERE
import {helpfulError} from '../lib/human-communication';
import {CustomRuleResultsReport} from './custom-rule-results-report';
import {DepositsReport} from './deposits-report';
import {VoidsReport} from './voids-report';
import {AccountChangesReport} from './account-changes-report';
import {RefundReport} from './refund-report';
import {MembershipActivityReport} from './membership-activity-report';
import {MembershipEnrollmentReport} from './membership-enrollment-report';
import {PaymentRecordsReport} from './payment-records-report';
import {CareStageReport} from './care-stage-report';
import {MembershipPaymentsReport} from './membership-payments-report';
import {LocationComparisonReport} from './location-comparison-report';
import {ScheduledReports} from './scheduled-reports';
import {PrepaidReport} from './prepaid-report';
import {GiftCardReport} from './gift-card-report';
import {BookingRecoveryReport} from './booking-recovery-report';
import {InventoryReport,ProductCostReport} from './inventory-report';
import "./business-tools.css";
import {useEffect,useState} from 'react';
import {employeeFetch} from '../lib/employee-fetch';
import {reconciliationMeasures} from '../lib/report-reconciliation';
import {printableReport} from '../lib/report-print';
import {useModuleRefresh,useRetryOnReturn} from './module-view';
import {reportCsv} from '../lib/report-export';
import {MessageDeliveryReport} from './message-delivery-report';
import {CustomerSalesReport} from './customer-sales-report';
import {CustomerOutcomesReport} from './customer-outcomes-report';
import {AppointmentVolumeReport} from './appointment-volume-report';
import {ReceivablesReport} from './receivables-report';
import {SalesBreakdownReport} from './sales-breakdown-report';
import {ProductivityReport} from './productivity-report';
import {EmployeeWorkReport} from './employee-work-report';
import {HelpPopup} from './help-popup';
const day=(d:Date)=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const money=(c:number)=>'$'+((c||0)/100).toFixed(2);
export function ReportsWorkspace({onNewTicket}:{onNewTicket:()=>void}){
 const {revision}=useModuleRefresh(['/api/ticket','/api/pos-operation','/api/payment','/api/time-clock','/api/customers/account','/api/products']);
 const [showSchedules,setShowSchedules]=useState(false);
 const [reload,setReload]=useState(0);
 const [locations,setLocations]=useState<{id:string;name:string}[]>([]),[locationId,setLocationId]=useState('');
 const [from,setFrom]=useState(()=>day(new Date())),[through,setThrough]=useState(()=>day(new Date(Date.now()+13*86400000))),[compare,setCompare]=useState(false),[data,setData]=useState<any>(null),[error,setError]=useState('');
 const locationRetry=useRetryOnReturn(!!error&&!locations.length);
 const reportRetry=useRetryOnReturn(!!error&&!!locationId&&!data);
 useEffect(()=>{let live=true;setError('');employeeFetch('/api/reports?locations=1').then(async r=>{const d=await r.json();if(!r.ok)throw Error(d.error);if(live){setLocations(d.locations);setLocationId(d.selected||(d.locations.length===1?d.locations[0].id:''))}}).catch(e=>{if(live)setError(e.message)});return()=>{live=false}},[locationRetry]);
 useEffect(()=>{setData(null)},[from,through,compare,locationId]);
 useEffect(()=>{if(!locationId||!from||!through)return;let stale=false;setError('');employeeFetch('/api/reports?locationId='+encodeURIComponent(locationId)+'&from='+from+'&through='+through+'&compare='+compare).then(async r=>{const d=await r.json();if(!r.ok)throw Error(d.error);if(!stale)setData(d)}).catch(e=>{if(!stale)setError(e.message)});return()=>{stale=true}},[from,through,compare,locationId,reload,revision,reportRetry]);
 function exportReport(){if(!data)return;const url=URL.createObjectURL(new Blob([reportCsv(data,locations.find(l=>l.id===locationId)?.name||locationId)],{type:'text/csv;charset=utf-8'}));const link=document.createElement('a');link.href=url;link.download=`PoodleMeIn-report-${from}-${through}.csv`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 function printReport(){if(!data)return;const preview=window.open('about:blank','_blank');if(!preview){setError('Allow a new tab to open the printable report, then choose Print report again.');return;}preview.opener=null;preview.document.open();preview.document.write(printableReport(data,locations.find(l=>l.id===locationId)?.name||locationId));preview.document.close();}
 function preset(value:string){const start=new Date(),end=new Date();if(value==='week'){start.setDate(start.getDate()-start.getDay());end.setTime(+start);end.setDate(end.getDate()+6)}if(value==='month'){start.setDate(1);end.setMonth(end.getMonth()+1,0)}if(value==='quarter'){start.setMonth(Math.floor(start.getMonth()/3)*3,1);end.setFullYear(start.getFullYear(),start.getMonth()+3,0)}if(value==='year'){start.setMonth(0,1);end.setMonth(11,31)}if(value==='forecast')end.setDate(end.getDate()+13);setFrom(day(start));setThrough(day(end));}
 const metrics=[['Appointments','appointments',false],['Projected sales','projectedSalesCents',true],['Payments collected','collectedCents',true],['Closed-ticket sales','closedSalesCents',true],['Tips on closed tickets','tipsCents',true],['VIP memberships started','membershipStarts',false],['VIP memberships ended','membershipEnds',false]] as const;
 return <section className="gp-settings-card gp-business-tools" data-module-name="Reports"><h1>Reports</h1><button type="button" className="gp-btn" onClick={()=>setShowSchedules(true)}>Scheduled staff reports</button>{showSchedules&&<ScheduledReports onClose={()=>setShowSchedules(false)}/>}<button type="button" className="gp-btn" onClick={()=>setReload(v=>v+1)}>Refresh report</button><button className="gp-btn" onClick={exportReport} disabled={!data}>Export CSV</button><button className="gp-btn" onClick={printReport} disabled={!data}>Print report</button><HelpPopup label="Export report">Save the report shown here for a spreadsheet. The file includes its location, dates and any previous-period comparison. A saved offline report keeps its original snapshot date.</HelpPopup><div className="gp-responsive-form-grid">{locations.length>1&&<label>Location<select value={locationId} onChange={e=>setLocationId(e.target.value)}><option value="">Choose location</option>{locations.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></label>}<div className="gp-date-pair"><label>From<input type="date" value={from} onInput={e=>setFrom(e.currentTarget.value)} onChange={e=>setFrom(e.target.value)}/></label><label>To<input type="date" value={through} onInput={e=>setThrough(e.currentTarget.value)} onChange={e=>setThrough(e.target.value)}/></label></div><label>Period<select value="" onChange={e=>preset(e.target.value)}><option value="">Choose period</option>{['day','week','month','quarter','year','forecast'].map(x=><option key={x} value={x}>{x==='forecast'?'Next 14 days':x}</option>)}</select></label><label><input type="checkbox" checked={compare} onChange={e=>setCompare(e.target.checked)}/>Compare previous period</label></div><details className="gp-report-guidance"><summary>Report Dates and Offline History</summary><p>While connected, PoodleMeIn prepares this shop’s full reporting history on this device. After preparation finishes, you can choose new date ranges offline. Previously opened reports remain available if preparation is interrupted.</p><p>Dates use the location’s time zone. Payments use the payment date; sales, tips and commissions use the ticket’s closing date. Closed-ticket sales exclude sales tax and tips. Forecasts use appointment dates. Memberships and referrals cover all customer records you can access, rather than only appointments at the selected location.</p></details>{error&&<p role="alert">{helpfulError(error)}</p>}{data?.offlineReport&&<p role="status">Reporting history saved {new Date(data.offlineSavedAt).toLocaleString()}. {data.offlinePendingAppointments?`${data.offlinePendingAppointments} appointment(s) waiting to sync are included in appointment counts, forecasts and planned productivity. Financial reports use saved payments and closed tickets.`:'No pending appointment changes are included.'} Other changes after that snapshot are not included.</p>}
 <table style={{width:'100%'}}><thead><tr><th>Measure</th><th>Selected period</th>{compare&&<th>Previous period</th>}</tr></thead><tbody>{metrics.map(([name,key,currency])=><tr key={key}><th style={{textAlign:'left'}}>{name}</th><td>{data?(currency?money(data[key]):data[key]):''}</td>{compare&&<td>{data?.previous?(currency?money(data.previous[key]):data.previous[key]):''}</td>}</tr>)}</tbody></table>
 <h2>Reconciliation<HelpPopup label="Reconciliation">Compare prior customer balance collections with the existing report totals. This section does not change any ticket, payment or saved report calculation.</HelpPopup></h2><p>Balance collections use recorded account-ledger entries linked to payments made in this period. Closed-ticket lines use the closing date, so these two groups may cover different tickets. Other payments include tax and tips and are not a measure of new service sales. Unlinked older settlements cannot be identified here.</p><table><thead><tr><th>Measure</th><th>Selected period</th>{compare&&<th>Previous period</th>}</tr></thead><tbody>{reconciliationMeasures.map(([name,key])=><tr key={key}><th style={{textAlign:'left'}}>{name}</th><td>{data?.reconciliation?money(data.reconciliation[key]):''}</td>{compare&&<td>{data?.previous?.reconciliation?money(data.previous.reconciliation[key]):''}</td>}</tr>)}</tbody></table>{data&&!data.reconciliation&&<p>This saved report predates reconciliation. Open the same report online to include it.</p>}
 <h2>Service sales<HelpPopup label="Service sales">Booked service-line amounts on tickets closed in this period, after line discounts and before ticket tax and tips. This does not allocate partial payments to individual services.</HelpPopup></h2><table><thead><tr><th>Service</th><th>Quantity</th><th>Amount</th>{compare&&<><th>Previous quantity</th><th>Previous amount</th></>}</tr></thead><tbody>{comparisonRows(data?.serviceSales,data?.previous?.serviceSales).map((r:any,i:number)=><tr key={i}><td>{r.name}</td><td>{r.quantity}</td><td>{money(r.amountCents)}</td>{compare&&<><td>{r.previous?.quantity||0}</td><td>{money(r.previous?.amountCents)}</td></>}</tr>)}</tbody></table>
 <h2>Recorded commissions</h2><p>Saved service/product commission earnings from closed tickets. This is not a payroll payment report.</p><table><thead><tr><th>Employee</th><th>Amount</th>{compare&&<th>Previous amount</th>}</tr></thead><tbody>{comparisonRows(data?.commissions,data?.previous?.commissions).map((r:any,i:number)=><tr key={i}><td>{r.name}</td><td>{money(r.amountCents)}</td>{compare&&<td>{money(r.previous?.amountCents)}</td>}</tr>)}</tbody></table>
 {locations.length>1&&<LocationComparisonReport from={from} through={through}/>}
 <AppointmentVolumeReport current={data?.appointmentVolume} previous={data?.previous?.appointmentVolume} compare={compare} loaded={!!data}/>
 <SalesBreakdownReport current={data?.salesBreakdowns} previous={data?.previous?.salesBreakdowns} compare={compare} loaded={!!data}/>
 <DepositsReport data={data?.deposits} loaded={!!data} timezone={data?.timezone||'America/Chicago'}/><VoidsReport data={data?.voids} loaded={!!data} timezone={data?.timezone||'America/Chicago'}/><AccountChangesReport data={data?.accountChanges} loaded={!!data} timezone={data?.timezone||'UTC'}/><RefundReport data={data?.refunds} timezone={data?.timezone}/><EmployeeWorkReport current={data?.employeeWork} previous={data?.previous?.employeeWork} compare={compare} loaded={!!data} timezone={data?.timezone}/>
 <ProductivityReport data={data?.productivity} loaded={!!data}/><CareStageReport current={data?.careStages} previous={data?.previous?.careStages} compare={compare} loaded={!!data}/>
 <PrepaidReport data={data?.prepaid} previous={data?.previous?.prepaid} compare={compare}/>
 <GiftCardReport data={data?.giftCards} previous={data?.previous?.giftCards} compare={compare} loaded={!!data}/>
 <BookingRecoveryReport data={data?.bookingRecovery} previous={data?.previous?.bookingRecovery} compare={compare} loaded={!!data}/>
 <CustomRuleResultsReport data={data?.customRules} loaded={!!data}/>
 <MessageDeliveryReport data={data?.messageDelivery} previous={data?.previous?.messageDelivery} compare={compare} loaded={!!data}/>
 <CustomerSalesReport data={data?.lifetimeSales} loaded={!!data} timezone={data?.timezone}/>
 <CustomerOutcomesReport retention={data?.retention} cancellations={data?.cancellations} previous={data?.previous?.cancellations} compare={compare} loaded={!!data} timezone={data?.timezone} onRefresh={()=>setReload(v=>v+1)}/>
 <ProductCostReport data={data?.productCosts} loaded={!!data}/>
 <InventoryReport data={data?.inventory} loaded={!!data}/>
 <ReceivablesReport data={data?.receivables} loaded={!!data} timezone={data?.timezone}/>
 <section aria-label="Sales tax on closed tickets"><h2>Sales tax on closed tickets<HelpPopup label="Sales tax on closed tickets">Review the tax saved when tickets closed during these dates. A deposit on an open ticket does not contribute to this total. This report preserves recorded tax; it does not rewrite historical charges.</HelpPopup></h2><p>Uses the saved tax and original closing date for tickets at this shop. Open-ticket deposits are not counted as tax collected. Cancellation fees and deposits do not create a separate tax charge.</p><p><strong>Closed tickets:</strong> {data?.salesTax?.tickets??''} · <strong>Recorded sales tax:</strong> {data?.salesTax?'$'+(data.salesTax.taxCents/100).toFixed(2):''}{compare&&<> · <strong>Previous period:</strong> {data?.previous?.salesTax?'$'+(data.previous.salesTax.taxCents/100).toFixed(2):''}</>}</p>{data&&!data.salesTax&&<p>This saved report predates sales-tax reporting. Open it online to include this section.</p>}</section>
 <PaymentRecordsReport data={data?.paymentRecords} timezone={data?.timezone||'UTC'} loaded={!!data}/>
 <MembershipPaymentsReport data={data?.membershipPayments} previous={data?.previous?.membershipPayments} compare={compare} loaded={!!data}/>
 <MembershipActivityReport data={data?.membershipActivity} loaded={!!data} timezone={data?.timezone||'UTC'}/><MembershipEnrollmentReport data={data?.membershipEnrollment} loaded={!!data} timezone={data?.timezone}/><h2>Current VIP membership statuses</h2><p>Current status for memberships you can access, not a reconstruction of a previous date.</p>{Object.entries(data?.currentMembershipStatuses||{}).map(([name,count])=><p key={name}>{name}: {String(count)}</p>)}
 <h2>Referral sources</h2><p>Customers you can access, created in the selected period, grouped by their recorded referral source.</p><table><thead><tr><th>Source</th><th>Customers</th>{compare&&<th>Previous customers</th>}</tr></thead><tbody>{Array.from(new Set([...Object.keys(data?.referrals||{}),...Object.keys(data?.previous?.referrals||{})])).map(name=><tr key={name}><td>{name}</td><td>{data?.referrals?.[name]||0}</td>{compare&&<td>{data?.previous?.referrals?.[name]||0}</td>}</tr>)}</tbody></table><button className="gp-btn" onClick={onNewTicket}>New POS Ticket</button></section>;
}

function comparisonRows(current:any[]=[],previous:any[]=[]){const key=(r:any)=>r.id||r.name;const prior=new Map(previous.map(r=>[key(r),r]));return [...current.map(r=>({...r,previous:prior.get(key(r))})),...previous.filter(r=>!current.some(c=>key(c)===key(r))).map(r=>({...r,amountCents:0,quantity:0,previous:r}))];}
// REPORTS WORKSPACE ENDS HERE

// CUSTOMER RETENTION REPORT STARTS HERE
import {zonedParts} from './operating-hours';
export const retentionSettingKey='CUSTOMER_RETENTION_WEEKS';
export function retentionWeeks(value:unknown){if(typeof value!=='number'||!Number.isSafeInteger(value)||value<1||value>520)throw Error('Enter a whole number of weeks from 1 to 520.');return value;}
export function customerRetention(customers:any[],tickets:any[],upcoming:any[],weeks:number,asOf:Date,start:Date,end:Date,timezone:string){
 const localDay=(date:Date)=>zonedParts(date,timezone).date;
 const today=localDay(asOf),visits=new Map<string,Date[]>(),next=new Map<string,Date>();
 for(const t of tickets){if(t.status!=='CLOSED'||!t.closedAt||!t.lines?.some((l:any)=>l.lineType==='SERVICE'&&l.petId&&['GROOM','BATH','PREP','DRY'].includes(l.role)))continue;const at=new Date(t.closedAt);if(!Number.isFinite(+at)||at>asOf)continue;const visitsForCustomer=visits.get(t.customerId);if(visitsForCustomer)visitsForCustomer.push(at);else visits.set(t.customerId,[at]);}
 for(const t of upcoming){const at=new Date(t.scheduledStart);if(at>asOf&&['OPEN','CONFIRMED','CHECKED_IN','IN_PROGRESS','READY'].includes(t.status)&&!['REQUESTED','PENDING'].includes(t.bookingDecision)&&(!next.has(t.customerId)||at<next.get(t.customerId)!))next.set(t.customerId,at);}
 let visited=0,newVisitors=0,repeatVisitors=0;const rows=customers.map(c=>{const dates=(visits.get(c.id)||[]).sort((a,b)=>+a-+b),period=dates.filter(d=>d>=start&&d<end);if(period.length){visited++;if(dates.some(d=>d<period[0]))repeatVisitors++;else newVisitors++;}const last=dates.at(-1);const due=last?new Date(localDay(last)+'T12:00:00Z'):null;if(due)due.setUTCDate(due.getUTCDate()+weeks*7);const dueDate=due?.toISOString().slice(0,10)||null;return {id:c.id,name:[c.firstName,c.lastName].filter(Boolean).join(' '),lastVisit:last?.toISOString()||null,dueDate,overdue:!!dueDate&&dueDate<=today,nextVisit:next.get(c.id)?.toISOString()||null,visits:dates.length};}).sort((a,b)=>Number(b.overdue)-Number(a.overdue)||(a.dueDate||'9999').localeCompare(b.dueDate||'9999')||a.name.localeCompare(b.name));
 return {weeks,asOf:asOf.toISOString(),activeCustomers:rows.length,visited,newVisitors,repeatVisitors,overdue:rows.filter(r=>r.overdue).length,neverVisited:rows.filter(r=>!r.lastVisit).length,rows};
}
// CUSTOMER RETENTION REPORT ENDS HERE

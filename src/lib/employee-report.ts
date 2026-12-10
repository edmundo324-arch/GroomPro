import {salesBreakdowns} from './report-sales-breakdowns';
import {shiftNeedsReview,type ClockState} from './time-clock';

export type EmployeeReportRow={pendingShifts?:number;pendingMinutes?:number;testOvertimeMinutes?:number;reportTest?:boolean;id:string;name:string;salesCents:number;commissionCents:number;tipCents:number;elapsedMinutes:number;breakMinutes:number;minutesExcludingBreaks:number;openShifts:number};
// Attendance is clipped to the requested period and the shift's recorded location.
// Never infer grooming duration, paid breaks, wages or overtime from these records.
export function employeeReport(employees:{id:string;firstName:string;lastName:string;displayName?:string|null}[],closed:any[],clocks:Map<string,ClockState>,locationId:string,start:Date,end:Date,asOf:Date,allocations:Map<string,{shares?:{userId:string;amountCents:number}[]}>=new Map(),refunds:any[]=[],zone='UTC'){
 const rows=new Map<string,EmployeeReportRow>(employees.map(e=>[e.id,{id:e.id,name:e.displayName||[e.firstName,e.lastName].filter(Boolean).join(' '),salesCents:0,commissionCents:0,tipCents:0,elapsedMinutes:0,breakMinutes:0,minutesExcludingBreaks:0,openShifts:0}]));
 for(const sale of salesBreakdowns(closed.map(t=>({...t,lines:(t.lines||[]).filter((l:any)=>Number.isSafeInteger(l.totalCents))})),employees,'UTC').employees){const row=rows.get(sale.id);if(row)row.salesCents=sale.amountCents;}
 let invalidRecords=0,unallocatedTipCents=0;const closedIds=new Set(closed.map(t=>t.id)),ticketRefunds=refunds.filter(r=>closedIds.has(r.ticketId));
 for(const ticket of closed){let assigned=0;for(const share of allocations.get(ticket.id)?.shares||[]){if(!Number.isSafeInteger(share.amountCents)||share.amountCents<0){invalidRecords++;continue;}assigned+=share.amountCents;const row=rows.get(share.userId);if(row)row.tipCents+=share.amountCents;}unallocatedTipCents+=(ticket.tipCents||0)-ticketRefunds.filter(r=>r.ticketId===ticket.id).reduce((sum,r)=>sum+r.tipCents,0)-assigned;}
 for(const ticket of closed)for(const line of ticket.lines||[]){const row=rows.get(line.assignedUserId);if(row)row.commissionCents+=line.commissionCents||0;}
 for(const refund of ticketRefunds)for(const item of refund.items||[]){const row=rows.get(item.assignedUserId);if(row)row.commissionCents-=item.commissionReversalCents||0;}
 for(const [id,state] of clocks){
  const row=rows.get(id);if(!row)continue;
  for(const shift of state.shifts||[]){
   if(shift.locationId!==locationId)continue;
   const originalStart=+new Date(shift.start),originalEnd=shift.end?+new Date(shift.end):+asOf;
   if(!Number.isFinite(originalStart)||!Number.isFinite(originalEnd)||originalEnd<originalStart){invalidRecords++;continue;}
   const a=Math.max(originalStart,+start),b=Math.min(originalEnd,+end,+asOf);if(b<=a)continue;
   if(shift.reportTest&&!row.reportTest){row.reportTest=true;row.name+=' (includes scheduled test hours)';}
   if(shift.reportTest&&shift.testScheduledEnd&&!shift.testCorrected){
    const extra=Math.max(0,b-Math.max(a,Date.parse(shift.testScheduledEnd)))/60000;
    if(extra>0)row.testOvertimeMinutes=(row.testOvertimeMinutes||0)+extra;
   }
   const intervals:number[][]=[];
   for(const pause of shift.breaks||[]){const x=+new Date(pause.start),y=pause.end?+new Date(pause.end):originalEnd;if(!Number.isFinite(x)||!Number.isFinite(y)||y<x){invalidRecords++;continue;}const left=Math.max(a,x),right=Math.min(b,y);if(right>left)intervals.push([left,right]);}
   // Union intervals avoids double-subtracting overlapping legacy break records.
   intervals.sort((x,y)=>x[0]-y[0]);let breakMs=0,lastEnd=a;
   for(const [left,right] of intervals){breakMs+=Math.max(0,right-Math.max(left,lastEnd));lastEnd=Math.max(lastEnd,right);}
   if(shiftNeedsReview(shift,zone,asOf.toISOString())){
    row.pendingShifts=(row.pendingShifts||0)+1;
    row.pendingMinutes=(row.pendingMinutes||0)+(b-a-breakMs)/60000;
    if(!shift.end)row.openShifts++;
    continue;
   }
   row.elapsedMinutes+=(b-a)/60000;row.breakMinutes+=breakMs/60000;row.minutesExcludingBreaks+=(b-a-breakMs)/60000;if(!shift.end)row.openShifts++;
  }
 }
 for(const row of rows.values())if(row.testOvertimeMinutes)row.name+=' · '+(row.testOvertimeMinutes/60).toFixed(2)+' hr test overtime included';
 return {rows:[...rows.values()].filter(r=>r.salesCents||r.commissionCents||r.tipCents||r.elapsedMinutes||r.openShifts||r.pendingShifts),invalidRecords,unallocatedTipCents,asOf:asOf.toISOString()};
}

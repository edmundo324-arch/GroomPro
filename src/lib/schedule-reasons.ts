export const scheduleReasons = {
  working: 'Working', regular: 'Regular Day Off', illness: 'Illness',
  vacation: 'Vacation Day', personal: 'Personal Business', other: 'Other Reason',
  unscheduled: 'No Schedule Entered',
} as const;
export type ScheduleReason = keyof typeof scheduleReasons;
export type ShiftDetails = {reason:ScheduleReason; title:string; notes:string};
export const reasonKey = (value:unknown):value is ScheduleReason =>
  typeof value === 'string' && Object.prototype.hasOwnProperty.call(scheduleReasons,value);
const palette:Record<ScheduleReason,string> = {
  working:'#dbecc1', regular:'#f8ded8', vacation:'#f1eafb', illness:'#fff3c4',
  personal:'#fffaf0', other:'#e8f1fa', unscheduled:'#f5f8fa',
};
export const defaultColor = (reason:ScheduleReason) => palette[reason];
export const scheduleDateKey = (id:string,date:string) => 'ROSTER_DATE:'+date+':'+id;
export const scheduleWeekKey = (id:string,day:number) => 'ROSTER_WEEK:'+id+':'+day;
export const scheduleSlotKey = (id:string) => 'ROSTER_SLOT:'+id;
export const scheduleColorKey = (reason:ScheduleReason) => 'ROSTER_COLOR:'+reason;
export function shiftDetails(input:ShiftDetails,off:boolean):ShiftDetails {
  if (!input || !reasonKey(input.reason) || (input.reason === 'working') === off)
    throw Error('Choose a reason that matches the shift.');
  if (typeof input.title !== 'string' || input.title.length > 100 ||
      typeof input.notes !== 'string' || input.notes.length > 1000)
    throw Error('Use up to 100 characters for the title and 1,000 for notes.');
  return {reason:input.reason,title:input.title.trim(),notes:input.notes.trim()};
}
export function shiftInk(hex:string) {
  const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255)
    .map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4);
  return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2] > .179 ? '#101820' : '#ffffff';
}

import {reconcileForm} from './form-hydration';

type Phone = {id?:string; number:string; contactName?:string|null; relationship?:string|null; label?:string|null; isPrimary?:boolean; smsEnabled?:boolean; callEnabled?:boolean};
export const blankContact = () => ({number:'',contactName:'',relationship:'',isPrimary:false,smsEnabled:true,callEnabled:true});
export const contactSlots = (phones:Phone[]) => [...phones,...Array.from({length:Math.max(0,3-phones.length)},blankContact)];

function phoneMap(rows:Phone[], saved:Phone[]) {
 const entries:Record<string,Phone>={};
 rows.forEach((p,index)=>{
  if(!p.id&&!p.number&&!p.contactName&&!p.relationship)return;
  const digits=p.number.replace(/\D/g,'');
  const id=p.id||saved.find(other=>digits&&other.number.replace(/\D/g,'')===digits)?.id;
  let key=id||'new-'+(digits||index);
  while(Object.hasOwn(entries,key))key+='-';
  entries[key]={id,number:p.number,contactName:p.contactName||'',relationship:p.relationship||p.label||'',label:p.label||'',isPrimary:!!p.isPrimary,smsEnabled:p.smsEnabled!==false,callEnabled:p.callEnabled!==false};
 });
 return entries;
}
export function reconcileCustomer<T extends {phones:Phone[]}>(base:T,draft:T,fresh:T,useSaved=false){
 const normalized=(form:T)=>({...form,phones:phoneMap(form.phones,fresh.phones)});
 const result=reconcileForm(normalized(base),normalized(draft),normalized(fresh),useSaved);
 const phones=Object.values(result.values.phones) as Phone[];
 return {...result,values:{...result.values,phones:contactSlots(phones)} as T};
}

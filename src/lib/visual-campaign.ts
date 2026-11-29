import type {AppointmentMessagePolicy} from './appointment-message-policy';

export const campaignKey='VISUAL_CAMPAIGNS';
export const triggers={
 CONFIRMATION:'Appointment confirmation', LATE:'Are you on your way?', REMINDER:'Appointment reminder',
 PICKUP:'Ready for pickup', CHANGED:'Appointment changed', CANCELLED:'Appointment cancelled',
 REVIEW:'Review request at checkout', REPORT_CARD:'Grooming report card', REBOOKING:'Rebooking invitation',
 VACCINE:'Vaccination reminder', CUSTOMER_BIRTHDAY:'Customer birthday', PET_BIRTHDAY:'Pet birthday', PREPAID:'Prepaid package reminder'
};
export type Trigger=keyof typeof triggers;
export type Channel='SMS'|'EMAIL';
export type Check={event:'visit'|'appointment'|'vaccine'|'campaign';campaignId:string;direction:'past'|'future';amount:number;unit:'days'|'weeks'|'months';exists:boolean};
export type Campaign={id:string;name:string;trigger:Trigger;body:string;marketing?:boolean;channels:Channel[];checks:Check[];mode:'replace'|'both';activated:string|null};
export type Library={revision:number;campaigns:Campaign[]};
export const emptyLibrary:Library={revision:0,campaigns:[]};
export function templateBodies(p:AppointmentMessagePolicy):Record<Trigger,string>{return {
 CONFIRMATION:p.confirmationText+'\n'+p.feeReminder,LATE:p.lateConfirmationText,REMINDER:p.reminderText,PICKUP:p.pickupText,CHANGED:p.changeText,CANCELLED:p.cancellationText,
 REVIEW:p.reviewText,REPORT_CARD:p.reportCardText,REBOOKING:p.rebookingText,VACCINE:p.vaccinations.text,CUSTOMER_BIRTHDAY:p.birthdays.customerText,PET_BIRTHDAY:p.birthdays.petText,PREPAID:p.prepaid.text
}}
export function fieldsFor(trigger:Trigger){
 const common=['business','customer','firstName','location'];
 if(trigger==='VACCINE')return [...common,'pet','vaccine','expirationDate','portalLink'];
 if(trigger==='PET_BIRTHDAY')return [...common,'pet'];
 if(trigger==='CUSTOMER_BIRTHDAY')return common;
 if(trigger==='PREPAID')return [...common,'package','visits','expiration'];
 return [...common,'pets','appointmentDate','appointmentTime','portalLink',...(trigger==='REVIEW'?['reviewLink']:[]),...(trigger==='CONFIRMATION'?['notice','fee']:[])];
}
export function checkRange(check:Check,now:Date){
 const edge=new Date(now),n=check.amount*(check.direction==='past'?-1:1);
 if(check.unit==='months'){const day=edge.getUTCDate();edge.setUTCDate(1);edge.setUTCMonth(edge.getUTCMonth()+n);const last=new Date(Date.UTC(edge.getUTCFullYear(),edge.getUTCMonth()+1,0)).getUTCDate();edge.setUTCDate(Math.min(day,last));}
 else edge.setUTCDate(edge.getUTCDate()+n*(check.unit==='weeks'?7:1));
 return check.direction==='past'?{gte:edge,lte:now}:{gt:now,lte:edge};
}
export function editLibrary(lib:Library,input:any,now=new Date()):Library{
 if(input.revision!==lib.revision)throw Error('Another employee changed the campaigns. Reopen the builder to see their changes.');
 const id=input.campaign?.id??input.id,previous=lib.campaigns.find(c=>c.id===id);
 if(typeof id!=='string'||!/^[a-f0-9]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(id))throw Error('Reopen the campaign and try again.');
 let campaigns=lib.campaigns.filter(c=>c.id!==id);
 if(input.action==='save'){
 const c:Campaign=input.campaign;
 if(previous?.activated)throw Error('Deactivate the campaign before editing.');
 if(!Object.hasOwn(triggers,c.trigger)||typeof c.name!=='string'||!c.name.trim()||c.name.length>180||typeof c.body!=='string'||!c.body.trim()||c.body.length>4000)throw Error('Choose a starting event and enter a campaign name and message.');
 if(!Array.isArray(c.channels)||!c.channels.length||c.channels.some(x=>!['SMS','EMAIL'].includes(x)))throw Error('Choose text, email, or both.');
 if(c.body.replace(/\{(\w+)\}/g,(_,k)=>fieldsFor(c.trigger).includes(k)?'':'{').match(/[{}]/))throw Error('Choose personalization fields available for this starting event.');
 if(!Array.isArray(c.checks)||c.checks.length>12)throw Error('Use up to twelve checks per campaign.');
 for(const k of c.checks){if(!k||!Number.isInteger(k.amount)||k.amount<1||k.amount>365||!['days','weeks','months'].includes(k.unit)||!['past','future'].includes(k.direction)||typeof k.exists!=='boolean'||!['visit','appointment','vaccine','campaign'].includes(k.event)||k.event==='visit'&&k.direction!=='past'||k.event==='campaign'&&(!campaigns.some(other=>other.id===k.campaignId&&(k.direction==='past'||['CONFIRMATION','REMINDER'].includes(other.trigger)&&!other.checks.length))))throw Error('Review the event and time window in each check.');}
 campaigns.push({id,name:c.name.trim(),trigger:c.trigger,body:c.body,marketing:c.marketing===true||c.trigger==='REBOOKING',channels:[...new Set(c.channels)],checks:c.checks,activated:null,mode:'replace'});
 }else{
 if(!previous)throw Error('This campaign no longer exists.');
 if(input.action==='delete'){if(previous.activated||campaigns.some(c=>c.checks.some(k=>k.event==='campaign'&&k.campaignId===id)))throw Error('Deactivate this campaign and remove checks that refer to it before deleting.');}
 else if(input.action==='activate'){if(previous.activated||!['replace','both'].includes(input.mode))throw Error('Choose how to handle the original message.');if(input.mode==='replace'&&campaigns.some(c=>c.activated&&c.mode==='replace'&&c.trigger===previous.trigger&&c.channels.some(x=>previous.channels.includes(x))))throw Error('Another campaign already replaces this message. Deactivate it or choose Send both.');campaigns.push({...previous,activated:now.toISOString(),mode:input.mode});}
 else if(input.action==='deactivate')campaigns.push({...previous,activated:null});
 else throw Error('Choose a campaign action.');
 }
 return {revision:lib.revision+1,campaigns};
}

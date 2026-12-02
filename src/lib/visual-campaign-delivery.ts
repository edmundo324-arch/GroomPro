import {appointmentMessageTimes,type AppointmentMessagePolicy} from './appointment-message-policy';
import {planAppointmentMessages} from './appointment-message-plan';
import {zonedParts} from './operating-hours';
import {createHash} from 'node:crypto';
import {timingMinutes,campaignKey,checkRange,emptyLibrary,type Campaign,type Check,type Channel,type Library,type Trigger} from './visual-campaign';

export async function readLibrary(db:any,tenantId:string):Promise<Library>{
 const row=await db.tenantSetting.findUnique({where:{tenantId_settingKey:{tenantId,settingKey:campaignKey}}});
 return row?.value??emptyLibrary;
}
function receiptPrefix(campaignId:string,customerId:string){return 'CAMPAIGN_DELIVERY:'+campaignId+':'+customerId+':';}
async function matches(db:any,tenantId:string,customerId:string,k:Check,now:Date,lib:Library,policy?:AppointmentMessagePolicy){
 const range=checkRange(k,now),where={tenantId,customerId};
 let found;
 if(k.event==='visit')found=await db.ticket.findFirst({where:{...where,status:'CLOSED',closedAt:range},select:{id:true}});
 else if(k.event==='appointment')found=await db.ticket.findFirst({where:{...where,status:{notIn:['CANCELLED','NO_SHOW']},scheduledStart:range},select:{id:true}});
 else if(k.event==='vaccine')found=await db.vaccination.findFirst({where:{tenantId,pet:{customerId,active:true},expiresAt:range},select:{id:true}});
 else if(k.direction==='future'){
 const target=lib.campaigns.find(c=>c.id===k.campaignId);
 if(target?.activated&&policy?.enabled&&target.checks.length===0&&['CONFIRMATION','REMINDER'].includes(target.trigger)){
 const end=range.lte;
 const tickets=await db.ticket.findMany({where:{...where,status:{in:['OPEN','CONFIRMED']},scheduledStart:{gt:now,lte:new Date(+end+366*86400000)}},include:{location:{select:{timezone:true}}}});
 for(const ticket of tickets){
 const keys=['CUSTOMER_ATTENDANCE:'+ticket.id,'PORTAL_CANCELLATION:'+ticket.id];
 const rows=await db.tenantSetting.findMany({where:{tenantId,settingKey:{in:keys}}});
 const state=rows.find((r:any)=>r.settingKey===keys[0])?.value,cancel=rows.find((r:any)=>r.settingKey===keys[1])?.value;
 if(target.timing){
 const due=new Date(+ticket.scheduledStart-timingMinutes(target.timing)*60000);
 if(+due>+now&&+due<=+end&&appointmentCampaignAt(target,ticket,state,new Date(target.activated!),due,cancel?.state==='PENDING')){found=true;break;}
 continue;
 }
 const times=target.trigger==='CONFIRMATION'?policy.confirmationTimes:state?.reminders||[];
 if(appointmentMessageTimes(ticket.scheduledStart,ticket.location.timezone,times).some(({at})=>+at>+now&&+at<=+end&&planAppointmentMessages(ticket,state,policy,new Date(target.activated!),at,cancel?.state==='PENDING').some(p=>p.kind===target.trigger&&+p.at===+at))){found=true;break;}
 }
 }
 }else{
 const receipts=await db.tenantSetting.findMany({where:{tenantId,settingKey:{startsWith:receiptPrefix(k.campaignId,customerId)}},select:{value:true}});
 if(receipts.length)found=await db.communication.findFirst({where:{...where,id:{in:receipts.map((r:any)=>r.value.id)},OR:[{sentAt:range,deliveryStatus:{in:['SENT','DELIVERED']}},{sentAt:null,createdAt:range,deliveryStatus:{in:['ACCEPTED','SENT','DELIVERED']}}]},select:{id:true}});
 }
 return Boolean(found)===k.exists;
}
// A timed campaign has its own due instant and never creates a fallback shop message.
export function appointmentCampaignAt(c:Campaign,ticket:any,state:any,activeSince:Date,now:Date,cancelling:boolean){
 if(!c.timing||!c.activated||!ticket.scheduledStart||ticket.checkedInAt||cancelling||
    !['OPEN','CONFIRMED'].includes(ticket.status)||['PENDING','REQUESTED','REJECTED'].includes(ticket.bookingDecision))return null;
 const start=+new Date(ticket.scheduledStart),late=c.trigger==='LATE';
 const at=new Date(start+(late?1:-1)*timingMinutes(c.timing)*60000);
 if(+at<Math.max(+activeSince,+new Date(c.activated))||+at>+now)return null;
 if(late ? zonedParts(at,ticket.location.timezone).date!==zonedParts(now,ticket.location.timezone).date : +now>=start)return null;
 if(c.trigger==='CONFIRMATION'&&(ticket.status==='CONFIRMED'||state?.confirmedAt&&+new Date(state.scheduledStart)===start))return null;
 if(state?.requestsPausedForStart&&+new Date(state.requestsPausedForStart)===start)return null;
 return at;
}
export async function campaignDeliveries(db:any,lib:Library,tenantId:string,customerId:string,trigger:Trigger,channels:Channel[],eventAt:Date,now=new Date(),policy?:AppointmentMessagePolicy,location?:{id:string;timezone:string},timedId?:string){
 const ready=new Set<string>();
 const matched:Campaign[]=[];
 for(const c of lib.campaigns){if((timedId?c.id!==timedId:!!c.timing)||c.trigger!==trigger||!c.activated||+new Date(c.activated)>+eventAt)continue;
 let eligible=true;for(const check of c.checks){if(!await matches(db,tenantId,customerId,check,now,lib,policy)){eligible=false;break;}}
 if(!eligible)continue;
 const schedule=(c.marketing||c.trigger==='REBOOKING')&&c.schedule;
 if(schedule){
  if(!location)throw Error('Marketing schedules require a shop location.');
  const clock=zonedParts(now,location.timezone);
  if(schedule.start&&clock.date<schedule.start||schedule.end&&clock.date>schedule.end)continue;
  let time=schedule.time;
  if(schedule.mode==='closing'){
   const {locationHours}=await import('./location-hours');
   const hours=await locationHours(tenantId,location.id,db);
   const day=hours.specialHours.find(h=>h.date===clock.date)||hours.hours.find(h=>h.day===new Date(clock.date+'T12:00:00Z').getUTCDay());
   if(!day||day.closed){matched.push(c);continue;}
   time=day.close;
  }
  matched.push(c);
  if(schedule.mode!=='event'&&(clock.time<time||schedule.mode==='lunch'&&clock.time>=schedule.lunchEnd))continue;
 }else matched.push(c);
 ready.add(c.id);}
 const deliveries:{channel:Channel;campaign:Campaign|null}[]=[];
 for(const channel of channels)if(!timedId&&!matched.some(c=>c.mode==='replace'&&c.channels.includes(channel)))deliveries.push({channel,campaign:null});
 for(const campaign of matched.filter(c=>ready.has(c.id)))for(const channel of campaign.channels)deliveries.push({channel,campaign});
 return deliveries;
}
export function deliveryId(base:string,c:Campaign|null){return c?.mode==='both'?base.split('_')[0]+'_campaign_'+createHash('sha256').update(base+':'+c.id).digest('hex'):base;}
export async function recordCampaignAttempt(db:any,tenantId:string,customerId:string,c:Campaign|null,id:string){
 if(!c)return;
 const settingKey=receiptPrefix(c.id,customerId)+createHash('sha256').update(id).digest('hex').slice(0,24);
 await db.tenantSetting.upsert({where:{tenantId_settingKey:{tenantId,settingKey}},create:{tenantId,settingKey,value:{id}},update:{}});
}

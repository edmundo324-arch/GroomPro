import {appointmentMessageTimes,type AppointmentMessagePolicy} from './appointment-message-policy';
import {planAppointmentMessages} from './appointment-message-plan';
import {createHash} from 'node:crypto';
import {campaignKey,checkRange,emptyLibrary,type Campaign,type Check,type Channel,type Library,type Trigger} from './visual-campaign';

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
export async function campaignDeliveries(db:any,lib:Library,tenantId:string,customerId:string,trigger:Trigger,channels:Channel[],eventAt:Date,now=new Date(),policy?:AppointmentMessagePolicy){
 const matched:Campaign[]=[];
 for(const c of lib.campaigns){if(c.trigger!==trigger||!c.activated||+new Date(c.activated)>+eventAt)continue;
 let eligible=true;for(const check of c.checks){if(!await matches(db,tenantId,customerId,check,now,lib,policy)){eligible=false;break;}}
 if(eligible)matched.push(c);}
 const deliveries:{channel:Channel;campaign:Campaign|null}[]=[];
 for(const channel of channels)if(!matched.some(c=>c.mode==='replace'&&c.channels.includes(channel)))deliveries.push({channel,campaign:null});
 for(const campaign of matched)for(const channel of campaign.channels)deliveries.push({channel,campaign});
 return deliveries;
}
export function deliveryId(base:string,c:Campaign|null){return c?.mode==='both'?base.split('_')[0]+'_campaign_'+createHash('sha256').update(base+':'+c.id).digest('hex'):base;}
export async function recordCampaignAttempt(db:any,tenantId:string,customerId:string,c:Campaign|null,id:string){
 if(!c)return;
 const settingKey=receiptPrefix(c.id,customerId)+createHash('sha256').update(id).digest('hex').slice(0,24);
 await db.tenantSetting.upsert({where:{tenantId_settingKey:{tenantId,settingKey}},create:{tenantId,settingKey,value:{id}},update:{}});
}

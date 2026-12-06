import {readAppointmentMessageSettings} from '@/src/lib/appointment-message-store';
import {NextRequest,NextResponse} from 'next/server';
import {db} from '@/src/lib/db';
import {platformSession} from '@/src/lib/platform-access';
import {withRequestPolicy} from '@/src/lib/request-policy';
import {confirmationNotice,queueConfirmationRequest} from '@/src/lib/confirmation-requests';
import {runAppointmentMessages} from '@/src/lib/appointment-message-runner';
async function handle(request:NextRequest){
 const session=await platformSession(request);if(!session)return NextResponse.json({error:'Enter your employee PIN.'},{status:401});
 try{const input=request.method==='GET'?{ticketId:request.nextUrl.searchParams.get('ticketId')}:await request.json();
  if(typeof input.ticketId!=='string'||!input.ticketId||input.ticketId.length>191)throw Error('Open a saved appointment before reviewing reminders.');
  if(request.method==='GET'){
   const notice=await confirmationNotice(db,session.tenantId,input.ticketId);
   const policy=notice.canRequest?(await readAppointmentMessageSettings(session.tenantId)).policy:null;
   const missingLink=!!policy?.enabled&&!policy.publicOrigin;
   return NextResponse.json({...notice,...(missingLink?{canRequest:false,reason:'Your shop’s confirmation link is not configured. Ask an owner or manager to finish appointment message setup.'}:{}),canOpenSetup:missingLink&&['PLATFORM_OWNER','DEVELOPER','ADMIN','MANAGER'].includes(session.user.role)},{headers:{'Cache-Control':'no-store'}});
  }
  if(typeof input.operationId!=='string'||!/^[a-f0-9-]{36}$/i.test(input.operationId)||typeof input.scheduledStart!=='string')throw Error('Reopen the reminder action before trying again.');
  const queued=await queueConfirmationRequest(db,session.tenantId,session.user.id,{ticketId:input.ticketId,scheduledStart:input.scheduledStart,operationId:input.operationId});
  try{await runAppointmentMessages(null,{tenantId:session.tenantId,ticketId:input.ticketId,requestAt:queued.requestAt})}
  catch{return NextResponse.json({error:"The request was recorded, but delivery could not be verified. Check Communication History before trying again."},{status:503})}
  return NextResponse.json({message:'Confirmation request recorded. Communication History shows whether each message was accepted or needs attention.'},{headers:{'Cache-Control':'no-store'}});
 }catch(error){return NextResponse.json({error:(error as Error).message},{status:400});}
}
export const GET=withRequestPolicy(handle,{feature:'TICKETS'});
export const POST=withRequestPolicy(handle,{feature:'MESSAGING'});

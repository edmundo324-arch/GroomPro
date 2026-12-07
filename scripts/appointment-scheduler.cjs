// APPOINTMENT SCHEDULER STARTS HERE
// GroomPro's native server loop. No browser, external cron, or tenant-managed secret.
function startAppointmentScheduler({port,token,fetchImpl=fetch,setTimer=setTimeout,clearTimer=clearTimeout,onError=()=>console.error('GroomPro: appointment scheduler could not complete its check; it will check again.')}={}){
 let stopped=false,timer,controller,cursor=null,waitlistCursor=null,messageDone=false,waitlistDone=false,vaccinationCursor=null,vaccinationDone=false,prepaidCursor=null,prepaidDone=false,birthdayCursor=null,birthdayDone=false,customRuleCursor=null,customRuleDone=false,conversationCursor=null,conversationDone=false;
 async function tick(){
  if(stopped)return;
  let failed=false;
  controller=new AbortController();const timeout=setTimer(()=>controller.abort(),120000);
  try{const response=await fetchImpl('http://127.0.0.1:'+port+'/api/internal/appointment-messages',{method:'POST',headers:{'Content-Type':'application/json','x-groompro-scheduler':token},body:JSON.stringify({cursor,waitlistCursor,messageDone,waitlistDone,vaccinationCursor,vaccinationDone,prepaidCursor,prepaidDone,birthdayCursor,birthdayDone,customRuleCursor,customRuleDone,conversationCursor,conversationDone}),signal:controller.signal});if(!response.ok)throw Error('Scheduler check failed');const result=await response.json();cursor=result.cursor||null;waitlistCursor=result.waitlistCursor||null;vaccinationCursor=result.vaccinationCursor||null;vaccinationDone=!vaccinationCursor;prepaidCursor=result.prepaidCursor||null;prepaidDone=!prepaidCursor;birthdayCursor=result.birthdayCursor||null;birthdayDone=!birthdayCursor;customRuleCursor=result.customRuleCursor||null;customRuleDone=!customRuleCursor;conversationCursor=result.conversationCursor||null;conversationDone=!conversationCursor;messageDone=!cursor;waitlistDone=!waitlistCursor;}catch{failed=true;if(!stopped)onError();}finally{clearTimer(timeout);controller=null;if(!stopped)timer=setTimer(tick,!failed&&(!messageDone||!waitlistDone||!vaccinationDone||!prepaidDone||!birthdayDone||!customRuleDone||!conversationDone)?250:60000);if(!failed&&messageDone&&waitlistDone&&vaccinationDone&&prepaidDone&&birthdayDone&&customRuleDone&&conversationDone){messageDone=false;waitlistDone=false;vaccinationDone=false;prepaidDone=false;birthdayDone=false;customRuleDone=false;conversationDone=false;}}
 }
 timer=setTimer(tick,10000);
 return ()=>{stopped=true;clearTimer(timer);controller?.abort();};
}
module.exports={startAppointmentScheduler};
// APPOINTMENT SCHEDULER ENDS HERE

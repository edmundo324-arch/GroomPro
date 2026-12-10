// APPOINTMENT SCHEDULER STARTS HERE
// GroomPro's native server loop. No browser, external cron, or tenant-managed secret.
function startAppointmentScheduler({port,token,fetchImpl=fetch,setTimer=setTimeout,clearTimer=clearTimeout,now=Date.now,onRecovery=job=>console.info('GroomPro: appointment scheduler recovered:',job),onError=reason=>console.error('GroomPro: appointment scheduler will retry:',reason)}={}){
 const jobs=['message','waitlist','vaccination','prepaid','birthday','customRule','conversation'];
 const state={};
 for(const job of jobs){
  state[job==='message'?'cursor':job+'Cursor']=null;
  state[job+'Done']=false;
 }
 let stopped=false,timer,controller;
 // Keep retries running normally without crowding out other hosting logs.
 const incidents=new Map();
 function report(key,reason){
  if(stopped)return;
  const previous=incidents.get(key);
  if(!reason){
   if(incidents.delete(key))onRecovery(key);
   return;
  }
  const time=now();
  if(previous&&previous.reason===reason&&time-previous.at<900000){
   previous.repeats++;
   return;
  }
  incidents.set(key,{reason,at:time,repeats:0});
  onError(reason+(previous?.reason===reason&&previous.repeats?' ('+previous.repeats+' repeated warnings suppressed)':''));
 }
 async function tick(){
  if(stopped)return;
  let delay=60000;
  controller=new AbortController();
  const timeout=setTimer(()=>controller.abort(),120000);
  try{
   const response=await fetchImpl('http://127.0.0.1:'+port+'/api/internal/appointment-messages',{
    method:'POST',headers:{'Content-Type':'application/json','x-groompro-scheduler':token},
    body:JSON.stringify(state),signal:controller.signal
   });
   if(!response.ok){report('request','HTTP '+response.status);return}
   const result=await response.json();
   if(!result||typeof result!=='object'||Array.isArray(result))throw Error('Missing scheduler response');
   report('request',null);
   for(const job of jobs){
    const key=job==='message'?'cursor':job+'Cursor';
    if(state[job+'Done'])continue;
    const code=result.failures?.[key];
    if(code){
     // Retain this cursor and skip it while the other scans finish their pages.
     report(job,job+' '+(/^P[0-9]{4}$/.test(code)?code:'failed'));
     state[job+'Done']=true;
    }else{
     report(job,null);
     state[key]=result[key]||null;
     state[job+'Done']=!state[key];
    }
   }
   if(jobs.every(job=>state[job+'Done'])){
    for(const job of jobs)state[job+'Done']=false;
   }else delay=250;
  }catch{report('request',controller.signal.aborted?'timeout':'connection or response error')}
  finally{clearTimer(timeout);controller=null;if(!stopped)timer=setTimer(tick,delay)}
 }
 timer=setTimer(tick,10000);
 return ()=>{stopped=true;clearTimer(timer);controller?.abort();};
}
module.exports={startAppointmentScheduler};
// APPOINTMENT SCHEDULER ENDS HERE

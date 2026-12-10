const test=require('node:test'),assert=require('node:assert/strict');const {startAppointmentScheduler}=require('../scripts/appointment-scheduler.cjs');
function fixture(responses){const timers=[],calls=[],errors=[];const stop=startAppointmentScheduler({port:4321,token:'private-runtime-token',setTimer:(fn,delay)=>{const t={fn,delay};timers.push(t);return t;},clearTimer:t=>{if(t)t.cleared=true;},fetchImpl:async(...args)=>{calls.push(args);const next=responses.shift();if(next instanceof Error)throw next;return {ok:true,json:async()=>next};},onError:()=>errors.push(true)});return {calls,timers,errors,stop,next:async()=>{const t=timers.find(t=>!t.cleared&&!t.ran);t.ran=true;await t.fn();}};}
test('native loop advances pages quickly, then waits a minute, without a browser',async()=>{const f=fixture([{cursor:{tenantId:'a',ticketId:'t'}},{cursor:null}]);await f.next();assert.equal(f.calls[0][0],'http://127.0.0.1:4321/api/internal/appointment-messages');assert.equal(f.calls[0][1].headers['x-groompro-scheduler'],'private-runtime-token');assert.equal(f.timers.at(-1).delay,250);await f.next();assert.deepEqual(JSON.parse(f.calls[1][1].body).cursor,{tenantId:'a',ticketId:'t'});assert.equal(f.timers.at(-1).delay,60000);f.stop();assert.equal(f.timers.at(-1).cleared,true);});
test('failed checks retain their page cursor and stop cleanly',async()=>{const f=fixture([{cursor:{tenantId:'a',ticketId:'t'}},Error('server unavailable'),{cursor:null}]);await f.next();await f.next();assert.equal(f.errors.length,1);await f.next();assert.deepEqual(JSON.parse(f.calls[2][1].body).cursor,{tenantId:'a',ticketId:'t'});f.stop();});

test('waitlist scanning continues independently after message scan finishes',async()=>{const f=fixture([{cursor:null,waitlistCursor:{tenantId:'a',entryKey:'CUSTOMER_WAITLIST:entry',date:'2030-01-10'}},{cursor:null,waitlistCursor:null}]);await f.next();assert.equal(f.timers.at(-1).delay,250);await f.next();const body=JSON.parse(f.calls[1][1].body);assert.equal(body.messageDone,true);assert.equal(body.waitlistDone,false);assert.equal(body.waitlistCursor.date,'2030-01-10');assert.equal(f.timers.at(-1).delay,60000);f.stop();});

test('vaccination pages continue after appointment and waitlist scans finish',async()=>{const f=fixture([{cursor:null,waitlistCursor:null,vaccinationCursor:{tenantId:'a',vaccinationId:'v'}},{vaccinationCursor:null}]);await f.next();assert.equal(f.timers.at(-1).delay,250);await f.next();const body=JSON.parse(f.calls[1][1].body);assert.equal(body.messageDone,true);assert.equal(body.waitlistDone,true);assert.equal(body.vaccinationDone,false);assert.equal(body.vaccinationCursor.vaccinationId,'v');assert.equal(f.timers.at(-1).delay,60000);f.stop();});

test('prepaid pages continue independently with completed scans paused',async()=>{const f=fixture([{prepaidCursor:{tenantId:'a',entryKey:'PREPAID_PURCHASE:p'}},{prepaidCursor:null}]);await f.next();assert.equal(f.timers.at(-1).delay,250);await f.next();const body=JSON.parse(f.calls[1][1].body);assert.equal(body.messageDone,true);assert.equal(body.waitlistDone,true);assert.equal(body.vaccinationDone,true);assert.equal(body.prepaidDone,false);assert.equal(body.prepaidCursor.entryKey,'PREPAID_PURCHASE:p');assert.equal(f.timers.at(-1).delay,60000);f.stop();});

test('birthday pages continue independently after other message scans finish',async()=>{const f=fixture([{birthdayCursor:{tenantId:'a',customerId:'c'}},{birthdayCursor:null}]);await f.next();assert.equal(f.timers.at(-1).delay,250);await f.next();const b=JSON.parse(f.calls[1][1].body);assert.equal(b.prepaidDone,true);assert.equal(b.birthdayDone,false);assert.equal(b.birthdayCursor.customerId,'c');assert.equal(f.timers.at(-1).delay,60000);f.stop();});

test('custom staff rules page independently without restarting completed scans',async()=>{const f=fixture([{customRuleCursor:{tenantId:'a',auditId:'audit'}},{customRuleCursor:null}]);await f.next();assert.equal(f.timers.at(-1).delay,250);await f.next();const b=JSON.parse(f.calls[1][1].body);assert.equal(b.birthdayDone,true);assert.equal(b.customRuleDone,false);assert.equal(b.customRuleCursor.auditId,'audit');assert.equal(f.timers.at(-1).delay,60000);f.stop();});

test('conversation tenants advance independently and reset only after the whole scan',async()=>{const f=fixture([{conversationCursor:'tenant-a'},{conversationCursor:null},{}]);await f.next();assert.equal(f.timers.at(-1).delay,250);await f.next();let body=JSON.parse(f.calls[1][1].body);assert.equal(body.conversationCursor,'tenant-a');assert.equal(body.conversationDone,false);assert.equal(body.messageDone,true);assert.equal(f.timers.at(-1).delay,60000);await f.next();body=JSON.parse(f.calls[2][1].body);assert.equal(body.conversationDone,false);assert.equal(body.conversationCursor,null);f.stop()});

test('an individual failure pauses that scan without losing cursors or starving healthy pages',async()=>{
 const cursor={tenantId:'a',ticketId:'t'};
 const f=fixture([{cursor,waitlistCursor:{tenantId:'a',entryKey:'1'}},{failures:{cursor:'P2022'},waitlistCursor:{tenantId:'a',entryKey:'2'}},{},{}]);
 await f.next();await f.next();
 assert.equal(f.errors.length,1);assert.equal(f.timers.at(-1).delay,250);
 await f.next();const page=JSON.parse(f.calls[2][1].body);
 assert.equal(page.messageDone,true);assert.equal(page.waitlistCursor.entryKey,'2');
 assert.equal(f.timers.at(-1).delay,60000);
 await f.next();const retry=JSON.parse(f.calls[3][1].body);
 assert.deepEqual(retry.cursor,cursor);assert.equal(retry.messageDone,false);f.stop();
});

test('retries continue while repeat errors are summarized and recovery is logged once',async()=>{
 let time=0,tick,calls=0;
 const errors=[],recoveries=[];
 const stop=startAppointmentScheduler({port:4321,token:'test',now:()=>time,
  setTimer:(fn,delay)=>{if(delay!==120000)tick=fn;return fn},clearTimer:()=>{},
  onError:e=>errors.push(e),onRecovery:key=>recoveries.push(key),
  fetchImpl:async()=>({ok:true,json:async()=>++calls<=4?{cursor:null,failures:{cursor:'P2022'}}:{cursor:null}})});
 for(time of [0,60000,120000,900000,960000,1020000])await tick();
 assert.equal(calls,6);
 assert.deepEqual(errors,['message P2022','message P2022 (2 repeated warnings suppressed)']);
 assert.deepEqual(recoveries,['message']);
 stop();
});

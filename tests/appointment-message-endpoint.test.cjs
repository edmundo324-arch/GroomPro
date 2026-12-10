const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
function fixture(failure){const calls=[],api={},env={GROOMPRO_SCHEDULER_TOKEN:'a'.repeat(64)};new Function('require','exports','process',ts.transpileModule(fs.readFileSync('app/api/internal/appointment-messages/route.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(key=>key==='@/src/lib/save-time-clock'?{sweepClocks:async()=>{}}:key==='node:crypto'?require(key):key==='next/server'?{NextResponse:{json:Response.json}}:key==='@/src/lib/db'?{db:{}}:key==='@/src/lib/customer-conversation-runner'?{runConversationTenant:async()=>({cursor:null})}:key==='@/src/lib/custom-rule-runner'?{runCustomStaffRules:async()=>({cursor:null})}:key==='@/src/lib/birthday-message-runner'?{runBirthdayMessages:async()=>({cursor:null})}:key==='@/src/lib/prepaid-reminder-runner'?{runPrepaidReminders:async()=>({cursor:null})}:key==='@/src/lib/vaccination-reminder-runner'?{runVaccinationReminders:async()=>({cursor:null})}:key==='@/src/lib/waitlist-runner'?{runWaitlistMatches:async()=>({cursor:null})}:{runAppointmentMessages:async cursor=>{calls.push(cursor);if(failure)throw failure;return {cursor:null}}},api,{env});return {calls,env,post:(token,body={})=>api.POST({headers:new Headers(token?{'x-groompro-scheduler':token}:{}),json:async()=>body})};}
test('scheduler rejects missing, incorrect and multibyte credentials before database work',async()=>{const f=fixture();for(const key of [null,'b'.repeat(64),'é'.repeat(64)])assert.equal((await f.post(key)).status,401);assert.equal(f.calls.length,0);f.env.GROOMPRO_SCHEDULER_TOKEN='';assert.equal((await f.post('a'.repeat(64))).status,401);});
test('only the runtime credential can dispatch; malformed cursors are rejected',async()=>{const f=fixture();assert.equal((await f.post('a'.repeat(64),{cursor:{tenantId:2,ticketId:'t'}})).status,400);assert.equal(f.calls.length,0);const response=await f.post('a'.repeat(64),{cursor:{tenantId:'a',ticketId:'t'}});assert.equal(response.status,200);assert.equal(response.headers.get('Cache-Control'),'no-store');assert.deepEqual(f.calls,[{tenantId:'a',ticketId:'t'}]);});

test('invalid custom rule cursors cannot start a server scan',async()=>{const f=fixture();assert.equal((await f.post('a'.repeat(64),{customRuleCursor:{tenantId:'a',auditId:3}})).status,400);assert.equal(f.calls.length,0)});

test('retention scan cursor rejects malformed or oversized ticket identifiers',async()=>{const f=fixture();for(const value of [3,'x'.repeat(192)])assert.equal((await f.post('a'.repeat(64),{customRuleCursor:{tenantId:'a',auditId:'',retentionTicketId:value}})).status,400);assert.equal(f.calls.length,0)});

test('errors identify only the affected worker and a safe database code',async()=>{
 const f=fixture(Object.assign(Error('sensitive query'),{code:'P2022'}));
 const result=await (await f.post('a'.repeat(64))).json();
 assert.deepEqual(result.failures,{cursor:'P2022'});
 assert.equal(result.waitlistCursor,null);
 assert.ok(!JSON.stringify(result).includes('sensitive query'));
});

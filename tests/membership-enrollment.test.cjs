require('./load-ts.cjs');
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
function load(file,deps={}){const exports={};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports,require:n=>{if(n==='@/src/lib/request-policy')return {withRequestPolicy:handler=>handler};if(n==='@/src/lib/breed-classification')return require('../src/lib/breed-classification.ts');if(n==='@/src/lib/vip-activation-payout')return require('../src/lib/vip-activation-payout.ts');if(n==='@/src/lib/breed-store')return require('../src/lib/breed-store.ts');if(n in deps)return deps[n];throw Error(n)},Date,Intl,process});return exports}
const hours=load('src/lib/operating-hours.ts'),billing=load('src/lib/membership-billing.ts',{'./operating-hours':hours});
test('enrollment billing days follow location date rather than server midnight',()=>{const now=new Date('2026-10-02T02:00:00Z');assert.equal(+billing.nextMembershipBilling(now,[1],'America/Chicago'),+now);assert.equal(billing.nextMembershipBilling(now,[2],'America/Chicago').toISOString(),'2026-10-02T05:00:00.000Z');assert.equal(billing.nextMembershipBilling(new Date('2026-10-31T20:00:00Z'),[2],'America/Chicago').toISOString(),'2026-11-02T06:00:00.000Z')});
function fixture(options={vipBillingDays:[1,2,15,16]}){const writes=[];let enrolled=false;const tx={$queryRaw:async(strings)=>String(strings).startsWith('SELECT id FROM Membership')&&enrolled?[{id:'existing'}]:[],$executeRaw:async(strings,...values)=>{writes.push({sql:strings.join('?'),values})},ticket:{create:async({data})=>{writes.push(data);return data},findFirst:async({where})=>where.id==='ticket'&&where.customerId==='owner'?{id:'ticket'}:null},ticketPet:{upsert:async()=>{}},ticketLine:{create:async({data})=>{writes.push(data);return {...data,id:'fee-line'}}},pet:{update:async({data})=>writes.push(data)},tenantSetting:{create:async({data})=>writes.push(data)}};const db={customer:{findFirst:async()=>({id:'owner'})},pet:{findFirst:async()=>({id:'pet',name:'Buddy'})},location:{findFirst:async()=>({timezone:'America/Chicago'})},tenantSetting:{findUnique:async()=>({value:{active:true,name:'VIP Groom',priceCents:4500,items:[]}})},$transaction:async fn=>{const initial=writes.length;try{const result=await fn(tx);enrolled=true;return result}catch(e){writes.length=initial;throw e}}};const api=load('src/lib/actions/membership-actions.ts',{'next/server':{NextResponse:{json:(body,o)=>({body,status:o?.status||200})}},'node:crypto':require('node:crypto'),'@/src/lib/db':{db},'@/src/lib/workflow-settings':{workflowSettings:async()=>options},'@/src/lib/request-location':{requestLocation:async()=> 'location'},'@/src/lib/employee-session':{getActiveEmployeeSession:async()=>({user:{id:'seller'}})},'@/src/lib/ticket-number':{nextTicketNumber:async()=>1},'@/src/lib/audit':{writeAudit:async()=>{}},'@/src/lib/membership-billing':billing});const req=b=>({headers:{get:()=> 'tenant'},cookies:{get:()=>({value:'session'})},json:async()=>({customerId:'owner',petId:'pet',planId:'plan',ticketId:'ticket',billingDay:15,recurringPriceCents:1,...b})});return{api,req,writes,db,tx}}
test('VIP enrollment adds one $1 POS line, uses trusted plan price, clears eligibility and rejects duplicates',async()=>{const f=fixture();const result=await f.api.POST(f.req({}));assert.equal(result.status,201);const line=f.writes.find(w=>w.sourceKey);assert.equal(line.ticketId,'ticket');assert.equal(line.petId,'pet');assert.equal(result.body.activationLine.petId,'pet');assert.equal(line.unitPriceCents,100);assert.equal(line.totalCents,100);assert.equal(line.assignedUserId,'seller');assert.ok(f.writes.some(w=>w.vipEligible===false));const payment=f.writes.find(w=>w.sql?.startsWith('INSERT INTO MembershipPayment'));assert.ok(payment.values.includes(4500));assert.ok(!payment.sql.includes('START_VIP'));assert.equal((await f.api.POST(f.req({}))).status,400);assert.equal(f.writes.filter(w=>w.sourceKey).length,1)});
test('unsupported billing dates and unrelated tickets do not commit enrollment or activation lines',async()=>{const f=fixture();assert.equal((await f.api.POST(f.req({billingDay:3}))).status,400);assert.equal(f.writes.length,0);assert.equal((await f.api.POST(f.req({ticketId:'foreign-ticket'}))).status,400);assert.equal(f.writes.length,0)});
test('VIP commission hook ignores pending billing and preserves an existing first-payment award',async()=>{const rules=load('src/lib/compensation-rules.ts');const api=load('src/lib/membership-commission.ts',{'./compensation-rules':rules});assert.equal(await api.recordFirstBillingCommission({$queryRaw:async()=>[]},'tenant','pending'),null);let calls=0;const award={amountCents:300,userId:'seller'};const tx={$queryRaw:async()=>{calls++;return calls===1?[{id:'payment',membershipId:'membership'}]:calls===3?[{id:'payment'}]:[]},tenantSetting:{findUnique:async()=>({value:award})}};assert.equal(await api.recordFirstBillingCommission(tx,'tenant','payment'),award)});

test('weekly enrollment persists its cadence and Sunday zero without changing the tenant choices',async()=>{const f=fixture({vipBillingDays:[],vipBillingWeekdays:[0,3]});const result=await f.api.POST(f.req({billingCadence:'WEEKLY',billingDay:0}));assert.equal(result.status,201);assert.equal(result.body.billingCadence,'WEEKLY');assert.equal(result.body.billingDays[0],0);const schedule=f.writes.find(w=>w.settingKey?.startsWith('MEMBERSHIP_BILLING:'));assert.equal(schedule.value.cadence,'WEEKLY');assert.equal(schedule.value.days[0],0);const bad=fixture({vipBillingDays:[],vipBillingWeekdays:[0]});assert.equal((await bad.api.POST(bad.req({billingCadence:'WEEKLY',billingDay:1}))).status,400);assert.equal(bad.writes.length,0)});

test('customer VIP history keeps each dog’s pending and processed payments with its membership',async()=>{
 const f=fixture();
 f.db.tenantSetting.findMany=async()=>[];
 f.db.$queryRaw=async(sql,...args)=>{
  if(sql.join('?').includes('FROM MembershipPayment')){
   assert.deepEqual(args,['tenant','owner']);
   return [{id:'upcoming',membershipId:'a',status:'PENDING'},{id:'past',membershipId:'b',status:'PAID'}];
  }
  return ['a','b'].map(id=>({id,customerId:'owner',billingDay:15}));
 };
 const r=await f.api.GET({...f.req({}),nextUrl:new URL('https://test/api/memberships?customerId=owner')});
 assert.equal(r.body.memberships[0].payments.length,1);
 assert.equal(r.body.memberships[0].payments[0].id,'upcoming');
 assert.equal(r.body.memberships[1].payments[0].id,'past');
});

test('enrollment immediately creates the dated recurring ticket and snapshots the shop payout',async()=>{
 for(const [full,expected] of [[false,100],[true,4500]]){
  const f=fixture({vipBillingDays:[15],vipStartAtPlanPrice:full,vipActivationPayoutPercent:25});
  const r=await f.api.POST(f.req({}));
  assert.equal(r.status,201);
  const fee=r.body.activationLine,recurring=f.writes.find(w=>w.lines?.create);
  assert.equal(fee.assignedUserId,'seller');
  assert.equal(fee.unitPriceCents,expected);
  assert.equal(fee.commissionPct,25);
  assert.equal(recurring.totalCents,4500);
  assert.equal(recurring.scheduledStart.toISOString(),r.body.firstBillingAt);
  assert.equal(recurring.lines.create.sourceKey,'MEMBERSHIP_BILLING:'+recurring.id);
  assert.equal(recurring.pets.create.petId,'pet');
  const payment=f.writes.find(w=>w.sql?.startsWith('INSERT INTO MembershipPayment'));
  assert.equal(payment.values[0],recurring.id);
 }
});

test('settling the recurring POS records the payment and opens the following billing date',async()=>{
 const {settleRecurringTicket}=require('../src/lib/settle-recurring-ticket.ts');
 const paid=[],created=[],schedules=[];
 const due=new Date('2026-12-15T06:00:00Z');
 const payment={membershipId:'membership',membershipStatus:'ACTIVE',petId:'pet',customerId:'owner',amountCents:12000,recurringPriceCents:12000,scheduledFor:due,status:'PENDING',name:'Daisy VIP'};
 const tx={
  $queryRaw:async sql=>sql.join('?').includes('AS membershipStatus')?[payment]:[],
  $executeRaw:async(sql,...values)=>paid.push({sql:sql.join('?'),values}),
  ticket:{aggregate:async()=>({_max:{orderNumber:4}}),create:async({data})=>created.push(data)},
  posDraft:{aggregate:async()=>({_max:{orderNumber:null}})},
  tenantSetting:{findUniqueOrThrow:async()=>({value:{days:[15],cadence:'MONTHLY',timezone:'America/Chicago'}}),update:async({data})=>schedules.push(data)}
 };
 const ticket={id:'due',customerId:'owner',locationId:'shop',lines:[{sourceKey:'MEMBERSHIP_BILLING:due',petId:'pet',totalCents:12000}]};
 await settleRecurringTicket(tx,'tenant',ticket,due);
 assert.equal(created.length,1);
 assert.equal(created[0].scheduledStart.toISOString(),'2027-01-15T06:00:00.000Z');
 assert.equal(created[0].totalCents,12000);
 assert.equal(schedules[0].value.ticketId,created[0].id);
 assert.match(paid[0].sql,/status='PAID'/);
 assert.equal(paid[1].values[0],created[0].id);
 ticket.lines[0].totalCents=1;
 await assert.rejects(settleRecurringTicket(tx,'tenant',ticket,due),/amount/);
 assert.equal(created.length,1);
});

test('VIP activation payout uses the pre-tax membership price or the chosen group flat fee',()=>{
 const {enrollmentPayout}=require('../src/lib/vip-activation-payout.ts');
 assert.equal(enrollmentPayout({},null,12000).amountCents,600);
 const config={byGroup:true,shared:{method:'FLAT',value:3.25},groups:{FULL_WASH:{method:'FLAT',value:10},SELF_SERVICE:{method:'PERCENT',value:2.5},GROOMING:{method:'PERCENT',value:12}}};
 const payout=group=>enrollmentPayout({vipActivationPayout:config},group,12000).amountCents;
 assert.equal(payout('FULL_WASH'),1000);assert.equal(payout('SELF_SERVICE'),300);assert.equal(payout('GROOMING'),1440);
 assert.equal(payout(null),325);config.byGroup=false;assert.equal(payout('GROOMING'),325);
 assert.throws(()=>payout('other'),/group/);
});

test('closing the activation ticket credits the saved payout to its salesperson',async()=>{
 const {finalizeTicketCommissions}=load('src/lib/employee-compensation.ts',{
  './prepaid-lines':{},'./db':{},'./workflow-settings':{},'./operating-hours':{},'./compensation-rules':{}
 });
 for(const [amount,expected] of [[600,600],[0,0],[null,25]]){
  let saved;
  const tx={ticketLine:{findMany:async()=>[{id:'activation',sourceKey:'MEMBERSHIP_START:m',assignedUserId:'seller',commissionPct:25,totalCents:100}],update:async({data})=>{saved=data.commissionCents}},
   tenantSetting:{findUnique:async({where})=>{assert.equal(where.tenantId_settingKey.tenantId,'shop');return {value:{activationPayout:amount===null?undefined:{amountCents:amount}}}}}};
  await finalizeTicketCommissions(tx,'shop','ticket');assert.equal(saved,expected);
 }
});

test('the signed price and the plan group determine the activation payout on enrollment',async()=>{
 const f=fixture({vipBillingDays:[15],vipActivationPayout:{byGroup:true,groups:{FULL_WASH:{method:'PERCENT',value:10}}}});
 f.db.tenantSetting.findUnique=async()=>({value:{active:true,name:'Wash',priceCents:15000,items:[],membershipGroup:'FULL_WASH'}});
 const read=f.tx.$queryRaw;
 f.tx.$queryRaw=async(strings,...args)=>String(strings).includes('FROM SignedDocument')?[{signatureData:JSON.stringify({quote:[{petId:'pet',planId:'plan',billing:'MONTHLY:15',priceCents:12000,startFeeCents:100}]})}]:read(strings,...args);
 const result=await f.api.POST(f.req({signedAgreementId:'signed'}));
 assert.equal(result.status,201);
 assert.equal(result.body.activationLine.totalCents,100);
 const snap=f.writes.find(w=>w.settingKey?.startsWith('MEMBERSHIP_BILLING:')).value.activationPayout;
 assert.equal(snap.preTaxPriceCents,12000);assert.equal(snap.amountCents,1200);assert.equal(snap.group,'FULL_WASH');
});

test('a reopened customer ticket can find the signed offer and finish once using its saved terms',async()=>{
 const f=fixture();
 const signatureData=JSON.stringify({quote:[{petId:'pet',planId:'plan',planName:'Daisy VIP',priceCents:12000,billing:'MONTHLY:15'}]});
 const docs=[{id:'agreement',petId:'pet',signatureData,signedAt:new Date()}];
 const staff=load('app/api/customer-agreement/staff/route.ts',{
  'next/server':{NextResponse:{json:body=>body}},'@/src/lib/db':{db:{$queryRaw:async(sql,...args)=>{
    assert.deepEqual(args,['tenant','owner']);assert.match(sql.join('?'),/d.membershipId IS NULL/);return docs;
  }}},'@/src/lib/employee-session':{getActiveEmployeeSession:async()=>({user:{id:'seller'}})},
  '@/src/lib/customer-agreement-model':{},'@/src/lib/customer-agreement-store':{isAgreementToken:()=>false},
  '@/src/lib/customer-agreement-signing':{},'@/src/lib/roles':{}
 });
 const req={headers:{get:k=>k==='x-tenant-id'?'tenant':null},cookies:{get:()=>({value:'session'})},nextUrl:new URL('https://test/?enrollmentCustomer=owner')};
 const {agreements:[offer]}=await staff.GET(req);
 const original=f.tx.$queryRaw;f.tx.$queryRaw=async(sql,...args)=>String(sql).includes('FROM SignedDocument')?[{signatureData}]:original(sql,...args);
 const finish=()=>f.api.POST(f.req({signedAgreementId:offer.documentId,petId:offer.petId,planId:offer.planId,billingDay:Number(offer.billing.split(':')[1])}));
 const r=await finish();assert.equal(r.status,201);assert.equal(r.body.activationLine.totalCents,100);
 assert.equal(f.writes.find(row=>row.lines?.create).totalCents,12000);
 assert.equal((await finish()).status,400);
});

require('./load-ts.cjs');const test=require('node:test'),assert=require('node:assert/strict');const {reportingSetting,reportHistoryPage}=require('../src/lib/offline-report-source.ts');
const allowed=new Set(['c']),tickets=new Set(['t']),staff=new Set(['u']);
const clean=(settingKey,value)=>reportingSetting({id:'row',settingKey,value},allowed,tickets,staff,false,'u','shop');
test('report archive omits gift redemption codes, unrelated customer records and rule message content',()=>{const gift=clean('GIFT_CARD:g',{id:'g',last4:'1234',code:'SECRET',codeHash:'SECRET',entries:[]});assert.equal(gift.value.code,undefined);assert.equal(gift.value.codeHash,undefined);assert.equal(clean('CUSTOMER_DEPOSIT:d',{customerId:'other',locationId:'shop'}),null);assert.equal(clean('TIME_CLOCK:other',{shifts:[]}),null);assert.equal(clean('TICKET_TIPS:t',{shares:[{userId:'u',amountCents:10}]}).value.shares.length,1);assert.equal(clean('CUSTOMER_REFERRAL:c',{referralSource:'Friend'}).value.referralSource,'Friend');assert.deepEqual(clean('CUSTOM_RULE:r',{id:'r',name:'Review',actions:[{body:'private'}]}).value,{id:'r',name:'Review'});assert.equal(clean('SMS_API_KEY','secret'),null);});
test('source pagination retains tenant and shop filters and never selects payment-provider tokens',async()=>{const calls=[],client={customer:{findMany:async()=>[{id:'c'}]},ticket:{findMany:async q=>{calls.push(q);return[]}}};const r=await reportHistoryPage('tenant','shop','u',false,true,'tickets','previous',client);assert.equal(r.next,null);assert.deepEqual(calls[0].where,{tenantId:'tenant',locationId:'shop',id:{gt:'previous'}});assert.equal(calls[0].take,250);assert.deepEqual(calls[0].select.payments,{select:{id:true,amount:true}});assert.equal(calls[0].select.customer.select.cardToken,undefined);});

test('personal history omits coworker earnings before download and keeps sales',async()=>{
 const lines=['self','other'].map(assignedUserId=>({assignedUserId,commissionCents:500,totalCents:2000}));
 const client={ticket:{findMany:async()=>[{id:'t',lines}]},user:{findMany:async()=>[{id:'self'}]}};
 const load=async(manager,hide)=> (await reportHistoryPage('tenant','shop','self',manager,hide,'tickets','',client)).rows[0].lines;
 for(const rows of [await load(false,false),await load(true,true)]){
  assert.equal(rows[0].commissionCents,500);assert.equal('commissionCents' in rows[1],false);assert.equal(rows[1].totalCents,2000);
 }
 assert.equal((await load(true,false))[1].commissionCents,500);
});

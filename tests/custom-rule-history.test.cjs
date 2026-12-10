require('./load-ts.cjs');const test=require('node:test'),assert=require('node:assert/strict');const {customRuleHistory,rememberRuleDelivery,ruleDeliveryResult}=require('../src/lib/custom-rule-history.ts');
test('history preserves delivery uncertainty and customer-sharing scope',async()=>{const at=new Date('2026-11-20T12:00:00Z'),client={auditEntry:{findMany:async q=>{assert.equal(q.where.tenantId,'tenant');return[{id:'task',occurredAt:at,action:'CUSTOM_RULE_TASK',customerId:'allowed',details:{ruleId:'rule'}},{id:'hidden',occurredAt:at,action:'CUSTOM_RULE_NOTICE',customerId:'hidden',details:{ruleId:'rule'}}]}},tenantSetting:{findMany:async q=>{assert.equal(q.where.tenantId,'tenant');if(q.where.OR)return[{settingKey:'CUSTOM_RULE_ERROR:a',value:{ruleId:'rule',customerId:'allowed',checkedAt:at.toISOString(),message:'Finish customer email setup.'}},{settingKey:'CUSTOM_RULE_ERROR:b',value:{ruleId:'rule',customerId:'hidden',checkedAt:at.toISOString(),message:'Private'}}];return['allowed','hidden'].map(customerId=>({value:{ruleId:'rule',customerId,communicationId:customerId,channel:'EMAIL',recordedAt:at.toISOString()}}))}},customer:{findMany:async()=>[{id:'allowed'}]},communication:{findMany:async q=>{assert.deepEqual(q.where.id.in,['allowed']);return[{id:'allowed',deliveryStatus:'UNKNOWN',createdAt:at}]}}};const rows=await customRuleHistory(client,'tenant');assert.equal(rows.length,3);assert.ok(rows.some(r=>r.action==='Last failed attempt'&&r.result==='Finish customer email setup.'));assert.ok(rows.some(r=>r.result.includes('Outcome unknown')));assert.ok(!rows.some(r=>r.id==='hidden'))});
test('delivery references never store customer message bodies or overwrite the original event',async()=>{const writes=[],client={tenantSetting:{upsert:async q=>writes.push(q)}};await rememberRuleDelivery(client,'tenant',{id:'r',name:'VIP'},'event','communication','customer','SMS');assert.equal(writes[0].create.tenantId,'tenant');assert.deepEqual(writes[0].update,{});assert.equal(writes[0].create.value.body,undefined);assert.match(ruleDeliveryResult('ACCEPTED'),/not confirmed/)});
test('history queries only existing TenantSetting fields and ranks retries by checkedAt',async()=>{
 const schema=require('node:fs').readFileSync('prisma/schema.prisma','utf8').split('model TenantSetting {')[1].split('}')[0];
 const client={auditEntry:{findMany:async()=>[]},tenantSetting:{findMany:async q=>{
  for(const key of Object.keys(q.orderBy||{}))assert.ok(schema.split(/\s+/).includes(key),key);
  assert.equal(q.where.tenantId,'tenant');
  if(!q.where.OR)return [{value:null}];
  assert.equal(q.take,undefined);
  return Array.from({length:105},(_,i)=>({settingKey:'CUSTOM_RULE_TASK_ERROR:'+i,value:{ruleId:'x',checkedAt:new Date(1700000000000+i*1000).toISOString()}}));
 }}};
 const rows=await customRuleHistory(client,'tenant');
 assert.equal(rows.length,100);
 assert.equal(rows[0].id,'CUSTOM_RULE_TASK_ERROR:104');
 assert.equal(rows.at(-1).id,'CUSTOM_RULE_TASK_ERROR:5');
});

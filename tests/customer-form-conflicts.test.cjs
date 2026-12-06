require('./load-ts.cjs');
const test=require('node:test');
const assert=require('node:assert/strict');
const {reconcileCustomer,contactSlots}=require('../src/lib/customer-form-conflicts.ts');
const main={id:'main',number:'5551112222',isPrimary:true};
const second={number:'5553334444',contactName:'Edmundo'};
const profile=phones=>({phones:contactSlots(phones)});
test('a late first load restores the primary contact alongside the new second contact',()=>{
 const result=reconcileCustomer(profile([]),profile([second]),profile([main]));
 assert.equal(result.conflict,false);
 assert.deepEqual(result.values.phones.filter(p=>p.number).map(p=>p.number).sort(),[main.number,second.number]);
});
test('separate changes to an existing contact merge even when server metadata changes',()=>{
 const result=reconcileCustomer(profile([main]),profile([{...main,contactName:'Front desk'}]),profile([{...main,relationship:'Owner',updatedAt:'new'}]));
 assert.equal(result.conflict,false);
 assert.equal(result.values.phones[0].contactName,'Front desk');
 assert.equal(result.values.phones[0].relationship,'Owner');
});
test('conflicting numbers show both versions and either choice preserves a separate addition',()=>{
 const draft=profile([{...main,number:'5556667777'},second]);
 const latest=profile([{...main,number:'5559998888'}]);
 for(const useSaved of [true,false]){
  const result=reconcileCustomer(profile([main]),draft,latest,useSaved);
  assert.deepEqual(result.differences,[{path:['phones','main','number'],entered:'5556667777',fresh:'5559998888'}]);
  assert.equal(result.values.phones[0].number,useSaved?'5559998888':'5556667777');
  assert.equal(result.values.phones[1].contactName,'Edmundo');
 }
});

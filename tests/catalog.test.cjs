require('./load-ts.cjs');
const test=require('node:test'),assert=require('node:assert/strict');
const {catalogInput}=require('../src/lib/catalog-input.ts');
const service={kind:'services',name:' Groom ',priceCents:6500,durationMin:60,active:true};
test('catalog validates money and duration without silently replacing bad input',()=>{assert.equal(catalogInput(service).name,'Groom');for(const priceCents of [-1,NaN,Infinity,1.5,'10'])assert.throws(()=>catalogInput({...service,priceCents}));for(const durationMin of [0,4,1441,NaN])assert.throws(()=>catalogInput({...service,durationMin}));assert.throws(()=>catalogInput({...service,commissionPct:101}));});
test('packages require distinct services and positive integer quantities',()=>{const pkg={kind:'packages',name:'Bundle',priceCents:100,active:true};assert.throws(()=>catalogInput({...pkg,items:[]}));assert.throws(()=>catalogInput({...pkg,items:[{serviceId:'a',quantity:0}]}));assert.throws(()=>catalogInput({...pkg,items:[{serviceId:'a',quantity:1},{serviceId:'a',quantity:2}]}));assert.equal(catalogInput({...pkg,items:[{serviceId:'a',quantity:2}]}).items[0].quantity,2)});


test('VIP plans have package items and validated recurring billing dates',()=>{const plan={kind:'plans',name:'VIP',priceCents:4500,active:true,items:[{serviceId:'bath',quantity:2,role:'BATH'}],billingDay:1,billingDaySecond:15};const result=catalogInput(plan);assert.equal(result.items[0].role,'BATH');assert.equal(result.billingDaySecond,15);for(const day of [29,30,31])assert.equal(catalogInput({...plan,billingDay:day}).billingDay,day);for(const change of [{billingDay:0},{billingDay:32},{billingDaySecond:1},{items:[]}])assert.throws(()=>catalogInput({...plan,...change}))});

test('service workflow defaults validate without overwriting omitted legacy values',()=>{for(const workflowRole of ['PREP','BATH','DRY','GROOM','ADD_ON'])assert.equal(catalogInput({...service,workflowRole}).workflowRole,workflowRole);assert.equal(catalogInput(service).workflowRole,undefined);assert.throws(()=>catalogInput({...service,workflowRole:'PRODUCT'}));});
test('packages and VIP plans retain explicit Dry and other assignments',()=>{for(const kind of ['packages','plans'])for(const role of ['PREP','BATH','DRY','GROOM','ADD_ON'])assert.equal(catalogInput({kind,name:'Bundle',priceCents:100,active:true,items:[{serviceId:'a',quantity:1,role}]}).items[0].role,role);});

test('promoting service selection is independent and omitted values stay omitted',()=>{assert.equal(catalogInput({...service,promotingServices:true,favorite:false}).promotingServices,true);assert.equal(catalogInput({...service,promotingServices:false,favorite:true}).promotingServices,false);assert.equal(catalogInput(service).promotingServices,undefined);assert.throws(()=>catalogInput({...service,promotingServices:'true'}));});

test('service tax choice preserves imported fields and never changes taxes on unrelated edits',()=>{
 const {serviceTaxChange}=require('../src/lib/catalog-input.ts');
 const {defaultTicketTax}=require('../src/lib/dog-ticket-summary.ts');
 const old={Tax1:'original',taxable:true};
 assert.deepEqual(serviceTaxChange(old,catalogInput(service).serviceTaxable),{});
 const changed=serviceTaxChange(old,catalogInput({...service,serviceTaxable:false}).serviceTaxable);
 assert.deepEqual(changed.taxConfiguration,{Tax1:'original',taxable:false});
 assert.equal(defaultTicketTax([{totalCents:10000},{totalCents:2000,service:changed}],8.25),825);
 assert.equal(old.taxable,true);
 assert.throws(()=>catalogInput({...service,serviceTaxable:'false'}));
 assert.throws(()=>serviceTaxChange(['legacy'],false));
});

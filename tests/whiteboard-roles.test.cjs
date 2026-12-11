require('./load-ts.cjs');
const test=require('node:test'),assert=require('node:assert/strict');
const {bathTeamRoles,boardAssignmentRoles}=require('../src/lib/whiteboard-roles.ts');
test('bath team combines only the tenant-selected roles',()=>{assert.deepEqual(bathTeamRoles({}),['BATH']);assert.deepEqual(bathTeamRoles({prepWithBather:true}),['PREP','BATH']);assert.deepEqual(bathTeamRoles({dryWithBather:true}),['BATH','DRY']);assert.deepEqual(bathTeamRoles({prepWithBather:true,dryWithBather:true}),['PREP','BATH','DRY']);assert.deepEqual(boardAssignmentRoles('GROOM',{prepWithBather:true,dryWithBather:true}),['GROOM']);});

test('unavailable assignments retain the worker name without exposing a missing identity',()=>{
 const {unavailableEmployeeLabel}=require('../src/lib/employee-name.ts');
 assert.equal(unavailableEmployeeLabel({firstName:'Hailey',lastName:'Puly'}),'Hailey Puly — Unavailable — reassign');
 assert.equal(unavailableEmployeeLabel({displayName:'Abby',firstName:'Other'}),'Abby — Unavailable — reassign');
 assert.equal(unavailableEmployeeLabel(null),'Unavailable — reassign');
});

test('recover an all-add-on grooming package by service identity only',()=>{
 const {recoverPackageRoles}=require('../src/lib/recover-package-roles.ts');
 const catalog=['PREP','BATH','GROOM','ADD_ON'].map((role,i)=>({role,quantity:1,serviceId:'s'+i,packageId:'pkg'}));
 const lines=catalog.map((item,i)=>({...item,id:String(i),role:'ADD_ON',petId:'elvis',lineType:'SERVICE',packageGroupKey:'group'}));
 const recover=(rows,items=catalog)=>recoverPackageRoles(rows,items).map(l=>l.role);
 assert.deepEqual(recover(lines,[...catalog].reverse()),['PREP','BATH','GROOM','ADD_ON']);
 for(const change of [{role:'BATH'},{packageId:null},{petId:'other'},{quantity:2},{serviceId:'s1'},{lineType:'PRODUCT'},{packageGroupKey:'other'}]){
  const rows=[{...lines[0],...change},...lines.slice(1)];
  assert.deepEqual(recover(rows),rows.map(l=>l.role));
 }
 assert.deepEqual(recover(lines,catalog.slice(0,3)),lines.map(l=>l.role));
 assert.ok(lines.every(l=>l.role==='ADD_ON'));
});
test('legacy POS identification followed by Whiteboard recovery preserves cash amounts and original rows',()=>{
 const {identifyPackageLines}=require('../src/lib/package-identification.ts');
 const {recoverPackageRoles}=require('../src/lib/recover-package-roles.ts');
 const items=['PREP','BATH','GROOM'].map((role,i)=>({role,packageId:'y',quantity:1,serviceId:'s'+i,service:{name:'service'+i}}));
 const rows=items.map((it,i)=>({id:String(i),description:'Yorkie · '+it.service.name,serviceId:it.serviceId,role:'ADD_ON',lineType:'SERVICE',quantity:1,petId:'elvis',priceCents:3066+i}));
 const result=recoverPackageRoles(identifyPackageLines(rows,[{id:'y',name:'Yorkie',items}]),items);
 assert.deepEqual(result.map(l=>l.role),['PREP','BATH','GROOM']);
 assert.deepEqual(result.map(l=>l.priceCents),rows.map(l=>l.priceCents));
 assert.ok(rows.every(l=>l.role==='ADD_ON'&&!l.packageId));
});

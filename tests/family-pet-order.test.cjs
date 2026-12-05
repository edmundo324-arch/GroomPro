require('./load-ts.cjs');
const test=require('node:test'),assert=require('node:assert/strict');
const {inFamilyOrder}=require('../src/lib/family-pet-order.ts');
test('Philip’s notes and profile follow the displayed ticket roster with colors attached to the same pets',()=>{
 const pets=[{id:'b',name:'Buddy180',color:'green'},{id:'e',name:'Elvis180',color:'blue'},{id:'n',name:'Nala180',color:'lavender'},{id:'o',name:'Oreo180',color:'pink'}];
 const order=['e','o','b','n'];
 const result=inFamilyOrder(pets,order);
 assert.deepEqual(result.map(p=>[p.name,p.color]),[['Elvis180','blue'],['Oreo180','pink'],['Buddy180','green'],['Nala180','lavender']]);
 assert.deepEqual(inFamilyOrder(pets.slice(0,3),order).map(p=>p.id),['e','b','n']);
 assert.deepEqual(pets.map(p=>p.id),['b','e','n','o']);
});

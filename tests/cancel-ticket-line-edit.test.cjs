require('./load-ts.cjs');
const test=require('node:test'),assert=require('node:assert/strict');
const {cancelTicketLineEdit}=require('../src/lib/cancel-ticket-line-edit.ts');
const line={id:'bath',assignedUserId:'original'};
test('Go Back removes the rejected assignment from retry and restores the original worker',()=>{
 const edits=new Map([['bath',{assignedUserId:'off'}]]);
 assert.deepEqual(cancelTicketLineEdit(edits,line,{assignedUserId:'off'}),{assignedUserId:'original'});
 assert.equal(edits.size,0);
});
test('cancellation preserves independent edits and a newer worker choice',()=>{
 const edits=new Map([['bath',{assignedUserId:'next',quantity:2}],['prep',{quantity:3}]]);
 assert.deepEqual(cancelTicketLineEdit(edits,line,{assignedUserId:'off'}),{});
 assert.deepEqual(edits.get('bath'),{assignedUserId:'next',quantity:2});
 cancelTicketLineEdit(edits,line,{assignedUserId:'next'});
 assert.deepEqual(edits.get('bath'),{quantity:2});
 assert.deepEqual(edits.get('prep'),{quantity:3});
});

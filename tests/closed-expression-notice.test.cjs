const test=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'), ts=require('typescript');
require('./load-ts.cjs');
function load(file,deps){
 const exports={};
 const js=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function('require','exports',js)(id=>{if(!(id in deps))throw Error('Missing '+id);return deps[id]},exports);
 return exports;
}
test('acknowledge only finalized notices without changing any service, amount or customer decision',async()=>{
 let status='OPEN',removed=false,audit;
 const tx={$queryRaw:async()=>[],tenantSetting:{
  findUnique:async()=>({value:{readyAt:'initial',result:'DONE_NOT_REQUESTED'}}),
  delete:async()=>{removed=true}
 },ticket:{findFirst:async({where})=>{
  assert.deepEqual([where.tenantId,where.locationId,where.id],['shop','main','id']);
  return where.status.in.includes(status)?{id:'id'}:null;
 }},auditEntry:{create:async({data})=>{audit=data}}};
 const {resolveAnalNotice}=load('src/lib/board-anal.ts',{'./dog-ticket-summary':require('../src/lib/dog-ticket-summary.ts'),'./pricing':{},'./db':{db:{$transaction:fn=>fn(tx)}},'./workflow-settings':{},'./board-display':{}});
 const acknowledge=stamp=>resolveAnalNotice('shop','main','id','pet','operator',stamp,'ACKNOWLEDGE_CLOSED');
 await assert.rejects(acknowledge('initial'),/Refresh/);
 assert.equal(removed,false);
 status='CLOSED';
 await assert.rejects(acknowledge('stale'),/changed/);
 assert.equal(removed,false);
 await acknowledge('initial');
 assert.equal(removed,true);
 assert.equal(audit.details.decision,'ACKNOWLEDGE_CLOSED');
 assert.equal(audit.actorUserId,'operator');
});

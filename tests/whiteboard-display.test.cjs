require('./load-ts.cjs');
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
const {boardDefaults,quoteForDate,validateBoard,expressionLine}=require('../src/lib/board-display.ts');
function compile(path,deps){
 const code=ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const result={};new Function('exports','require',code)(result,k=>deps[k]||require(k));return result;
}
test('factory palette and quote schedule cover six grooming types and all 55 supplied quotes',()=>{
 assert.equal(boardDefaults.frequency,'monthly');assert.deepEqual(boardDefaults.quotes.slice(0,6).map(g=>g.quotes.length),[30,5,5,5,5,5]);
 assert.deepEqual(Object.values(boardDefaults.typeColors),['#0000ff','#0000ff','#0000ff','#9900ff','#9900ff','#9900ff']);
 const sequence=Array.from({length:12},(_,i)=>String(i+1)),schedule={...boardDefaults,sequence,startsOn:'2027-12-01'};
 assert.equal(quoteForDate(schedule,'2028-02-29'),'3');assert.equal(quoteForDate(schedule,'2028-12-01'),'1');
 assert.equal(quoteForDate({...schedule,frequency:'weekly'},'2027-12-08'),'2');assert.equal(quoteForDate({...schedule,frequency:'daily'},'2027-12-02'),'2');
 assert.throws(()=>validateBoard({...schedule,sequence:[...sequence,'13']}));
});
test('shop display history counts distinct viewed days across devices and rejects a foreign stamp',async()=>{
 const rows=new Map();const api=compile('app/api/whiteboard/quotes/route.ts',{'next/server':{NextResponse:Response},'@/src/lib/request-policy':{withRequestPolicy:fn=>fn},'@/src/lib/request-location':{requestLocation:async()=> 'north'},'@/src/lib/db':{db:{location:{findFirst:async()=>({timezone:'America/Chicago'})},tenantSetting:{upsert:async({create})=>rows.set(create.settingKey,create),findMany:async()=>Array.from(rows.values())}}}});
 const req=(date,tenantId='shop')=>({headers:{get:()=> 'shop'},json:async()=>({tenantId,locationId:'north',date,quote:'Together'})});
 for(const day of ['2026-12-01','2026-12-01','2026-12-04'])assert.equal((await api.POST(req(day))).status,200);
 assert.equal((await api.POST(req('2026-12-03','other'))).status,403);
 assert.deepEqual((await (await api.GET(req())).json()).history,[{quote:'Together',first:'2026-12-01',last:'2026-12-04',days:2}]);
});
test('per-dog anal result changes billing once and queues only a staff notice',async()=>{
 const ticket={id:'t',pets:[{id:'p',petId:'b',pet:{name:'Bonita'}},{id:'s',petId:'x',pet:{name:'Buddy'}}],lines:[{id:'l',petId:'b',description:'Anal Expression G',unitPriceCents:2035,totalCents:2035,discountCents:0,commissionCents:0}],status:'OPEN',tipCents:0,salesTaxCents:0};
 const audit=[],settings=new Map(),tx={$queryRaw:async()=>[],ticket:{findFirst:async()=>ticket,update:async({data})=>Object.assign(ticket,data)},ticketPet:{update:async({where,data})=>Object.assign(ticket.pets.find(v=>v.id===where.id),data)},ticketLine:{findMany:async()=>ticket.lines,create:async({data})=>ticket.lines.push({...data,totalCents:0}),update:async({where,data})=>Object.assign(ticket.lines.find(v=>v.id===where.id),data),aggregate:async()=>({_sum:{totalCents:ticket.lines.reduce((s,l)=>s+l.totalCents,0)}})},auditEntry:{create:async({data})=>audit.push(data)},tenantSetting:{findUnique:async({where})=>settings.get(where.tenantId_settingKey.settingKey),upsert:async({create})=>settings.set(create.settingKey,create)}};
 const {recordAnalResult}=compile('src/lib/board-anal.ts',{'./dog-ticket-summary':require('../src/lib/dog-ticket-summary.ts'),'./pricing':{},'./db':{db:{$transaction:fn=>fn(tx)}},'./workflow-settings':{workflowSettings:async()=>({boardDisplay:boardDefaults,posLayout:{automaticNewTicketTax:true,taxRatePct:8.25}})},'./board-display':{expressionLine,outcomes:Object.keys(boardDefaults.notices)}});
 const mark=(dog,result)=>recordAnalResult('shop','loc','t',dog,'staff',result);
 ticket.lines.push({id:'exempt',description:'Exempt service',totalCents:10000,service:{taxConfiguration:{taxable:false}}});
 await mark('b','NOT_NEEDED');assert.equal(ticket.totalCents,10000);assert.match(ticket.lines[0].description,/Not needed/);
 await mark('b','DONE_REQUESTED');assert.equal(ticket.totalCents,12203);assert.equal(ticket.salesTaxCents,168);assert.equal(ticket.lines[0].description,'Anal Expression G');
 await mark('x','DONE_NOT_REQUESTED');await mark('x','DONE_NOT_REQUESTED');assert.equal(ticket.lines.length,3);assert.equal(ticket.status,'OPEN');assert.equal(settings.get('PICKUP_ANAL:loc:t:x').value.pets,'Buddy');
 assert.equal(ticket.lines[2].assignedUserId,null);
 assert.equal(audit.at(-1).actorUserId,'staff');
 assert.equal(audit.at(-1).details.petId,'x');
 assert.equal(audit.length,3);
});

test('mixed ink can be set to black, customized, and reopened without changing time or rows',()=>{
 const {BoardDisplaySettings}=compile('src/components/board-display-settings.tsx',{
  './floating-color-picker':{ColorSwatch:'color-swatch'},'../lib/employee-fetch':{},'../lib/board-display':require('../src/lib/board-display.ts'),
  react:{useState:v=>[v,()=>{}],useEffect:()=>{}}
 });
 let value=boardDefaults;
 function controls(){
  const nodes=[];
  function walk(node){
   if(Array.isArray(node))return node.forEach(walk);
   if(!node?.props)return;
   nodes.push(node.props);walk(node.props.children);
  }
  walk(BoardDisplaySettings({value,onChange:v=>{value=v}}));
  return nodes;
 }
 const black=nodes=>nodes.find(p=>p.children==='Use black for all grooming types');
 black(controls()).onClick();
 assert.deepEqual(Object.values(value.typeColors),Array(6).fill('#000000'));
 assert.equal(black(controls()),undefined);
 const shared=()=>controls().find(p=>p.label==='Use One Color for All Grooming Types');
 shared().onChange('#135741');
 assert.equal(shared().value,'#135741');
 assert.deepEqual(Object.values(value.typeColors),Array(6).fill('#135741'));
 assert.deepEqual({...value,typeColors:boardDefaults.typeColors},boardDefaults);
});

const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),vm=require('node:vm');
function fixture(response,ok=true){
 const source=ts.createSourceFile('pos.tsx',fs.readFileSync('src/components/pos-ticket-record.tsx','utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX),component=source.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name.text==='PosTicketRecord');
 const code=component.body.statements.filter(n=>ts.isFunctionDeclaration(n)&&n.name.text==='operate').map(n=>n.getText(source)).join('\n');
 const calls=[],context={ticket:{id:'original'},savedId:{current:'original'},draftRef:{current:null},operationRunning:{current:false},creating:{current:false},revision:{current:0},pendingAction:{current:null},persistence:{current:Promise.resolve()},operationKeys:{current:new Map()},deferredEdits:{current:[]},document:{activeElement:null},crypto:{randomUUID:()=> 'key'},employeeFetch:async()=>({ok,status:ok?200:409,json:async()=>response}),setError:v=>calls.push(['error',v]),setNearbyWarning:v=>calls.push(['warning',v]),setConfirmWarning:v=>calls.push(['confirmed',v]),setTicket:fn=>{context.ticket=fn(context.ticket);calls.push(['ticket',context.ticket])},setBookingWarning:()=>{},setReplayRevision:()=>{},requestAnimationFrame:f=>f(),adoptTicket:id=>{context.savedId.current=id;calls.push(['adopt',id])},load:async id=>calls.push(['load',id]),loadCheckout:async()=>{},onSaved:id=>calls.push(['save',id]),window:{dispatchEvent:e=>calls.push(['event',e.detail])},CustomEvent:class{constructor(name,value){this.detail=value.detail}}};
 vm.createContext(context);vm.runInContext(ts.transpileModule(code,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText,context);return{context,calls};
}
test('successful Rebook announces the new record without adopting it or reloading original editor',async()=>{const f=fixture({ticket:{id:'future'}});await f.context.operate('REBOOK',{scheduledStart:'future'});assert.equal(f.context.savedId.current,'original');assert.equal(f.calls.some(c=>['adopt','load','save'].includes(c[0])),false);assert.equal(f.calls.find(c=>c[0]==='event')[1].ticketId,'future')});
test('nearby conflict shows only confirmation and does not become an error',async()=>{const f=fixture({requiresConfirmation:true,error:'Nearby'},false);assert.equal(await f.context.operate('REBOOK',{}),null);assert.ok(f.calls.some(c=>c[0]==='warning'&&c[1]));assert.deepEqual(f.calls.filter(c=>c[0]==='error'),[['error','']]);assert.equal(f.context.operationRunning.current,false)});
test('hard rebook errors remain visible',async()=>{const f=fixture({error:'Outside operating hours'},false);await f.context.operate('REBOOK',{});assert.ok(f.calls.some(c=>c[0]==='error'&&c[1]==='Outside operating hours'));assert.equal(f.calls.some(c=>c[0]==='warning'),false)});

test('check-in updates the POS header before slow detail reads finish',async()=>{const f=fixture({ticket:{id:'original',status:'CHECKED_IN',checkedInAt:'2030-01-01T15:00:00Z',arrivalPriority:4}});let finish;f.context.load=()=>new Promise(r=>finish=r);const pending=f.context.operate('STATUS',{status:'CHECKED_IN'});await new Promise(r=>setImmediate(r));assert.equal(f.context.ticket.status,'CHECKED_IN');assert.equal(f.context.ticket.arrivalPriority,4);assert.equal(f.context.ticket.checkedInAt,'2030-01-01T15:00:00Z');finish();await pending});

test('Rebook follows a refreshed visit time until staff choose a date for that ticket',()=>{
 const src=fs.readFileSync('src/components/pos-ticket-record.tsx','utf8');
 const expression=src.match(/const rebookStart=([^;]+);/)[1];
 const read=(scheduledStart,rebookChoice=null)=>vm.runInNewContext(expression,{ticketId:'a',ticket:{scheduledStart},rebookChoice,timezone:'UTC',wallTime:d=>d.toISOString()});
 const first='2026-12-09T19:00:00.000Z',move='2026-12-09T21:10:00.000Z';
 assert.equal(read(first),first);
 assert.equal(read(move),move);
 assert.equal(read(move,{id:'a',value:'2026-12-16T15:10'}),'2026-12-16T15:10');
 assert.equal(read(move,{id:'a',value:''}),'');
 assert.equal(read(move,{id:'b',value:first}),move);
});

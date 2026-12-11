require('./load-ts.cjs');
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');

test('staff can type directly and copy all six fields from a past groom in one click',async()=>{
 const previous={classification:'FFT',body:'#5 Body',tbf:'Round',ears:'Short',tail:'Leave long',specialNotes:'Keep lashes'};
 const today={...previous,classification:'GR',body:'#7 Body'};
 const pet={id:'fluffy',name:'Fluffy'};
 const records=[{id:'current',appointmentAt:'2025-02-01',ticketId:'booking',petId:pet.id,instructions:today,revision:0},
  {id:'later',appointmentAt:'2025-03-01',ticketId:'later',petId:pet.id,instructions:today,revision:0},
  {id:'past',appointmentAt:'2024-12-31',ticketId:'older',orderNumber:1096,petId:pet.id,instructions:previous,revision:2,lockedAt:'2025-01-01'}];
 const state=[],effects=[],writes=[];let cursor=0;
 const react={useState(initial){const i=cursor++;if(!(i in state))state[i]=initial;
  return [state[i],value=>{state[i]=typeof value==='function'?value(state[i]):value}]},
  useRef(initial){const i=cursor++;return state[i]??={current:initial}},
  useEffect(fn,deps){const i=cursor++;if(!state[i]||deps.some((d,j)=>d!==state[i][j]))effects.push(fn);state[i]=deps}};
 let businessSettings={};
 const employeeFetch=async(url,options)=>{
  if(url==='/api/workflow-settings')return Response.json({businessSettings});
  if(url.includes('kind=grooming-picks'))return Response.json({rows:require('../src/lib/grooming-picks.ts').factoryGroomingPicks});
  if(!options)return Response.json({pets:[pet],records,customer:{},defaults:{fluffy:previous}});
  writes.push(JSON.parse(options.body));return Response.json({record:{revision:writes.length}});
 };
 const deps={'../lib/grooming-visit-label':require('../src/lib/grooming-visit-label.ts'),'../lib/family-pet-order':require('../src/lib/family-pet-order.ts'),'../lib/grooming-note-defaults':require('../src/lib/grooming-note-defaults.ts'),'./family-pet-color':{PetTint:()=>null},'react':react,'react/jsx-runtime':require('react/jsx-runtime'),'./help-popup':{HelpPopup:()=>null},
  '../lib/employee-fetch':{employeeFetch},'../lib/human-communication':{helpfulError:String},
  '../lib/grooming-notes-rules':require('../src/lib/grooming-notes-rules.ts')};
 const api={},code=ts.transpileModule(fs.readFileSync('src/components/grooming-notes.tsx','utf8'),
  {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 const events=new EventTarget();
 new Function('require','exports','window',code)(key=>deps[key],api,events);
 let props={customerId:'owner',ticketId:'booking'};
 function render(){cursor=0;const tree=api.GroomingNotes(props);effects.splice(0).forEach(fn=>fn());return tree}
 function nodes(tree){if(!tree?.props)return [];return [tree,...[tree.props.children].flat(Infinity).flatMap(nodes)]}
 const settle=()=>new Promise(resolve=>setImmediate(resolve));
 render();await settle();
 let elements=nodes(render());
 assert.ok(elements.some(n=>n.type==='button'&&JSON.stringify(n.props.children).includes('Ticket #1096')));
 assert.ok(elements.some(n=>n.props.label==="Important Customer's Notes"&&n.props.hideLabel));
 assert.ok(!elements.some(n=>n.props.label==='Fluffy'));
 assert.equal(elements.filter(n=>n.type==='textarea').length,0);
 elements.find(n=>n.props.children==='View / Edit').props.onClick(); elements=nodes(render());
 assert.equal(elements.filter(n=>n.type==='select').length,5);
 assert.equal(elements.filter(n=>n.type==='textarea').length,5);
 elements.find(n=>n.props['aria-label']==='Body quick picks').props.onChange({target:{value:'factory-body-0'}});await settle();
 assert.equal(writes.shift().instructions.body,'#1GC Body');
 elements=nodes(render());
 elements.find(n=>n.type==='textarea'&&n.props.value==='#1GC Body').props.onChange({target:{value:'Hand scissor'}});
 nodes(render()).find(n=>n.type==='textarea'&&n.props.value==='Hand scissor').props.onBlur();await settle();
 assert.equal(writes[0].instructions.body,'Hand scissor');
 const copy=nodes(render()).find(n=>n.props.title?.includes('current appointment'));assert.ok(!copy.props.disabled);copy.props.onClick();await settle();
 businessSettings={showPetPermanentNotes:true,showCustomerPermanentNotes:false};
 events.dispatchEvent(new Event('groompro:appearance-changed'));await settle();
 const updated=nodes(render());assert.ok(updated.some(n=>n.props.label==='Fluffy'));assert.ok(!updated.some(n=>n.props.label==="Important Customer's Notes"&&n.props.hideLabel));
 assert.equal(writes.length,2);assert.equal(writes[1].id,'current');assert.equal(writes[1].sourceId,'past');
 assert.deepEqual(writes[1].instructions,previous);
 businessSettings.multipleGroomingPicks=true;events.dispatchEvent(new Event('groompro:appearance-changed'));await settle();
 nodes(render()).find(n=>n.props['aria-label']==='Body quick picks').props.onChange({target:{value:'factory-body-0'}});await settle();
 assert.equal(writes.at(-1).instructions.body,'#5 Body\n#1GC Body');
 assert.equal(writes.at(-1).instructions.ears,previous.ears);
 assert.ok(nodes(render()).some(n=>n.type==='textarea'&&n.props.value==='#5 Body\n#1GC Body'));
 // A new sale starts with no package lines. Notes should already show the dog's booking default.
 records.push({id:'future',ticketId:'future',appointmentAt:'2099-01-01',petId:'fluffy',instructions:today});
 const drafts=[];
 props={customerId:'owner',ticketId:'',petIds:[],onDraftChange:v=>drafts.push(v)};
 state.length=0;render();await settle();
 const fresh=nodes(render());
 const copyButtons=fresh.filter(n=>n.props.title?.includes('current appointment'));
 assert.ok(copyButtons.length>0);
 assert.ok(!copyButtons.some(n=>JSON.stringify(n.props.children).includes('2099')));
 assert.ok(copyButtons.every(n=>!n.props.disabled));
 fresh.find(n=>n.props.children==='View / Edit').props.onClick();
 assert.ok(nodes(render()).some(n=>n.type==='textarea'&&n.props.value===previous.body));
 copyButtons.at(-1).props.onClick();
 assert.equal(drafts.at(-1).fluffy.sourceId,'past');
});

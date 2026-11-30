require('./load-ts.cjs');
const fs=require('node:fs'),ts=require('typescript'),test=require('node:test'),assert=require('node:assert/strict'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
require.extensions['.tsx']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,f);
const {PosPetStrip}=require('../src/components/pos-pet-strip.tsx');const {PromotingServices}=require('../src/components/promoting-services.tsx');
test('eight dogs render in one pet strip without checkbox controls or repeated grooming blocks',()=>{const pets=Array.from({length:8},(_,i)=>({id:'p'+i,name:'Dog'+i,weightLbs:10,breed:'Yorkie'}));const html=renderToStaticMarkup(React.createElement(PosPetStrip,{pets,includedIds:pets.map(p=>p.id),packageIds:['p0'],summaries:{p0:'#5 Body'},disabled:false,warnVet:false,onInclude:()=>{},onPackage:()=>{},onNotes:()=>{}}));assert.equal((html.match(/class="gp-pos-pet-chip"/g)||[]).length,8);assert.doesNotMatch(html,/type="checkbox"/);assert.equal((html.match(/Selected pet grooming instructions/g)||[]).length,1);assert.match(html,/#5 Body/);assert.match(html,/Add or remove this dog/);});
test('Offer Today stays available when there are no promoted services',()=>{const html=renderToStaticMarkup(React.createElement(PromotingServices,{services:[],pets:[],petId:'',lines:[],pending:[],disabled:false,onPetChange:()=>{},onToggle:()=>{}}));assert.match(html,/Offer Today<\/button>/);assert.doesNotMatch(html,/Dog for added item/);});

test('rendered service table places loose services and offers beneath the correct dog package',()=>{const {PosItems}=require('../src/components/pos-items.tsx');const base={lineType:'SERVICE',quantity:1,unitPriceCents:1000,totalCents:1000,role:'ADD_ON'};const lines=[{...base,id:'f-extra',petId:'fluffy',description:'Fluffy massage'},{...base,id:'c-extra',petId:'coco',description:'Coco massage'},{...base,id:'f-pkg',petId:'fluffy',packageId:'f',packageName:'Fluffy package',description:'Fluffy package · Bath'},{...base,id:'c-offer',petId:'coco',description:'Coco brushing',sourceKey:'offer-today:brush'},{...base,id:'c-pkg',petId:'coco',packageId:'c',packageName:'Coco package',description:'Coco package · Groom'}];const html=renderToStaticMarkup(React.createElement(PosItems,{lines,pets:[{id:'coco',name:'Coco'},{id:'fluffy',name:'Fluffy'}],employees:[],catalog:{services:[]},disabled:true,selectedPet:'coco',onAdd:()=>{},onEdit:()=>{},onRemove:()=>{},onPet:()=>{}}));const table=html.slice(html.indexOf('<tbody'));assert.ok(table.indexOf('Coco package')<table.indexOf('Coco massage'));assert.ok(table.indexOf('Coco massage')<table.indexOf('Coco brushing'));assert.ok(table.indexOf('Coco brushing')<table.indexOf('Fluffy package'));assert.ok(table.indexOf('Fluffy package')<table.indexOf('Fluffy massage'));});

test('the workbar shows active offers and their prices next to the searchable picker',()=>{
 const offer={id:'brush',name:'Extra Brushing',priceCents:650,active:true,customFields:{promotingServices:true}};
 const html=renderToStaticMarkup(React.createElement(PromotingServices,{services:[offer,{...offer,id:'old',name:'Retired offer',active:false}],pets:[{id:'astro',name:'Astro'}],petId:'astro',lines:[{petId:'astro',lineType:'SERVICE'}],pending:[],disabled:false,onPetChange:()=>{},onToggle:()=>{}}));
 assert.match(html,/Offer Today<\/button>.*Extra Brushing.*\$6\.50/);assert.doesNotMatch(html,/Retired offer/);
});

test('Gizmo’s activation fee appears once in his section of a multi-dog ticket',()=>{
 const {PosItems}=require('../src/components/pos-items.tsx');
 const base={lineType:'SERVICE',quantity:1,unitPriceCents:8000,totalCents:8000,description:'Small Groom'};
 const lines=[{...base,id:'harley-service',petId:'harley'},{...base,id:'gizmo-service',petId:'gizmo'},
  {...base,id:'fee',petId:'gizmo',description:'VIP activation',sourceKey:'MEMBERSHIP_START:membership',unitPriceCents:100,totalCents:100}];
 const html=renderToStaticMarkup(React.createElement(PosItems,{showFinder:false,lines,pets:[{id:'harley',name:'Harley'},{id:'gizmo',name:'Gizmo'}],employees:[],catalog:{services:[]},disabled:true,selectedPet:'harley'}));
 const sections=html.match(/<tbody[^>]*>[\s\S]*?<\/tbody>/g);
 assert.equal(sections.length,2);assert.doesNotMatch(sections[0],/VIP activation/);
 assert.match(sections[1],/Gizmo/);assert.match(sections[1],/\$81\.00/);
 assert.equal(sections[1].split('<tr ').filter(row=>row.includes('VIP activation')).length,1);
 assert.match(sections[1],/data-field="total">\$1\.00/);
});

const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'gp-board-'));
async function testBoard(){
 const js=await require('esbuild').build({bundle:true,write:false,jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'},
 plugins:[{name:'fixture',setup(build){
  build.onResolve({filter:/\/(employee-fetch|module-view|visible-sync|board-quote|customer-profile)$/},a=>({path:a.path,namespace:'mock'}));
  build.onLoad({filter:/.*/,namespace:'mock'},()=>({contents:`
   export const watchVisibleView=()=>()=>{},BoardQuote=()=>null,CustomerProfile=()=>null,useModuleRefresh=()=>({visible:true,revision:1});
   export async function employeeFetch(url,opts){
    if(opts)throw Error('unexpected write');
    const ticket=(id,hour,pets)=>({id,orderNumber:id,scheduledStart:'2026-12-09T'+hour+':00:00',status:'CHECKED_IN',checkedInAt:'2026-12-09T12:41:00',arrivalPriority:id==='1099'?7:1,lines:[],pets:pets.map(name=>({petId:name,pet:{id:name,name},serviceType:'FW'}))});
    return {ok:true,json:async()=>({tickets:[ticket('1',11,['First']),ticket('1099',13,['Bella','Gizmo']),ticket('2',15,['Last']),ticket('3',16,['Hidden'])],layout:{version:1,slots:['1:First','2:Last',...Array(44).fill(null)],hidden:['3:Hidden']}})};
   }`}));
 }}],stdin:{resolveDir:process.cwd(),contents:`
 import React from 'react';
 import {createRoot} from 'react-dom/client';
 import {Whiteboard} from './src/components/whiteboard';
 createRoot(document.getElementById('root')).render(React.createElement(Whiteboard,{date:new Date(2026,11,9)}));
 setTimeout(()=>{
  const waiting=document.querySelector('.gp-wb-waiting');
  const orders=[...document.querySelectorAll('.gp-wb-waiting select[aria-label="Arrival priority for order 1099"]')];
  const rows=[...document.querySelectorAll('.gp-wb-body .gp-wb-slot')];
  const names=waiting?.innerText||'';
  if(waiting?.open && orders.length===2 && orders.every(e=>e.value==='7'&&e.getBoundingClientRect().height>0)
   &&names.includes('Bella')&&names.includes('Gizmo')&&!document.body.innerText.includes('Hidden')
   &&rows.length===46&&rows[0].innerText.includes('First')&&rows[1].innerText.includes('Last'))document.title='board-passed';
 },500);`}});
 fs.writeFileSync(path.join(dir,'main.js'),js.outputFiles[0].text);
 const html=path.join(dir,'index.html');
 fs.writeFileSync(html,'<!doctype html><style>'+fs.readFileSync('app/globals.css','utf8')+'</style><div id="root" style="height:95vh"></div><script src="main.js"></script>');
 const out=execFileSync(process.env.GROOMPRO_TEST_CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless','--disable-gpu','--no-first-run','--disable-background-networking','--user-data-dir='+path.join(dir,'profile'),'--window-size=1440,900','--virtual-time-budget=2000','--dump-dom',require('node:url').pathToFileURL(html).href],{windowsHide:true,encoding:'utf8',timeout:30000,maxBuffer:5000000});
 assert.ok(out.includes('<title>board-passed</title>'),out.split('<body>')[1]?.slice(0,350));
 console.log('Whiteboard shows both waiting dogs with arrival 7, preserves prepared positions and excludes hidden dogs.');
}
testBoard().finally(()=>fs.rmSync(dir,{recursive:true,force:true,maxRetries:4}));

const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const worker=fs.readFileSync('public/groompro-offline-worker.js','utf8');
function device(){
 const routes={},rows=new Map();
 const cache={match:async key=>rows.get(key.url||key)?.clone(),put:async(key,r)=>rows.set(key.url||key,r.clone())};
 let next;
 vm.runInNewContext(worker,{URL,Response,self:{location:{origin:'https://shop.test'},addEventListener:(event,fn)=>routes[event]=fn},caches:{open:async()=>cache},fetch:async()=>{if(next instanceof Error)throw next;return next.clone()}});
 return async (response,path='/',mode='navigate')=>{
  next=response;let result;routes.fetch({request:{method:'GET',url:'https://shop.test'+path,mode},respondWith:value=>result=value});return result;
 };
}
const html=(body,status=200)=>new Response(body,{status,headers:{'Content-Type':'text/html'}});
test('closed prepared app reopens on gateway failure; errors never replace the saved app or chunks',async()=>{
 const visit=device(),shell='<script id="groompro-install-capture"></script>';
 await visit(html(shell));await visit(new Response('app code'),'/_next/static/chunk.js','cors');
 for(const failure of [html('down',503),html('<title>502 Bad Gateway</title>'),new Error('offline')])assert.equal(await (await visit(failure)).text(),shell);
 assert.equal(await (await visit(html('down',502),'/_next/static/chunk.js','cors')).text(),'app code');
 const routingError=Response.json({code:"BUSINESS_HOST_ROUTING"},{status:503});
 assert.equal((await visit(routingError)).status,503);
 for(const status of [401,403,404])assert.equal((await visit(html('Access denied',status))).status,status);
 assert.equal((await device()(html('down',503))).status,503);
});

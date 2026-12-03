const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
const {randomUUID,createHmac}=require('node:crypto'),{AsyncLocalStorage}=require('node:async_hooks');
const {NextRequest,NextResponse}=require('next/server');
require('./load-ts.cjs');
const actions=require('../src/lib/offline-actions.ts'),{shiftMaterial}=require('../src/lib/offline-pin-proof.ts');
function load(name,deps){
 const exports={};
 new Function('require','exports',ts.transpileModule(fs.readFileSync('src/lib/'+name+'.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(key=>key in deps?deps[key]:require(key),exports);
 return exports;
}
test('offline author goes through normal request permissions and the handler sees the original employee even with someone else signed in',async()=>{
 const user={id:'abby',tenantId:'shop',role:'MANAGER',pinHash:'fixture-pin-verifier',locationId:'front',active:true};
 let denied=false,approved=true,suspended=false,securityMode='SESSION';
 const db={user:{findFirst:async ({where})=>user.active&&where.tenantId===user.tenantId&&where.id===user.id?user:null},rolePermission:{findUnique:async()=>({enabled:!denied})}};
 const requestLocation=async r=>r.nextUrl.searchParams.get('locationId');
 const verifier=load('offline-pin-server',{'./db':{db},'./request-location':{requestLocation},'./device-authorization':{deviceApprovalCookie:'approval',deviceApproved:async()=>approved},'./roles':{isPlatformRole:()=>false},'./workflow-settings':{workflowSettings:async()=>({securityMode})},'./platform-restrictions':{platformRestriction:async()=>suspended},'./offline-actions':actions,'./offline-pin-proof':{shiftMaterial}});
 const pathname='/api/customers?locationId=front',url='https://shop.test'+pathname;
 const cred=await verifier.issueShiftGrant(new NextRequest(url),'shop','device-a',user);
 const id=randomUUID(),time=Date.now(),body=JSON.stringify({firstName:'Customer',lastName:'Test',phone:'5555550100'});
 const {grant,key}=cred;
 const meta={tenantId:'shop',locationId:'front',employeeId:'abby',id,version:null,createdAt:time,live:false};
 const signature=createHmac('sha256',Buffer.from(key,'hex')).update(shiftMaterial(grant,id,'POST',pathname,body,time,null)).digest('hex');
 function request(options={}){
   const headers={'x-tenant-id':'shop','cookie':'groompro_device='+ (options.device||'device-a')+'; groompro_session=anton-session',
     'x-groompro-offline':encodeURIComponent(JSON.stringify({...meta,...options.metadata})), 'x-pmi-shift':JSON.stringify({grant,base:null,signature}),...options.headers};
   return new NextRequest(url,{method:'POST',headers,body:options.body||body});
 }
 const ctx=new AsyncLocalStorage();
 const policy=load('request-policy',{'./offline-pin-server':verifier,'./action-context':{actionContext:ctx},'next/server':{NextRequest,NextResponse},'./db':{db},
 './request-authorization':{requestAuthorization:new AsyncLocalStorage()},'./employee-session':{getActiveEmployeeSession:async(t,id)=>ctx.getStore()?.session?.id===id?ctx.getStore().session:null},
 './module-entitlement':{moduleDenial:async()=>null},'./offline-replay':{replayOffline:(r,t,actor,run)=>{assert.equal(actor,'abby');return run()}},
 './customer-sharing-request':{withCustomerSharing:(r,s,run)=>run(r)},'./business-context':{},'./platform-restrictions':{platformRestriction:async()=>null},'@/src/lib/roles':{isPlatformRole:()=>false}});
 let writes=0;
 const save=policy.withRequestPolicy(async r=>{writes++;assert.equal(await r.text(),body);assert.equal(ctx.getStore().session.user.id,'abby');assert.equal(r.cookies.get('groompro_session').value,'offline:'+id);return NextResponse.json({ok:true})});
 assert.equal((await save(request())).status,200);
 for(const modified of [{device:'another-device'},{metadata:{employeeId:'anton'}},{metadata:{tenantId:'another-shop'}},{metadata:{version:'changed'}},{body:'{}'},{headers:{'x-groompro-scheduling-overrides':'[]'}}])assert.equal((await save(request(modified))).status,403);
 denied=true;assert.equal((await save(request())).status,403);denied=false;
 approved=false;assert.equal((await save(request())).status,403);approved=true;
 securityMode='PER_ACTION';assert.equal((await save(request())).status,403);securityMode='SESSION';
 suspended=true;assert.equal((await save(request())).status,403);suspended=false;
 user.active=false;assert.equal((await save(request())).status,403);user.active=true;
 user.pinHash='changed';assert.equal((await save(request())).status,403);
 assert.equal(writes,1);
});

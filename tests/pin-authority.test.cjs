const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm'),ts=require('typescript');
function load(file,deps={},env={}){const exports={};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports,require:n=>n in deps?deps[n]:['@/src/lib/roles','@/src/lib/business-context'].includes(n)?load(n.replace('@/','')+'.ts'):n==='@/src/lib/platform-business'?{}:require(n),Buffer,process:{env},Date,Set});return exports}
const pin=load('src/lib/pin.ts');
test('imported employees without sign-in PINs do not block new PIN assignment',async()=>{assert.equal(await pin.pinAssignmentError('945123',[{pinHash:'IMPORT_DISABLED',pinPrefixHashes:null},{pinHash:'PIN_REMOVED',pinPrefixHashes:null}]),null);assert.equal(await pin.verifyPin('9451','IMPORT_DISABLED'),false)});
test('valid unambiguous PIN signs in automatically despite imported records without PINs',async()=>{
 const user={id:'worker',role:'ADMIN',pinHash:await pin.hashPin('9451'),pinPrefixHashes:await pin.hashPinPrefixes('9451')};let starts=0;
 const api=load('app/api/employee/session/route.ts',{'@/src/lib/device-authorization':{deviceApprovalCookie:'groompro_device_approval',deviceApproved:async()=>true},'@/src/lib/roles':{isPlatformRole:()=>false},'@/src/lib/pin-vault':{pinVaultConfigured:()=>false},'@/src/lib/business-context':{},'@/src/lib/platform-business':{},'@/src/lib/platform-restrictions':{platformRestriction:async()=>null,isDeveloperId:()=>false},'@/src/lib/audit':{writeAudit:async()=>{}},'next/server':{NextResponse:{json:(body,options)=>({body,status:options?.status||200,cookies:{set(){}}})}},'@/src/lib/db':{db:{user:{findMany:async()=>[user,{id:'history',pinHash:'IMPORT_DISABLED',pinPrefixHashes:null}]}}},'@/src/lib/pin':pin,'@/src/lib/pin-attempts':{allowPinAttempt:async()=>true},'@/src/lib/employee-session':{createDeviceId:()=> 'device',startEmployeeSession:async()=>{starts++;return{id:'s',user:{id:user.id,role:user.role}}}}});
 const r=await api.POST({headers:{get:()=> 'tenant'},cookies:{get:()=>undefined},json:async()=>({pin:'9451',automatic:true})});assert.equal(r.status,200);assert.equal(r.body.employee.id,'worker');assert.equal(starts,1);assert.equal(r.body.pending,undefined);
});
test('PIN vault is encrypted, authenticated and bound to business and employee',()=>{const vault=load('src/lib/pin-vault.ts',{}, {GROOMPRO_PIN_VAULT_KEY:'ab'.repeat(32)});const value=vault.sealPin('9451','tenant','worker');assert.equal(vault.openPin(value,'tenant','worker'),'9451');// Random hex can contain any four digits. Check the actual envelope and ciphertext.
 assert.deepEqual(Object.keys(value).sort(),['data','iv','tag','version']);
 assert.match(value.iv,/^[0-9a-f]{24}$/);
 assert.match(value.tag,/^[0-9a-f]{32}$/);
 assert.match(value.data,/^[0-9a-f]{8}$/);
 assert.notEqual(value.data,Buffer.from('9451').toString('hex'));
 const again=vault.sealPin('9451','tenant','worker');
 assert.notEqual(again.iv,value.iv);
 assert.notEqual(again.data,value.data);
 assert.throws(()=>vault.openPin(value,'other','worker'));assert.throws(()=>vault.openPin(value,'tenant','other'));assert.throws(()=>vault.openPin({...value,tag:'00'.repeat(16)},'tenant','worker'));assert.throws(()=>vault.openPin(null,'tenant','worker'),/Enter a new PIN/)});
test('PIN reveal diagnoses a missing hosting secret before checking saved PIN data',()=>{const vault=load('src/lib/pin-vault.ts');assert.equal(vault.pinVaultConfigured(),false);assert.throws(()=>vault.openPin(null,'tenant','worker'),/GROOMPRO_PIN_VAULT_KEY/)});
test('platform restrictions are tenant scoped',async()=>{let query;const p=load('src/lib/platform-restrictions.ts',{'./db':{db:{tenantSetting:{findUnique:async q=>{query=q;return{value:{suspended:false,blockedUserIds:['blocked']}}}}}}});assert.equal(await p.platformRestriction('tenant','worker'),null);assert.match(await p.platformRestriction('tenant','blocked'),/employee/);assert.equal(query.where.tenantId_settingKey.tenantId,'tenant')});

test('only explicit Developer role grants cross-business authority, even with an old Admin allowlist',()=>{const p=load('src/lib/platform-access.ts',{'next/server':{},'./employee-session':{},'./db':{}},{GROOMPRO_PLATFORM_ADMIN_IDS:'owner'});assert.equal(p.isPlatformAdmin({user:{id:'owner',role:'ADMIN'}}),false);assert.equal(p.isPlatformAdmin({user:{id:'dev',role:'DEVELOPER'}}),true);assert.equal(p.isPlatformAdmin(null),false)});

test('owner PIN reveal is audited; managers and foreign employees are denied',async()=>{
 let role='ADMIN',audits=0,lookup;const api=load('app/api/employees/pin/route.ts',{'@/src/lib/request-policy':{withRequestPolicy:f=>f},'@/src/lib/employee-session':{getActiveEmployeeSession:async()=>({user:{id:'owner',role}})},'@/src/lib/db':{db:{user:{findFirst:async q=>{lookup=q;return q.where.id==='worker'?{id:'worker',tenantId:'tenant',role:'GROOMER',pinHash:'a'.repeat(32)+':'+ 'b'.repeat(128)}:null}},tenantSetting:{findUnique:async()=>({value:{}})}}},'@/src/lib/pin-vault':{pinVaultKey:id=>'vault:'+id,openPin:()=> '9451',requirePinVault(){}},'@/src/lib/roles':{isPlatformRole:()=>false,canManageRole:()=>true},'@/src/lib/platform-business':{},'@/src/lib/pin':pin,'@/src/lib/platform-restrictions':{isDeveloperId:()=>false,platformRestriction:async()=>null},'@/src/lib/audit':{writeAudit:async e=>{assert.equal(JSON.stringify(e).includes('9451'),false);audits++}},'next/server':{NextResponse:{json:(body,options)=>({body,status:options?.status||200})}}});
 const req=userId=>({headers:{get:()=> 'tenant'},cookies:{get:()=>({value:'s'})},json:async()=>({userId,action:'REVEAL'})});
 assert.equal((await api.POST(req('worker'))).body.pin,'9451');assert.equal(audits,1);assert.equal(lookup.where.tenantId,'tenant');role='MANAGER';assert.equal((await api.POST(req('worker'))).status,403);role='ADMIN';assert.equal((await api.POST(req('foreign'))).status,400);assert.equal(audits,1);
});
test('platform route rejects tenant owners before reading another business',async()=>{let accessed=false;const api=load('app/api/platform-access/route.ts',{'@/src/lib/request-authorization':{requestAuthorization:{run:(_,fn)=>fn()}},'@/src/lib/platform-access':{platformSession:async()=>({user:{id:'owner',role:'ADMIN'}}),isPlatformAdmin:load('src/lib/platform-access.ts',{'./employee-session':{},'./db':{}}).isPlatformAdmin},'@/src/lib/sample-business-copy':{},'@/src/lib/platform-restrictions':{},'@/src/lib/db':{db:{tenant:{findMany:async()=>{accessed=true}}}},'@/src/lib/employee-pin-assignment':{},'@/src/lib/roles':{},'@/src/lib/groomer-assignment':{},'next/server':{NextResponse:{json:(body,options)=>({body,status:options?.status||200})}}});assert.equal((await api.GET({method:'GET',nextUrl:new URL('https://shop.test/api/platform-access?tenantId=other-shop')})).status,403);assert.equal(accessed,false)});

test('owner removes only sign-in credentials and revokes sessions without deleting employee history',async()=>{
 const changes=[];const tx={user:{update:async q=>changes.push(q)},tenantSetting:{deleteMany:async q=>changes.push(q)},employeeSession:{updateMany:async q=>changes.push(q)},$queryRaw:async()=>[]};
 const api=load('app/api/employees/pin/route.ts',{'@/src/lib/request-policy':{withRequestPolicy:f=>f},'@/src/lib/employee-session':{getActiveEmployeeSession:async()=>({user:{id:'owner',role:'ADMIN'}})},'@/src/lib/db':{db:{user:{findFirst:async()=>({id:'worker'})},$transaction:async fn=>fn(tx)}},'@/src/lib/pin':pin,'@/src/lib/pin-vault':{pinVaultKey:id=>'vault:'+id},'@/src/lib/platform-restrictions':{isDeveloperId:()=>false,platformRestriction:async()=>null},'@/src/lib/audit':{writeAudit:async()=>{}},'next/server':{NextResponse:{json:(body,options)=>({body,status:options?.status||200})}}});
 const r=await api.POST({headers:{get:()=> 'tenant'},cookies:{get:()=>({value:'s'})},json:async()=>({userId:'worker',action:'REMOVE'})});assert.equal(r.status,200);assert.equal(changes[0].data.pinHash,'PIN_REMOVED');assert.equal(changes[0].data.active,undefined);assert.equal(changes[2].where.userId,'worker');assert.equal(changes[2].where.tenantId,'tenant');assert.ok(changes[2].data.endedAt);
});

test('tenant staff cannot see Platform Owners but platform staff retain access',async()=>{
 const roles=load('src/lib/roles.ts'),context=load('src/lib/business-context.ts');
 let role='ADMIN';
 const policy=load('src/lib/request-policy.ts',{
  '@/src/lib/roles':roles,'./business-context':context,'./platform-restrictions':{},
  './customer-sharing-request':{withCustomerSharing:(_r,_s,fn)=>fn(_r)},'./request-authorization':{},'next/server':{},'./db':{},'./module-entitlement':{},'./offline-replay':{},
  './employee-session':{getActiveEmployeeSession:async()=>({user:{role}})},
 });
 const signedIn={cookies:{get:()=>({value:'session'})}},anonymous={cookies:{get:()=>undefined}};
 assert.equal(await policy.hidePlatformOwners(signedIn,'pilot_business'),true);
 assert.equal(await policy.hidePlatformOwners(anonymous,'pilot_business'),true);
 role='PLATFORM_OWNER';
 assert.equal(await policy.hidePlatformOwners(signedIn,'pilot_business'),false);
 role='DEVELOPER';
 assert.equal(await policy.hidePlatformOwners(signedIn,'pilot_business'),false);
 assert.equal(await policy.hidePlatformOwners(anonymous,'original_business'),false);
});

test('PIN vault accepts a passphrase and binds each encrypted PIN to its employee',()=>{
 const vault=load('src/lib/pin-vault.ts',{}, {GROOMPRO_PIN_VAULT_KEY:'unique vault test phrase'});
 const other=load('src/lib/pin-vault.ts',{}, {GROOMPRO_PIN_VAULT_KEY:'different vault test phrase'});
 const value=vault.sealPin('945123','tenant','worker');
 assert.equal(value.version,2);
 assert.equal(vault.openPin(value,'tenant','worker'),'945123');
 assert.notEqual(vault.sealPin('945123','tenant','worker').salt,value.salt);
 assert.throws(()=>vault.openPin(value,'other-tenant','worker'),/cannot unlock/);
 assert.throws(()=>other.openPin(value,'tenant','worker'),/cannot unlock/);
 const legacy=load('src/lib/pin-vault.ts',{}, {GROOMPRO_PIN_VAULT_KEY:'ab'.repeat(32)});
 const oldValue=legacy.sealPin('945123','tenant','worker');
 assert.equal(oldValue.version,1);
 assert.equal(legacy.openPin(oldValue,'tenant','worker'),'945123');
 assert.throws(()=>vault.openPin(oldValue,'tenant','worker'),/Restore the original secret/);
});

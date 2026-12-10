const {test}=require('node:test');
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
const {NextRequest}=require('next/server');
for(const picker of ['waitlist','prepaid-gift']){
 test(picker+' uses an accepted customer query and keeps tenant and search punctuation',async()=>{
  const source=fs.readFileSync('src/components/'+picker+'.tsx','utf8');
  const call=source.match(/(?:api|employeeFetch)\(('\/api\/customers\/search\?q='[^;]*?)\)(?:,d=await|;setCustomers)/);
  assert.ok(call);
  const term='Dev & QA+12';
  const url=new Function('query','return '+call[1])('  '+term+' ');
  const route=ts.transpileModule(fs.readFileSync('app/api/customers/search/route.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const mod={};
  new Function('exports','require',route)(mod,name=>{
   if(name.endsWith('/request-policy'))return {withRequestPolicy:f=>f};
   if(name.endsWith('/customer'))return {searchCustomers:async(tenant,q,limit,full)=>{
    assert.deepEqual([tenant,q,limit,full],['qa',term,25,false]);
    return [{id:'matched'}];
   }};
   return require(name);
  });
  const response=await mod.GET(new NextRequest('https://example.test'+url,{headers:{'x-tenant-id':'qa'}}));
  assert.equal(response.status,200);
  assert.deepEqual(await response.json(),{customers:[{id:'matched'}]});
 });
}

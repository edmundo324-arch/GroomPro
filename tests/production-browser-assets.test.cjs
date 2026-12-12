const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {browserAssets,built,snapshot}=require('../scripts/prepare-production.cjs');

test('startup rejects a damaged release and an already-open runtime retains its own chunks',t=>{
  const sandbox=fs.mkdtempSync(path.join(os.tmpdir(),'pmi-browser-assets-'));
  t.after(()=>fs.rmSync(sandbox,{recursive:true,force:true}));
  const build=path.join(sandbox,'build'), runtime=path.join(sandbox,'runtime');
  function write(file,value){
    const name=path.join(build,file);
    fs.mkdirSync(path.dirname(name),{recursive:true});
    fs.writeFileSync(name,typeof value==='string'?value:JSON.stringify(value));
  }
  const entry='static/chunks/page.js', lazy='static/chunks/lazy.js';
  write('BUILD_ID','test-release');
  for(const file of ['routes-manifest.json','required-server-files.json','server/pages-manifest.json'])write(file,{});
  write('app-build-manifest.json',{pages:{'/page':[entry]}});
  write('build-manifest.json',{rootMainFiles:[entry],pages:{},polyfillFiles:[],lowPriorityFiles:[]});
  write(entry,'initial code');write(lazy,'lazy code');
  write('groompro-browser-assets.json',browserAssets(build));
  assert.equal(built(build),true);
  snapshot(build,runtime);
  write(lazy,'truncated');
  assert.equal(built(build),false);
  fs.unlinkSync(path.join(build,entry));
  assert.equal(built(build),false);
  assert.equal(built(runtime),true);
  assert.equal(fs.readFileSync(path.join(runtime,entry),'utf8'),'initial code');
});

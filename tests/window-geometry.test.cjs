const assert=require('node:assert/strict');const test=require('node:test');const fs=require('node:fs');const ts=require('typescript');
const source=fs.readFileSync('src/lib/window-geometry.ts','utf8');const out=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;const loaded={exports:{}};new Function('exports','module',out)(loaded.exports,loaded);const {fitWindow}=loaded.exports;
test('restored windows stay fully reachable after moving to a smaller display',()=>{for(const [w,h] of [[390,844],[844,390],[768,1024],[1440,900]]){const r=fitWindow({left:1700,top:900,width:1200,height:800},w,h);assert.ok(r.left>=8&&r.top>=8);assert.ok(r.left+r.width<=w-8);assert.ok(r.top+r.height<=h-8)}});
test('desktop window geometry remains unchanged when it fits',()=>{const g={left:40,top:50,width:900,height:650};assert.deepEqual(fitWindow(g,1440,900),g)});

test('new POS default uses about one third of a large screen and stays practical on smaller screens',()=>{const {defaultPosGeometry}=loaded.exports;const g=defaultPosGeometry(1920,1080);assert.ok(g.width*g.height/(1920*1080)>.30&&g.width*g.height/(1920*1080)<.37);for(const [w,h] of [[390,844],[844,390],[768,1024]]){const r=defaultPosGeometry(w,h);assert.ok(r.left>=8&&r.top>=8&&r.left+r.width<=w-8&&r.top+r.height<=h-8);assert.ok(r.width>=Math.min(720,w-16));}});
test('editor edge and corner resizing keeps every window reachable',()=>{const {resizeEditorWindow,validWindowGeometry}=loaded.exports;for(const edge of ['n','s','e','w','se'])for(const delta of [-2000,2000]){const r=resizeEditorWindow({left:100,top:100,width:600,height:500},edge,delta,delta,1280,900);assert.ok(validWindowGeometry(r));assert.ok(r.left>=8&&r.top>=8&&r.left+r.width<=1272&&r.top+r.height<=892);assert.ok(r.width>=360&&r.height>=280)}assert.equal(validWindowGeometry({left:NaN,top:0,width:600,height:500}),false);assert.equal(validWindowGeometry({left:0,top:0,width:-1,height:500}),false);});

test('desktop laptop defaults also start at one third without changing restored geometry',()=>{for(const [w,h] of [[1280,720],[1366,768],[1920,1080]]){const g=loaded.exports.defaultPosGeometry(w,h);assert.ok(g.width*g.height/(w*h)>.32&&g.width*g.height/(w*h)<.34)}});

test('intentional dragging permits 80 percent off screen and recovery fits the viewport',()=>{const {dragWindow}=loaded.exports;for(const [w,h] of [[390,844],[844,390],[1440,900]]){for(const [left,top] of [[-9999,-9999],[9999,9999]]){const g=dragWindow({left,top,width:300,height:300},w,h);assert.ok(g.left>=-240&&g.top>=-240);assert.ok(g.left<=w-60&&g.top<=h-60);const r=fitWindow(g,w,h);assert.ok(r.left>=8&&r.top>=8&&r.left+r.width<=w-8&&r.top+r.height<=h-8)}}});
test('dragging does not shrink full-size popup content even when taller than the screen',()=>{const g=loaded.exports.dragWindow({left:-2000,top:-2000,width:320,height:2000},390,844);assert.equal(g.height,2000);assert.equal(g.top,-1600);assert.equal(g.left,-256)});

test('POS window preferences have independent portrait and landscape keys per user',()=>{
 const {posWindowOrientation,posWindowPreferenceKey}=loaded.exports;
 assert.equal(posWindowOrientation(768,1024),'portrait');
 assert.equal(posWindowOrientation(1024,768),'landscape');
 assert.equal(posWindowOrientation(768,768),'portrait');
 const scope='tenant:location:employee';
 assert.notEqual(posWindowPreferenceKey(scope,'landscape'),posWindowPreferenceKey(scope,'portrait'));
 assert.notEqual(posWindowPreferenceKey(scope,'portrait'),posWindowPreferenceKey('tenant:location:other','portrait'));
 assert.equal(posWindowPreferenceKey('','portrait'),'');
});

test('first opening avoids the Task launcher on desktop and phone',()=>{
 const {clearLauncher}=loaded.exports;
 const button={left:20,right:92,top:170,bottom:212};
 for(const [w,h] of [[390,844],[760,740],[1024,768],[1600,950]]){
  const width=Math.min(900,w-32),height=Math.min(780,h-32);
  const g=clearLauncher({left:(w-width)/2,top:(h-height)/2,width,height},button,w,h);
  assert.ok(g.left>=button.right||g.top>=button.bottom);
  assert.ok(g.left+g.width<=w&&g.top+g.height<=h);
 }
});

test('saved task window clears the launcher after shrinking the viewport without changing preferences',()=>{
 const {clearLauncher}=loaded.exports;
 const saved={left:440,top:38,width:850,height:680};
 const button={left:20,right:92,top:170,bottom:212};
 const phone=clearLauncher(saved,button,390,800);
 assert.ok(phone.top>=button.bottom);
 assert.ok(phone.top+phone.height<=792);
 assert.deepEqual({...clearLauncher(saved,button,1600,900)},saved);
 assert.equal(saved.width,850);
});

test('tablet Notes restores inside the screen while deliberate dragging remains possible',()=>{
 const pos={left:16,top:101,width:566,height:680};
 assert.deepEqual(fitWindow(pos,1024,768),{...pos,top:80});
 assert.deepEqual(loaded.exports.dragWindow(pos,1024,768),pos);
 const editor=fs.readFileSync('src/components/floating-editor-window.tsx','utf8');
 assert.match(editor,/dragging\?dragWindow.*:fitWindow/);
 assert.match(editor,/fitWindow\(preferred.current\?\.restore/);
});

require('./load-ts.cjs');
const test=require('node:test'),assert=require('node:assert/strict');
const {readCalendarHours}=require('../src/lib/calendar-hours-read.ts');
test('temporary shop outage retries once, without losing the time zone',async()=>{
 let calls=0;
 const config=await readCalendarHours(async()=>++calls===1?new Response(null,{status:503}):Response.json({timezone:'America/Chicago'}),new AbortController().signal);
 assert.equal(calls,2);assert.equal(config.timezone,'America/Chicago');
});
test('authorization errors are shown immediately, never retried',async()=>{
 let calls=0;
 await assert.rejects(readCalendarHours(async()=>{calls++;return Response.json({error:'Employee PIN is required.'},{status:401})},new AbortController().signal),/Employee PIN/);
 assert.equal(calls,1);
});
test('a discarded preview ignores its response and never retries',async()=>{
 let calls=0;const c=new AbortController();
 assert.equal(await readCalendarHours(async()=>{calls++;c.abort();return new Response(null,{status:502})},c.signal),undefined);
 assert.equal(calls,1);
});

test('private hosting pages explain how to regain access without exposing HTML',async()=>{
 for(const status of [200,403]){
  const read=async()=>new Response('<h1>This preview is private</h1>',{status,headers:{'Content-Type':'text/html; charset=utf-8'}});
  await assert.rejects(readCalendarHours(read,new AbortController().signal),/new share link/);
 }
});

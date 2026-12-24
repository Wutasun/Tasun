'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'..','汐東文件管理表.html'),'utf8');
const a=src.indexOf('  async function summaryCloudSync(){'),b=src.indexOf('  function summaryRowsFingerprint(',a);
assert.ok(a>=0&&b>a);
async function fixture(token,respond){
 const calls=[];let rendered=null,state=null;
 const ctx={readSession:()=>({user:'alex',role:'admin'}),summaryToken:()=>token,
 SUMMARY_SOURCE_KEY:'xidong-official-doc-detail',SUMMARY_SOURCE_PAGE:'汐東收發文明細表.html',PAGE_KEY:'xidong-doc-manager',PAGE_FILE:'汐東文件管理表.html',SUMMARY_RESOURCE_KEY:'official-documents',SUMMARY_DB_NAME:'fixture',SUMMARY_TABLE_ID:'fixture',
 summaryApiBase:()=> 'https://fixture.invalid',
 summaryFetch:async(url,o)=>{
  calls.push({url,method:o.method,bearer:!!o.headers.Authorization,credentials:o.credentials,resourceKey:JSON.parse(o.body).resourceKey});
  // Fetch header values must be ByteStrings; reproduce browser rejection.
  if(Object.values(o.headers).some(v=>Array.from(v).some(c=>c.charCodeAt(0)>255)))throw new TypeError('non-ByteString header');
  const status=respond(o);
  return {ok:status===200,status,text:async()=>JSON.stringify(status===200?{ok:true,rows:[{uid:'fictional'}]}:{ok:false})};
 },
 safeJson:(s,d)=>{try{return JSON.parse(s)}catch{return d}},summaryDedupe:x=>x,summaryParseRows:x=>x.rows||[],summaryPersistLocal:x=>x,
 summaryRender:(rows,label,synced)=>{rendered={count:rows.length,synced}},summarySetState:s=>{state=s},summaryShowUnavailable:s=>{state=s},console:{warn:()=>{}}};
 const fn=new Function(...Object.keys(ctx),'let summarySyncing=false,summaryCacheHydrated=false,summaryRows=[],session={};'+src.slice(a,b)+'return summaryCloudSync;')(...Object.values(ctx));
 await fn();return {calls,rendered,state};
}
test('manager summary uses standard signed bearer read before non-ByteString bridge headers',async()=>{
 const r=await fixture('fictional',o=>o.headers.Authorization?200:401);
 assert.deepEqual(r.rendered,{count:1,synced:true});
 assert.deepEqual(r.calls,[{url:'https://fixture.invalid/api/tasun/read',method:'POST',bearer:true,credentials:'omit',resourceKey:'official-documents'}]);
});
test('manager summary explicit 401 or 403 remains terminal without authorization fallback',async()=>{
 for(const status of [401,403]){const r=await fixture('fictional',()=>status);assert.equal(r.calls.length,1);assert.equal(r.rendered,null);assert.equal(r.state,'雲端讀取未確認');}
});
test('manager summary preserves cookie-only compatibility if no bearer exists',async()=>{
 const r=await fixture('',o=>o.credentials==='include'?200:401);assert.deepEqual(r.rendered,{count:1,synced:true});assert.ok(r.calls.every(c=>!c.bearer));
});

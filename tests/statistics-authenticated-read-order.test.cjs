'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'..','汐東文件統計表.html'),'utf8');
const start=src.indexOf('  async function r775FetchJson('),end=src.indexOf('  async function r775RunTransportSet(',start);
assert.ok(start>=0&&end>start);
function fixture(token,respond){
 const calls=[];
 const fn=new Function('getApiBase','getBearer','fetchTimeout','readResponseJson','parseCloudRows',src.slice(start,end)+'return r775FetchJson;')(()=> 'https://fixture.invalid',()=>token,async(url,opts)=>{
 calls.push({auth:!!opts.headers.Authorization,credentials:opts.credentials});
 const status=respond(opts);return {ok:status===200,status,data:status===200?{ok:true,rows:[{uid:'fictional'}]}:{ok:false,error:'UNAUTH'}};
 },async r=>r.data,d=>d.rows||[]);
 return {calls,run:mode=>fn('POST','/api/tasun/'+mode,{resourceKey:'official-documents'},'fixture',mode)};
}
test('statistics read uses existing bearer before cookie-only 401',async()=>{
 const f=fixture('fictional',o=>o.headers.Authorization?200:401);
 const r=await f.run('read');assert.equal(r.rows.length,1);assert.deepEqual(f.calls,[{auth:true,credentials:'omit'}]);
});
test('rejected bearer is terminal, no authorization downgrade',async()=>{
 const f=fixture('fictional',()=>401);await assert.rejects(f.run('read'),e=>e.status===401);assert.equal(f.calls.length,1);assert.equal(f.calls[0].auth,true);
});
test('cookie-only read and existing merge refusal remain unchanged',async()=>{
 const f=fixture('',()=>200);await f.run('read');assert.deepEqual(f.calls,[{auth:false,credentials:'include'}]);
 const m=fixture('fictional',()=>401);await assert.rejects(m.run('merge'),e=>e.status===401);assert.deepEqual(m.calls,[{auth:false,credentials:'include'}]);
});
test('statistics header has no literal backslash-n between comments',()=>assert.ok(!src.includes('-->\\n<!-- R1067：')));

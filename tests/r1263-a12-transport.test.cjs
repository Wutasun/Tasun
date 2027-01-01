'use strict';
const {test}=require('node:test'),a=require('node:assert/strict'),{EventEmitter}=require('node:events'),{Readable}=require('node:stream'),{spawnSync}=require('node:child_process');
const {nativeOnce}=require('../tools/r1263-a11-diagnostic.cjs');
const url='https://example.invalid/fixture',opt={headers:{Authorization:'Bearer fictional-token'},body:'fixture-body',signal:new AbortController().signal};
test('A12 native HTTPS adapter sends once with no agent and TLS verification, reads bounded-compatible body',async()=>{
 let requests=0,ends=0;
 const result=await nativeOnce(url,opt,(u,o,cb)=>{
  requests++;a.equal(u,url);a.equal(o.method,'POST');a.equal(o.agent,false);a.equal(o.rejectUnauthorized,true);a.equal(o.signal,opt.signal);
  const req=new EventEmitter();req.end=b=>{ends++;a.equal(b,opt.body);const res=Readable.from([Buffer.from('fixture-response')]);res.statusCode=200;cb(res);};return req;
 });
 a.equal(await new Response(result.body).text(),'fixture-response');a.equal(requests,1);a.equal(ends,1);
});
test('A12 redirects, HTTP failure and transport error stop without a second request',async()=>{
 for(const status of [301,302,307,308,401,503]){
  let requests=0,destroyed=false;
  await a.rejects(nativeOnce(url,opt,(_u,_o,cb)=>{requests++;const req=new EventEmitter();req.end=()=>cb({statusCode:status,destroy(){destroyed=true;}});return req;}),/HTTP_STOP/);
  a.equal(requests,1);a.equal(destroyed,true);
 }
 let n=0;await a.rejects(nativeOnce(url,opt,()=>{n++;const req=new EventEmitter();req.end=()=>req.emit('error',Error('fixture'));return req;}));a.equal(n,1);
});
test('A12 exact approval CLI rejects noninteractive invocation without credential prompt',()=>{
 const p=spawnSync(process.execPath,[require.resolve('../tools/r1263-a11-diagnostic.cjs'),'--owner-approved-a12-single-read','unused','a'.repeat(32),'0'.repeat(64)],{encoding:'utf8',timeout:3000});
 a.equal(p.status,1);a.match(p.stdout,/A11_LIVE_DISABLED/);a.doesNotMatch(p.stdout+p.stderr,/D1 Read token/);
});

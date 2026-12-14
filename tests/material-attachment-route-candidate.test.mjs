import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {handleMaterialAttachmentCandidate as handle} from '../tasun-api/material-attachment-route-candidate.mjs';
const path='/api/tasun/material/attachment/verify', origin='https://example.invalid';
const request=(body={name:'a.pdf'},method='POST',o=origin)=>new Request(origin+path,{method,headers:{Origin:o},...(method==='POST'?{body:JSON.stringify(body)}:{})});
const env={TASUN_MATERIAL_ATTACHMENT_ENABLED:'1',TASUN_MATERIAL_ATTACHMENT_ORIGIN:origin};
const me={u:'test',r:'write',exp:Date.now()+60000,source:'cookie'};
const args=()=>({request:request(),path,env,requireSession:async()=>({ok:true,me}),authorizeMaterial:async()=>true,createService:async()=>({verifyDirectoryLink:async()=>({ok:true})}),maxRequestBytes:1024});
test('material route remains disabled without all explicit server bindings',async()=>{
 const a=args();
 for(const override of [{env:{}},{authorizeMaterial:undefined},{createService:undefined},{maxRequestBytes:undefined}]){
  const result=await handle({...a,...override,requireSession:()=>{throw Error('must not authenticate');}});
  assert.equal(result.body.error,'ATTACHMENT_DISABLED');
 }
 const worker=readFileSync(new URL('../tasun-api/worker_tasun.js',import.meta.url),'utf8');
 assert.match(worker,/handleMaterialAttachmentCandidate\(\{[\s\S]*?allowAccessHeader: false/);
 assert.match(worker,/Deliberately no policy or provider binding/);
});
test('route denies wrong origin, methods, read roles, bridge sessions and missing page grant',async()=>{
 for(const override of [{request:request({},'GET')},{request:request({},'POST','https://evil.invalid')},{requireSession:async()=>({ok:false})},{requireSession:async()=>({ok:true,me:{...me,r:'read'}})},{requireSession:async()=>({ok:true,me:{...me,source:'browser-session-bridge-r146'}})},{authorizeMaterial:async()=>false}]){
  const result=await handle({...args(),...override,createService:()=>{throw Error('must not create provider');}});
  assert.ok([401,403,405].includes(result.status));
 }
});
test('route bounds request size and forwards only server-derived role and intended fields',async()=>{
 const result=await handle({...args(),request:request({name:'a.pdf',role:'admin',token:'untrusted',url:'test'}),createService:async()=>({verifyDirectoryLink:async a=>{assert.deepEqual(a,{role:'write',url:'test',name:'a.pdf',folder:undefined});return {ok:true};}})});
 assert.equal(result.status,200);
 assert.equal((await handle({...args(),maxRequestBytes:1})).status,413);
});

test('create folder route forwards only authenticated role, path and child name',async()=>{
 const route='/api/tasun/material/attachment/create-folder';
 const result=await handle({...args(),path:route,request:new Request(origin+route,{method:'POST',headers:{Origin:origin},body:JSON.stringify({role:'admin',path:'/example/material',name:'new',token:'untrusted'})}),createService:async()=>({createFolder:async a=>{assert.deepEqual(a,{role:'write',path:'/example/material',name:'new'});return {ok:true};}})});
 assert.equal(result.status,200);
 const denied=await handle({...args(),path:route,authorizeMaterial:async()=>false,createService:()=>{throw Error('must not create');}});
 assert.equal(denied.status,403);
});

test('read-only status route uses session role and exact intended fields',async()=>{
 const route='/api/tasun/material/attachment/status';
 const result=await handle({...args(),path:route,request:new Request(origin+route,{method:'POST',headers:{Origin:origin},body:JSON.stringify({role:'admin',folder:'/example/material',name:'a.pdf',base64:'ignored'})}),createService:async()=>({inspectDirectoryFile:async a=>{assert.deepEqual(a,{role:'write',folder:'/example/material',name:'a.pdf'});return {ok:true,fileState:'present'};}})});
 assert.deepEqual(result.body,{ok:true,fileState:'present'});
});

test('expanded upload request bound does not expand non-upload endpoints',async()=>{
 const route='/api/tasun/material/attachment/upload';
 const payload={name:'a.pdf',folder:'/example/material',base64:'A'.repeat(110000)};
 const requestFor=path=>new Request(origin+path,{method:'POST',headers:{Origin:origin},body:JSON.stringify(payload)});
 const a={...args(),maxRequestBytes:150000,createService:async()=>({uploadDirectoryFile:async input=>({ok:input.base64===payload.base64})})};
 assert.equal((await handle({...a,path:route,request:requestFor(route)})).status,200);
 assert.equal((await handle({...a,path,request:requestFor(path)})).status,413);
 assert.equal((await handle({...a,path:route,request:requestFor(route),maxRequestBytes:100000})).status,413);
});

test('binary upload enforces 50 MiB declaration and existing authorization before provider',async()=>{
 const route='/api/tasun/material/attachment/upload';let calls=0;
 const requestFor=(size,length)=>new Request(origin+route,{method:'POST',headers:{Origin:origin,'Content-Type':'application/octet-stream','x-tasun-attachment-meta':encodeURIComponent(JSON.stringify({folder:'/example/material',name:'圖說.pdf',size,role:'admin'})),...(length===undefined?{}:{'Content-Length':String(length)})},body:Uint8Array.of(1,2)});
 const a={...args(),path:route,maxBinaryBytes:52_428_800,createService:async()=>({uploadDirectoryFile:async input=>{calls++;assert.equal(input.role,'write');assert.equal(input.name,'圖說.pdf');assert.equal(input.size,52_428_800);assert.equal(typeof input.stream.pipeTo,'function');assert.equal(input.base64,undefined);return {ok:true};}})};
 assert.equal((await handle({...a,request:requestFor(52_428_800)})).status,200);
 assert.equal((await handle({...a,request:requestFor(52_428_801)})).status,413);
 assert.equal((await handle({...a,request:requestFor(52_428_800,2)})).status,400);
 assert.equal((await handle({...a,request:requestFor(52_428_800),authorizeMaterial:async()=>false})).status,403);
 assert.equal(calls,1);
});

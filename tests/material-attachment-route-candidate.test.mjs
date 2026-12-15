import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {handleMaterialAttachmentCandidate as handle} from '../tasun-api/material-attachment-route-candidate.mjs';
const path='/api/tasun/material/attachment/verify', origin='https://example.invalid';
const request=(body={uid:'row-1',name:'a.pdf'},method='POST',o=origin)=>new Request(origin+path,{method,headers:{Origin:o},...(method==='POST'?{body:JSON.stringify(body)}:{})});
const env={TASUN_MATERIAL_ATTACHMENT_ENABLED:'1',TASUN_MATERIAL_ATTACHMENT_ORIGIN:origin};
const me={u:'test',r:'write',exp:Date.now()+60000,source:'cookie'};
const args=()=>({request:request(),path,env,requireSession:async()=>({ok:true,me}),authorizeMaterial:async()=>true,authorizeRow:async(_me,uid)=>uid==='row-1',createService:async()=>({verifyDirectoryLink:async()=>({ok:true})}),maxRequestBytes:1024});
test('material route remains disabled without all explicit server bindings',async()=>{
 const a=args();
 for(const override of [{env:{}},{authorizeMaterial:undefined},{createService:undefined},{maxRequestBytes:undefined}]){
  const result=await handle({...a,...override,requireSession:()=>{throw Error('must not authenticate');}});
  assert.equal(result.body.error,'ATTACHMENT_DISABLED');
 }
 const worker=readFileSync(new URL('../tasun-api/worker_tasun.js',import.meta.url),'utf8');
 assert.match(worker,/handleMaterialAttachmentCandidate\(\{[\s\S]*?allowAccessHeader: false/);
 assert.match(worker,/createMaterialAttachmentBindings\(\{request, env, requireFreshSession:fresh\}\)/);
});
test('route denies wrong origin, methods, read roles, bridge sessions and missing page grant',async()=>{
 for(const override of [{request:request({},'GET')},{request:request({},'POST','https://evil.invalid')},{requireSession:async()=>({ok:false})},{requireSession:async()=>({ok:true,me:{...me,r:'read'}})},{requireSession:async()=>({ok:true,me:{...me,source:'browser-session-bridge-r146'}})},{authorizeMaterial:async()=>false}]){
  const result=await handle({...args(),...override,createService:()=>{throw Error('must not create provider');}});
  assert.ok([401,403,405].includes(result.status));
 }
});
test('route bounds request size and forwards only server-derived role and intended fields',async()=>{
 const result=await handle({...args(),request:request({uid:'row-1',name:'a.pdf',role:'admin',token:'untrusted',url:'test'}),createService:async()=>({verifyDirectoryLink:async a=>{assert.deepEqual(a,{role:'write',url:'test',name:'a.pdf',folder:undefined});return {ok:true};}})});
 assert.equal(result.status,200);
 assert.equal((await handle({...args(),maxRequestBytes:1})).status,413);
});

test('all attachment operations require an existing row grant before provider access',async()=>{
 for(const op of ['folders','upload','verify','capability','create-folder','delete-folder-check','status'])for(const override of [{authorizeRow:undefined},{authorizeRow:async()=>false},{request:request({uid:'other'})}]){
  const r=await handle({...args(),path:'/api/tasun/material/attachment/'+op,...override,createService:()=>{throw Error('unexpected provider');}});assert.equal(r.status,403);
 }
});

test('binary upload uses explicit row grant before provider and server-derived role',async()=>{
 const route='/api/tasun/material/attachment/upload';let calls=0;
 const req=(uid,size=52428800,length)=>new Request(origin+route,{method:'POST',headers:{Origin:origin,'Content-Type':'application/octet-stream','x-tasun-attachment-meta':encodeURIComponent(JSON.stringify({uid,folder:'/example/material',name:'圖說.pdf',size,role:'admin'})),...(length===undefined?{}:{'Content-Length':String(length)})},body:Uint8Array.of(1,2)});
 const a={...args(),path:route,maxBinaryBytes:52428800,createService:async()=>({uploadDirectoryFile:async input=>{calls++;assert.equal(input.role,'write');assert.equal(input.name,'圖說.pdf');assert.equal(input.size,52428800);assert.equal(typeof input.stream.pipeTo,'function');assert.equal(input.base64,undefined);return {ok:true};}})};
 assert.equal((await handle({...a,request:req('row-1')})).status,200);
 assert.equal((await handle({...a,request:req('other')})).status,403);
 assert.equal((await handle({...a,request:req('row-1',52428801)})).status,413);
 assert.equal((await handle({...a,request:req('row-1',52428800,2)})).status,400);
 assert.equal((await handle({...a,request:req('row-1'),authorizeMaterial:async()=>false})).status,403);
 assert.equal((await handle({...a,request:req('row-1'),authorizeRow:undefined})).status,403);
 assert.equal(calls,1);
});
test('folder creation and read-only status use only authorized row and intended fields',async()=>{
 for(const [op,method,body,expected] of [['create-folder','createFolder',{path:'/example/material',name:'sub'},{role:'admin',path:'/example/material',name:'sub'}],['status','inspectDirectoryFile',{folder:'/example/material',name:'a.pdf'},{role:'write',folder:'/example/material',name:'a.pdf'}]]){
  let calls=0;const a={...args(),path:'/api/tasun/material/attachment/'+op,requireSession:async()=>({ok:true,me:{...me,r:expected.role}}),createService:async()=>({[method]:async x=>{calls++;assert.deepEqual(x,expected);return {ok:true};}})};
  assert.equal((await handle({...a,request:request({...body,uid:'row-1',role:'admin',token:'ignored'})})).status,200);
  assert.equal((await handle({...a,request:request({...body,uid:'other'})})).status,403);assert.equal(calls,1);
 }
});


test('folder create allows both signed editors; deletion preflight rejects Write, Read and forged role',async()=>{
 const route='/api/tasun/material/attachment/create-folder';
 for(const role of ['admin','write']){
  const r=await handle({...args(),path:route,request:request({uid:'row-1',path:'/example/material',name:'sub',role:'admin'}),requireSession:async()=>({ok:true,me:{...me,r:role}}),createService:()=>({createFolder:async input=>{assert.equal(input.role,role);return {ok:true};}})});
  assert.equal(r.status,200);
 }
 for(const role of ['write','read']){
  const r=await handle({...args(),path:'/api/tasun/material/attachment/delete-folder-check',request:request({uid:'row-1',path:'/example/material/sub',role:'admin'}),requireSession:async()=>({ok:true,me:{...me,r:role}}),createService:()=>{throw Error('provider forbidden');}});
  assert.equal(r.status,403);
 }
 for(const denial of [{authorizeMaterial:async()=>false},{authorizeRow:async()=>false}]){
  const r=await handle({...args(),...denial,path:route,request:request({uid:'row-1',path:'/example/material',name:'sub'}),requireSession:async()=>({ok:true,me:{...me,r:'admin'}}),createService:()=>{throw Error('provider forbidden');}});
  assert.equal(r.status,403);
 }
 const check=await handle({...args(),path:'/api/tasun/material/attachment/delete-folder-check',request:request({uid:'row-1',path:'/example/material/sub'}),requireSession:async()=>({ok:true,me:{...me,r:'admin'}}),createService:()=>({checkFolderDeletion:async input=>{assert.deepEqual(input,{role:'admin',path:'/example/material/sub'});return {ok:true,empty:true,deletionEnabled:false};}})});
 assert.equal(check.body.deletionEnabled,false);
 assert.equal((await handle({...args(),path:'/api/tasun/material/attachment/delete-folder'})).status,404);
});

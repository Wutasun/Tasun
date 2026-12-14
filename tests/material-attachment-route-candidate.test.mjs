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
 for(const op of ['folders','upload','verify','capability'])for(const override of [{authorizeRow:undefined},{authorizeRow:async()=>false},{request:request({uid:'other'})}]){
  const r=await handle({...args(),path:'/api/tasun/material/attachment/'+op,...override,createService:()=>{throw Error('unexpected provider');}});assert.equal(r.status,403);
 }
});

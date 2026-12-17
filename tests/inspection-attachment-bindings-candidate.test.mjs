import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createMaterialAttachmentBindings,createInspectionAttachmentBindings,explicitInspectionPageGrant} from '../tasun-api/material-attachment-bindings-candidate.mjs';
import {handleInspectionAttachmentCandidate} from '../tasun-api/inspection-attachment-route-candidate.mjs';
const origin='https://fixture.invalid';
const file='汐東文件管理表.html',material='xidong_material_inspection_control',inspection='xidong_inspection_control';
function fixture(role='write'){
 let grants={[inspection]:true},rowCount=1;
 const calls=[];
 const actor={u:'operator',r:role,exp:Date.now()+600000,source:'cookie'};
 const DB={prepare(sql){assert.match(sql,/^SELECT /);return{bind(...args){calls.push(args);return{
 all:async()=>({results:[{json:JSON.stringify({users:{operator:{[file]:grants}}})}]}),
 first:async()=>({n:args[0]==='sxdh-inspection-control'&&args[1]==='construction-row'?rowCount:0})
 };}}}};
 const env={DB,TASUN_MATERIAL_ATTACHMENT_ENABLED:'1',TASUN_MATERIAL_ATTACHMENT_POLICY:'explicit-page-grant-v1',TASUN_MATERIAL_ATTACHMENT_ORIGIN:origin,TASUN_MATERIAL_ATTACHMENT_ADMIN_ROOT:'/fixture/material',TASUN_MATERIAL_ATTACHMENT_WRITE_ROOT:'/fixture/material',TASUN_MATERIAL_ATTACHMENT_MAX_BYTES:'65536',TASUN_MATERIAL_ATTACHMENT_MAX_REQUEST_BYTES:'100000',TASUN_MATERIAL_ATTACHMENT_EXTENSIONS:'pdf',TASUN_MATERIAL_DROPBOX_APP_KEY:'fixture-key',TASUN_MATERIAL_DROPBOX_APP_SECRET:'fixture-secret',TASUN_MATERIAL_DROPBOX_REFRESH_TOKEN:'fixture-refresh',
 TASUN_INSPECTION_ATTACHMENT_ENABLED:'1',TASUN_INSPECTION_ATTACHMENT_POLICY:'explicit-page-grant-v1',TASUN_INSPECTION_ATTACHMENT_ORIGIN:origin,TASUN_INSPECTION_ATTACHMENT_ADMIN_ROOT:'/fixture/construction',TASUN_INSPECTION_ATTACHMENT_WRITE_ROOT:'/fixture/construction',TASUN_INSPECTION_ATTACHMENT_MAX_BYTES:'65536',TASUN_INSPECTION_ATTACHMENT_MAX_REQUEST_BYTES:'100000',TASUN_INSPECTION_ATTACHMENT_EXTENSIONS:'pdf'};
 const requireFreshSession=async()=>({ok:true,me:actor});
 const req=(uid='construction-row',o=origin)=>new Request(o+'/api/tasun/inspection/attachment/capability',{method:'POST',headers:{Origin:o,'Content-Type':'application/json'},body:JSON.stringify({uid,role:'admin',resourceKey:'sxdh-material-inspection-control'})});
 return {env,actor,calls,requireFreshSession,req,setGrants:g=>grants=g,setCount:n=>rowCount=n};
}
test('construction capability requires its own exact page grant and existing construction UID',async()=>{
 const h=fixture(),path='/api/tasun/inspection/attachment/capability';
 const run=()=>handleInspectionAttachmentCandidate({request:h.req(),path,env:h.env,requireFreshSession:h.requireFreshSession});
 const result=await run();assert.equal(result.status,200);assert.equal(result.body.canCheckFolderDeletion,false);
 assert.deepEqual(h.calls.at(-1),['sxdh-inspection-control','construction-row']);
 h.setGrants({[material]:true});assert.equal((await run()).status,403);
 h.setGrants({[inspection]:true});h.setCount(0);assert.equal((await run()).status,403);
 h.setCount(1);
 const cross=await handleInspectionAttachmentCandidate({request:h.req('material-row'),path,env:h.env,requireFreshSession:h.requireFreshSession});
 assert.equal(cross.status,403);
 assert.equal((await handleInspectionAttachmentCandidate({request:h.req(),path:'/api/tasun/material/attachment/capability',env:h.env,requireFreshSession:h.requireFreshSession})).status,404);
});
test('construction disabled, held, wrong origin or missing settings fail closed independently of material',async()=>{
 const h=fixture(),path='/api/tasun/inspection/attachment/capability';
 const run=(env,request=h.req())=>handleInspectionAttachmentCandidate({request,path,env,requireFreshSession:h.requireFreshSession});
 for(const key of ['TASUN_INSPECTION_ATTACHMENT_ENABLED','TASUN_INSPECTION_ATTACHMENT_POLICY','TASUN_INSPECTION_ATTACHMENT_ORIGIN','TASUN_INSPECTION_ATTACHMENT_ADMIN_ROOT','TASUN_INSPECTION_ATTACHMENT_WRITE_ROOT','TASUN_INSPECTION_ATTACHMENT_MAX_BYTES','TASUN_INSPECTION_ATTACHMENT_MAX_REQUEST_BYTES','TASUN_INSPECTION_ATTACHMENT_EXTENSIONS']){
  const env={...h.env};delete env[key];assert.equal((await run(env)).status,503,key);
  assert.ok(createMaterialAttachmentBindings({env,request:h.req(),requireFreshSession:h.requireFreshSession}));
 }
 assert.equal((await run({...h.env,TASUN_INSPECTION_ATTACHMENT_WRITE_HOLD:'1'})).status,503);
 assert.equal((await run(h.env,h.req('construction-row','https://other.invalid'))).status,503);
 assert.equal(h.calls.length,0);
});
test('construction grant cannot be inferred from role, material grant, or conflicting aliases',async()=>{
 const h=fixture('read'),path='/api/tasun/inspection/attachment/capability';
 assert.equal((await handleInspectionAttachmentCandidate({request:h.req(),path,env:h.env,requireFreshSession:h.requireFreshSession})).status,403);
 assert.equal(explicitInspectionPageGrant({users:{operator:{[file]:{[material]:true}}}},'operator'),false);
 assert.equal(explicitInspectionPageGrant({users:{operator:{[file]:{[inspection]:true},'xidong-doc-manager':{[inspection]:false}}}},'operator'),false);
 const admin=fixture('admin');
 const b=createInspectionAttachmentBindings({request:admin.req(),env:admin.env,requireFreshSession:admin.requireFreshSession});assert.ok(b);
 const result=await handleInspectionAttachmentCandidate({request:admin.req(),path,env:admin.env,requireFreshSession:admin.requireFreshSession});
 assert.equal(result.status,200);assert.equal(result.body.canCheckFolderDeletion,true);
});

import {handleInspectionOAuthDiagnostic} from '../tasun-api/material-oauth-diagnostic-candidate.mjs';
test('construction diagnostic is dormant, staging-only, separately granted and never uses material roots',async()=>{
 const h=fixture('admin');
 const env={...h.env,TASUN_INSPECTION_ATTACHMENT_ENABLED:'0',TASUN_INSPECTION_OAUTH_DIAGNOSTIC_ENABLED:'1'};
 const endpoints=[],paths=[];
 const req=(host='https://tasun-worker-staging.wutasun.workers.dev',body=undefined)=>new Request(host+'/api/tasun/inspection/oauth-diagnostic',{method:'POST',headers:{Origin:origin},body});
 const fetchImpl=async(url,init)=>{
  endpoints.push(url);assert.equal(init.method,'POST');assert.equal(init.redirect,'manual');
  if(url==='https://api.dropboxapi.com/oauth2/token')return Response.json({access_token:'fixture-access',token_type:'bearer',expires_in:3600});
  const p=JSON.parse(init.body);paths.push(p.path);
  if(url==='https://api.dropboxapi.com/2/files/get_metadata')return Response.json({'.tag':'folder',path_lower:p.path});
  assert.equal(url,'https://api.dropboxapi.com/2/files/list_folder');return Response.json({entries:[],has_more:false});
 };
 const requireSession=async()=>({ok:true,me:{...h.actor,exp:Date.now()+8*60*60*1000-1000}});
 const run=(e=env,request=req(),session=requireSession)=>handleInspectionOAuthDiagnostic({request,env:e,requireSession:session,fetchImpl});
 assert.equal((await run({...env,TASUN_INSPECTION_OAUTH_DIAGNOSTIC_ENABLED:'0'})).status,503);
 assert.equal((await run({...env,TASUN_INSPECTION_ATTACHMENT_ENABLED:'1'})).status,503);
 assert.equal((await run(env,req('https://tasun-worker.wutasun.workers.dev'))).status,503);
 assert.equal((await run(env,req(undefined,'{}'))).status,400);
 assert.equal((await run(env,req(),h.requireFreshSession)).body.error,'DIAGNOSTIC_FRESH_LOGIN_REQUIRED');
 h.setGrants({[material]:true});assert.equal((await run()).status,403);
 assert.equal(endpoints.length,0);
 h.setGrants({[inspection]:true});
 const result=await run();assert.equal(result.status,200);
 assert.equal(result.body.sharingPolicy,'NOT_CHECKED');assert.equal(result.body.readOnly,true);
 assert.equal(endpoints.length,3);assert.deepEqual(paths,['/fixture/construction','/fixture/construction']);
 assert.ok(!JSON.stringify(result).includes('fixture'));
});

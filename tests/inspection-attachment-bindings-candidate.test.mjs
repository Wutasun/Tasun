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

test('shared OAuth rejects cross-page overlapping or unknown roots before granting attachment capability',async()=>{
 const h=fixture(),path='/api/tasun/inspection/attachment/capability';
 const run=env=>handleInspectionAttachmentCandidate({request:h.req(),path,env,requireFreshSession:h.requireFreshSession});
 for(const patch of [
  {TASUN_INSPECTION_ATTACHMENT_ADMIN_ROOT:'/fixture/material',TASUN_INSPECTION_ATTACHMENT_WRITE_ROOT:'/fixture/material'},
  {TASUN_INSPECTION_ATTACHMENT_ADMIN_ROOT:'/FIXTURE/MATERIAL/child',TASUN_INSPECTION_ATTACHMENT_WRITE_ROOT:'/FIXTURE/MATERIAL/child'},
  {TASUN_MATERIAL_ATTACHMENT_ADMIN_ROOT:'/fixture'},
  {TASUN_MATERIAL_ATTACHMENT_WRITE_ROOT:'/fixture/construction'},
  {TASUN_MATERIAL_ATTACHMENT_ADMIN_ROOT:undefined},
  {TASUN_MATERIAL_ATTACHMENT_WRITE_ROOT:'/fixture/material/../construction'}
 ]){
  const before=h.calls.length;
  assert.equal((await run({...h.env,...patch})).status,503);
  assert.equal(h.calls.length,before);
 }
 assert.ok(createMaterialAttachmentBindings({request:h.req(),env:h.env,requireFreshSession:h.requireFreshSession}));
 const sibling='/fixture/material-extra';
 assert.equal((await run({...h.env,TASUN_INSPECTION_ATTACHMENT_ADMIN_ROOT:sibling,TASUN_INSPECTION_ATTACHMENT_WRITE_ROOT:sibling})).status,200);
});

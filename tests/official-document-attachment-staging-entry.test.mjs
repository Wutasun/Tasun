import test from 'node:test';
import assert from 'node:assert/strict';
import entry,{officialStagingEnvironment} from '../tasun-api/official-document-attachment-staging-entry.mjs';
const origin='https://tasun-official-documents-pr2.tasun-g3-pr104-preview.pages.dev';
const host='https://tasun-worker-staging.wutasun.workers.dev';
const path='/api/tasun/official-documents/attachment/capability';
const env=Object.freeze({TASUN_PR222_STAGING_ADAPTER:'1',TASUN_OFFICIAL_ATTACHMENT_ORIGIN:origin,TASUN_PR222_GUARD_MATERIAL_ADMIN_ROOT:'/Tasun-C-QA/材料',TASUN_PR222_GUARD_MATERIAL_WRITE_ROOT:'/Tasun-C-QA/材料',TASUN_PR222_GUARD_INSPECTION_ADMIN_ROOT:'/Tasun-C-QA/施工',TASUN_PR222_GUARD_INSPECTION_WRITE_ROOT:'/Tasun-C-QA/施工',TASUN_STAGING_DROPBOX_APP_KEY:'fixture-key',TASUN_STAGING_DROPBOX_APP_SECRET:'fixture-secret',TASUN_STAGING_DROPBOX_REFRESH_TOKEN:'fixture-refresh',TASUN_MATERIAL_DROPBOX_APP_KEY:'wrong-fixture',TASUN_MATERIAL_DROPBOX_APP_SECRET:'wrong-fixture',TASUN_MATERIAL_DROPBOX_REFRESH_TOKEN:'wrong-fixture',DB:{}});
test('only official Staging route maps exact existing credentials without mutation',()=>{
 const mapped=officialStagingEnvironment(new Request(host+path),env);
 assert.equal(mapped.TASUN_MATERIAL_DROPBOX_APP_KEY,'fixture-key');
 assert.equal(mapped.TASUN_MATERIAL_DROPBOX_APP_SECRET,'fixture-secret');
 assert.equal(mapped.TASUN_MATERIAL_DROPBOX_REFRESH_TOKEN,'fixture-refresh');
 assert.equal(mapped.DB,env.DB);
 assert.equal(env.TASUN_MATERIAL_DROPBOX_APP_KEY,'wrong-fixture');
 for(const p of ['/api/tasun/read','/api/tasun/material/attachment/capability','/api/tasun/inspection/attachment/capability'])assert.equal(officialStagingEnvironment(new Request(host+p),env),env);
});
test('no production fallback when Staging credential absent',()=>{
 const missing={...env};delete missing.TASUN_STAGING_DROPBOX_REFRESH_TOKEN;
 assert.equal(officialStagingEnvironment(new Request(host+path),missing).TASUN_MATERIAL_DROPBOX_REFRESH_TOKEN,undefined);
});
test('wrong host, missing marker or wrong configured origin fail closed',async()=>{
 for(const [url,bindings] of [['https://tasun-worker.wutasun.workers.dev'+path,env],[host+path,{...env,TASUN_PR222_STAGING_ADAPTER:'0'}],[host+path,{...env,TASUN_OFFICIAL_ATTACHMENT_ORIGIN:'https://wrong.invalid'}],[host+path,{...env,TASUN_OFFICIAL_ATTACHMENT_ORIGIN:'https://tasun-official-documents-pr222-preview.tasun-g3-pr104-preview.pages.dev'}]]){
  const request=new Request(url);
  assert.equal(officialStagingEnvironment(request,bindings),null);
  assert.equal((await entry.fetch(request,bindings)).status,503);
 }
});

test('legacy roots are scoped to the official request and mismatch fails closed',()=>{
 const req=new Request(host+path),mapped=officialStagingEnvironment(req,env);
 for(const role of ['ADMIN','WRITE']){
  assert.equal(mapped['TASUN_MATERIAL_ATTACHMENT_'+role+'_ROOT'],'/Tasun-C-QA/材料');
  assert.equal(mapped['TASUN_INSPECTION_ATTACHMENT_'+role+'_ROOT'],'/Tasun-C-QA/施工');
  assert.equal(env['TASUN_MATERIAL_ATTACHMENT_'+role+'_ROOT'],undefined);
 }
 assert.equal(officialStagingEnvironment(req,{...env,TASUN_MATERIAL_ATTACHMENT_ADMIN_ROOT:'/wrong'}),null);
 assert.equal(officialStagingEnvironment(req,{...env,TASUN_PR222_GUARD_INSPECTION_ADMIN_ROOT:'/wrong'}),null);
 assert.ok(officialStagingEnvironment(req,{...env,TASUN_INSPECTION_ATTACHMENT_ADMIN_ROOT:'/tasun-c-qa/施工'}));
});

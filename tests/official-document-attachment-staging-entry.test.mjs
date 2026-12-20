import test from 'node:test';
import assert from 'node:assert/strict';
import entry,{officialStagingEnvironment} from '../tasun-api/official-document-attachment-staging-entry.mjs';
const origin='https://tasun-official-documents-pr222-preview.tasun-g3-pr104-preview.pages.dev';
const host='https://tasun-worker-staging.wutasun.workers.dev';
const path='/api/tasun/official-documents/attachment/capability';
const env=Object.freeze({TASUN_PR222_STAGING_ADAPTER:'1',TASUN_OFFICIAL_ATTACHMENT_ORIGIN:origin,TASUN_STAGING_DROPBOX_APP_KEY:'fixture-key',TASUN_STAGING_DROPBOX_APP_SECRET:'fixture-secret',TASUN_STAGING_DROPBOX_REFRESH_TOKEN:'fixture-refresh',TASUN_MATERIAL_DROPBOX_APP_KEY:'wrong-fixture',TASUN_MATERIAL_DROPBOX_APP_SECRET:'wrong-fixture',TASUN_MATERIAL_DROPBOX_REFRESH_TOKEN:'wrong-fixture',DB:{}});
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
 for(const [url,bindings] of [['https://tasun-worker.wutasun.workers.dev'+path,env],[host+path,{...env,TASUN_PR222_STAGING_ADAPTER:'0'}],[host+path,{...env,TASUN_OFFICIAL_ATTACHMENT_ORIGIN:'https://wrong.invalid'}]]){
  const request=new Request(url);
  assert.equal(officialStagingEnvironment(request,bindings),null);
  assert.equal((await entry.fetch(request,bindings)).status,503);
 }
});

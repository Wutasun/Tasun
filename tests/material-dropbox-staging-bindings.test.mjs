import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createMaterialQaBindings as bind,materialQaCapability as capability} from '../tasun-api/material-dropbox-staging-bindings.mjs';
const origin='https://qa.tasun-g3-pr104-preview.pages.dev';
const host='https://tasun-worker-staging.wutasun.workers.dev';
const request=(url=host,o=origin)=>new Request(url+'/api/tasun/material/attachment/folders',{headers:{Origin:o}});
const env={TASUN_MATERIAL_ATTACHMENT_ENABLED:'1',TASUN_C_QA_ENABLED:'1',TASUN_D2_OAUTH_ENABLED:'1',STAGING_PREVIEW_CORS_PROJECT_DOMAIN:'tasun-g3-pr104-preview.pages.dev',TASUN_MATERIAL_ATTACHMENT_ORIGIN:origin,TASUN_MATERIAL_QA_USERS:'qa-admin,qa-write',TASUN_MATERIAL_QA_ROW_UIDS:'qa-row-1',TASUN_STAGING_DROPBOX_APP_KEY:'mock-key',TASUN_STAGING_DROPBOX_APP_SECRET:'mock-secret',TASUN_STAGING_DROPBOX_REFRESH_TOKEN:'mock-refresh'};
const user=(u='qa-write',r='write',source='cookie')=>({u,r,source,exp:Date.now()+60000});
test('QA binding requires exact staging Worker, preview origin, all explicit flags and scope',()=>{
 assert.ok(bind(request(),env));
 assert.equal(bind(request('https://production.example'),env),null);
 assert.equal(bind(request(host,'https://evil.example'),env),null);
 assert.equal(bind(request(host,'https://a.b.tasun-g3-pr104-preview.pages.dev'),{...env,TASUN_MATERIAL_ATTACHMENT_ORIGIN:'https://a.b.tasun-g3-pr104-preview.pages.dev'}),null);
 for(const key of ['TASUN_MATERIAL_ATTACHMENT_ENABLED','TASUN_C_QA_ENABLED','TASUN_D2_OAUTH_ENABLED','TASUN_MATERIAL_ATTACHMENT_ORIGIN','TASUN_MATERIAL_QA_USERS','TASUN_MATERIAL_QA_ROW_UIDS'])assert.equal(bind(request(),{...env,[key]:''}),null);
});
test('QA binding authorizes only explicit existing accounts and isolated rows, rejects bridge and read',()=>{
 const b=bind(request(),env);
 assert.equal(b.authorize(user()),true);
 assert.equal(b.authorize(user('qa-admin','admin')),true);
 for(const actor of [user('other','admin'),user('qa-write','read'),user('qa-write','write','browser-session-bridge-r146'),{...user(),exp:1}])assert.equal(b.authorize(actor),false);
 assert.equal(b.allowsRows([{uid:'qa-row-1'}]),true);
 assert.equal(b.allowsRows([{uid:'qa-row-1'},{uid:'unrelated'}]),false);
});
test('QA binding uses existing OAuth provider and limits write role to material TXT scope',async()=>{
 let exchanges=0,calls=0;
 const b=bind(request(),env,{fetchImpl:async(u,o)=>{
  if(u.endsWith('/oauth2/token')){exchanges++;return new Response(JSON.stringify({access_token:'mock-token',token_type:'bearer',expires_in:3600}));}
  calls++;
  assert.equal(o.headers.Authorization,'Bearer mock-token');
  const path=JSON.parse(o.body).path;
  if(u.endsWith('/get_metadata'))return new Response(JSON.stringify({'.tag':'folder',path_lower:path.toLowerCase(),name:'材料'}));
  return new Response(JSON.stringify({entries:[],has_more:false}));
 }});
 const service=b.createService(user());
 const result=await service.listFolders({});
 assert.equal(result.ok,true);assert.equal(result.path,'/tasun-c-qa/材料');assert.equal(result.maxBytes,65536);
 assert.equal((await service.listFolders({path:'/Tasun-C-QA'})).ok,false);
 assert.equal((await service.uploadDirectoryFile({folder:'/Tasun-C-QA/材料',name:'bad.pdf',base64:'QUI='})).ok,false);
 assert.equal(exchanges,1);assert.equal(calls,2);
});

test('QA capability requires existing live isolated row and never accepts mixed data',async()=>{
 const qa=bind(request(),env),me=user();
 const good={qa,me,uid:'qa-row-1',loadRows:async()=>[{uid:'qa-row-1',deleted:0}]};
 assert.deepEqual(await capability(good),{ok:true,enabled:true,user:'qa-write',uid:'qa-row-1'});
 for(const loadRows of [async()=>[],async()=>[{uid:'qa-row-1',deleted:1}],async()=>[{uid:'qa-row-1'},{uid:'unrelated'}],async()=>{throw Error('D1 unavailable');}]){
  assert.equal((await capability({...good,loadRows})).ok,false);
 }
 assert.equal((await capability({...good,me:user('other')})).ok,false);
 assert.equal((await capability({...good,uid:'unrelated'})).ok,false);
});

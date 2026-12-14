import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createMaterialQaBindings as bind,materialQaCapability as capability,prepareMaterialQaAttachmentRows as prepare} from '../tasun-api/material-dropbox-staging-bindings.mjs';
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
test('QA binding uses existing OAuth provider and limits write role to material root',async()=>{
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
 assert.equal(result.ok,true);assert.equal(result.path,'/tasun-c-qa/材料');assert.equal(result.maxBytes,50_000_000);
 assert.equal(b.maxBinaryBytes,50_000_000);
 assert.equal(b.maxRequestBytes,4*Math.ceil((5*1024*1024)/3)+16384);
 assert.equal((await service.listFolders({path:'/Tasun-C-QA'})).ok,false);
 assert.equal((await service.uploadDirectoryFile({folder:'/Tasun-C-QA/材料',name:'../bad.pdf',base64:'QUI='})).ok,false);
 assert.equal(exchanges,1);assert.equal(calls,2);
});

test('QA capability requires existing live explicit QA row even with unrelated stored rows',async()=>{
 const qa=bind(request(),env),me=user();
 const good={qa,me,uid:'qa-row-1',loadRows:async()=>[{uid:'qa-row-1',deleted:0}]};
 assert.deepEqual(await capability(good),{ok:true,enabled:true,user:'qa-write',uid:'qa-row-1'});
 assert.equal((await capability({...good,loadRows:async()=>[{uid:'qa-row-1'},{uid:'unrelated'}]})).ok,true);
 for(const loadRows of [async()=>[],async()=>[{uid:'qa-row-1',deleted:1}],async()=>[{uid:'qa-row-1'},{uid:'qa-row-1'}],async()=>{throw Error('D1 unavailable');}]){
  assert.equal((await capability({...good,loadRows})).ok,false);
 }
 assert.equal((await capability({...good,me:user('other')})).ok,false);
 assert.equal((await capability({...good,uid:'unrelated'})).ok,false);
});

const key='sxdh-material-inspection-control';
const record=(uid,attachment='old',deleted=0)=>({resourceKey:key,uid,data:JSON.stringify({uid,'附件':attachment,'項次':7,'抽查項目':'preserve'}),updatedAt:10,rev:10,deleted});
const qaActor=user();
const qaFixture={authorize:me=>me===qaActor,allowsRows:rows=>rows.every(r=>r.uid==='qa-row-1'),createService:()=>({verifyStoredLink:async({url})=>({ok:true,url,audience:'no_one'})})};
test('QA attachment-only merge preserves unrelated rows and all nonattachment fields',async()=>{
 const rawRows=[record('qa-row-1'),record('other')];
 const incomingRows=[{uid:'other','附件':'forged',updatedAt:99,rev:99},{uid:'qa-row-1','附件':'new','項次':99,'抽查項目':'forged',updatedAt:11,rev:11}];
 const result=await prepare({qa:qaFixture,me:qaActor,incomingRows,rawRows,now:20});
 assert.equal(result.rows.length,1);assert.equal(result.snapshot.size,1);
 assert.deepEqual(JSON.parse(result.rows[0].data),{uid:'qa-row-1','附件':'new','項次':7,'抽查項目':'preserve'});
 assert.equal(result.rows[0].updatedAt,20);
 assert.equal(JSON.parse(rawRows[1].data)['附件'],'old');
});
test('QA attachment-only merge refuses missing or deleted row, deletion, stale version and failed link verification',async()=>{
 const valid={qa:qaFixture,me:qaActor,incomingRows:[{uid:'qa-row-1','附件':'new',updatedAt:11,rev:11}],rawRows:[record('qa-row-1')],now:20};
 for(const override of [{rawRows:[]},{rawRows:[record('qa-row-1','old',1)]},{incomingRows:[{...valid.incomingRows[0],deleted:true}]}])await assert.rejects(prepare({...valid,...override}),{code:'ATTACHMENT_QA_SCOPE_DENIED'});
 await assert.rejects(prepare({...valid,incomingRows:[{...valid.incomingRows[0],updatedAt:10,rev:10}]}),{code:'ATTACHMENT_CONCURRENT_WRITE'});
 await assert.rejects(prepare({...valid,qa:{...qaFixture,createService:()=>({verifyStoredLink:async()=>({ok:false})})}}),{code:'ATTACHMENT_UNVERIFIED'});
 const unchanged=await prepare({...valid,incomingRows:[{uid:'qa-row-1','附件':'old',updatedAt:10,rev:10}]});assert.equal(unchanged.rows.length,0);
});

test('runtime D1 gate checks exact QA actor and fingerprint using SELECT only and denies errors',async()=>{
 const u=user(),uid='qa-row-1';
 const row={resourceKey:key,uid,deleted:0,data:JSON.stringify({uid,pk:uid,'項次':7,'抽查紀錄表編號':'QA-20261210-01','抽查項目':'test',pendingDelete:false,deletedAt:0})};
 let n=1,result=[row],unavailable=false,calls=0;
 const DB={prepare(sql){
  assert.match(sql,/^SELECT /);
  return {bind(...params){
   calls++;
   if(sql.includes('tasun_users'))assert.deepEqual(params,['qa-write']);
   else assert.deepEqual(params,[key,uid]);
   return {async first(){if(unavailable)throw Error('D1 unavailable');return {n};},async all(){return {results:result};}};
  }};
 }};
 const qa=bind(request(),{...env,TASUN_MATERIAL_QA_USERS:'qa-write',DB});
 assert.equal(await qa.verifyRuntimeScope(u),true);
 assert.equal(calls,2);
 assert.equal(await qa.verifyRuntimeScope(user('other')),false);
 assert.equal(await qa.verifyRuntimeScope(user('qa-write','admin')),false);
 assert.equal(calls,2);
 n=0;assert.equal(await qa.verifyRuntimeScope(u),false);
 n=1;result=[{...row,deleted:1}];assert.equal(await qa.verifyRuntimeScope(u),false);
 result=[{...row,data:JSON.stringify({...JSON.parse(row.data),pk:'wrong'})}];assert.equal(await qa.verifyRuntimeScope(u),false);
 result=[row,row];assert.equal(await qa.verifyRuntimeScope(u),false);
 result=[row];unavailable=true;assert.equal(await qa.verifyRuntimeScope(u),false);
});
test('QA merge rejects changed stored fingerprint before Dropbox verification',async()=>{
 const qa={...qaFixture,matchesStoredRow:()=>false,createService:()=>({verifyStoredLink:async()=>{throw Error('must not verify');}})};
 await assert.rejects(prepare({qa,me:qaActor,incomingRows:[{uid:'qa-row-1','附件':'new',updatedAt:11,rev:11}],rawRows:[record('qa-row-1')]}),{code:'ATTACHMENT_QA_SCOPE_DENIED'});
});

test('isolated material QA binding accepts PDF and preserves the authorized root',async()=>{
 const p='/tasun-c-qa/材料',name='sample.pdf';
 const actual={'.tag':'file',id:'id:qa-file',name,path_lower:p+'/'+name};
 const link={...actual,url:'https://www.dropbox.com/scl/fi/example/sample.pdf?rlkey=test',link_permissions:{effective_audience:{'.tag':'no_one'}}};
 let uploads=0;
 const b=bind(request(),env,{fetchImpl:async(u,o)=>{
  const json=x=>new Response(JSON.stringify(x));
  if(u.endsWith('/oauth2/token'))return json({access_token:'mock-token',token_type:'bearer',expires_in:3600});
  if(u.endsWith('/files/upload')){uploads++;assert.equal(JSON.parse(o.headers['Dropbox-API-Arg']).path,p+'/'+name);return json(actual);}
  if(u.endsWith('/create_shared_link_with_settings')||u.endsWith('/get_shared_link_metadata'))return json(link);
  return json(JSON.parse(o.body).path===p?{'.tag':'folder',path_lower:p,name:'材料'}:actual);
 }});
 const service=b.createService(user());
 assert.equal((await service.uploadDirectoryFile({folder:p,name,base64:'QUI='})).ok,true);
 assert.equal((await service.uploadDirectoryFile({folder:'/tasun-c-qa',name,base64:'QUI='})).ok,false);
 assert.equal(uploads,1);
});

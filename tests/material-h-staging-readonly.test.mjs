import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {makeHWorker,readOnlyD1,H_SHA} from '../tasun-api/worker-h-staging.mjs';
const blobs={"worker_tasun.js":"61da0b75fdbc929e87a6b977ade46b4bf4d758c4","material-attachment-bindings-candidate.mjs":"961a4553dfb28541588e695e9b14e47a54256b27","material-attachment-merge-candidate.mjs":"ffd5fd286158cd407d47a8154d3dc8751e09988f","material-attachment-route-candidate.mjs":"b05d6845deaa4324feb0516637e0248f943fbe32","material-dropbox-candidate.mjs":"9f7375c452b5fff8f8c33324caa7e72fee9efcff","material-dropbox-oauth-candidate.mjs":"a7f40713a1f05c64755810320a0e3e8571134372","material-page.snapshot":"3b311c29756b73a48a0e0cb39d8cf4455969f2d1","index.snapshot":"6647f2fcae83304a16138df97c6cd254e21da241"};

test('H copies exact CI #707 candidate blobs, not a merge of the old QA program',()=>{
 assert.equal(H_SHA,'30769270ec8dd8c9e9ea83d6e77e001a20737c59');
 for(const [name,sha] of Object.entries(blobs)){
  const bytes=readFileSync(new URL('../tasun-api/h-candidate/'+name,import.meta.url));
  const actual=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
  assert.equal(actual,sha,name);
 }
});
const origin='https://tasun-material-login-qa.tasun-g3-pr104-preview.pages.dev',host='https://tasun-worker-staging.wutasun.workers.dev';
const actor='g3_crosspc_qa_write_261109',uid='ic-mxhqylby-ev2w7g1d',prefix='/api/tasun/material/attachment/';
const env={DB:{},TASUN_MATERIAL_ATTACHMENT_ENABLED:'1',TASUN_C_QA_ENABLED:'1',TASUN_D2_OAUTH_ENABLED:'1',TASUN_ALLOW_BROWSER_SESSION_BRIDGE:'0',STAGING_PREVIEW_CORS_PROJECT_DOMAIN:'tasun-g3-pr104-preview.pages.dev',TASUN_MATERIAL_ATTACHMENT_ORIGIN:origin,TASUN_MATERIAL_QA_USERS:actor,TASUN_MATERIAL_QA_ROW_UIDS:uid,TASUN_STAGING_DROPBOX_APP_KEY:'staging-fixture',TASUN_STAGING_DROPBOX_APP_SECRET:'staging-fixture-secret',TASUN_STAGING_DROPBOX_REFRESH_TOKEN:'staging-fixture-refresh',TASUN_MATERIAL_DROPBOX_REFRESH_TOKEN:'must-not-use'};
const req=(path,body={uid},o=origin,target=host)=>new Request(target+path,{method:'POST',headers:{Origin:o,Authorization:'Bearer fixture','Content-Type':'application/json'},body:JSON.stringify(body)});
test('H exact preview maps only existing QA credentials and preserves actor/row, no material writes',async()=>{
 const calls=[];let user=actor,role='write',scope=true;
 const worker=makeHWorker({legacyWorker:{fetch:async()=>{calls.push('legacy');return Response.json({ok:true});}},candidateWorker:{fetch:async(r,e)=>{
  const p=new URL(r.url).pathname;calls.push(p);
  assert.equal(e.TASUN_MATERIAL_DROPBOX_REFRESH_TOKEN,'staging-fixture-refresh');
  assert.equal(e.TASUN_MATERIAL_ATTACHMENT_POLICY,'explicit-page-grant-v1');assert.equal(e.TASUN_MATERIAL_ATTACHMENT_WRITE_ROOT,'/Tasun-C-QA/材料');
  assert.equal(e.TASUN_MATERIAL_ATTACHMENT_ADMIN_ROOT,e.TASUN_MATERIAL_ATTACHMENT_WRITE_ROOT);
  if(p==='/api/tasun/me')return Response.json({ok:true,user,role,exp:Date.now()+60000});
  assert.equal(p,prefix+'capability');assert.equal((await r.json()).uid,uid);
  return Response.json({ok:true,enabled:true,canCreateFolder:false});
 }},makeQa:()=>({verifyRuntimeScope:async()=>scope,allowsRows:rows=>rows.every(r=>r.uid===uid)})});
 const call=(p,b,e=env)=>worker.fetch(req(p,b),e);
 assert.equal((await call(prefix+'capability')).status,200);
 assert.deepEqual(calls,['/api/tasun/me',prefix+'capability']);
 for(const p of [prefix+'upload','/api/tasun/merge','/api/admin/auth/table','/api/tasun/release-version'])assert.equal((await call(p)).status,503);
 assert.equal((await call(prefix+'create-folder')).status,403);
 assert.equal((await call(prefix+'capability',{uid:'other'})).status,403);
 user='other';assert.equal((await call(prefix+'capability')).status,403);
 user=actor;role='admin';assert.equal((await call(prefix+'capability')).status,403);
 role='write';scope=false;assert.equal((await call(prefix+'capability')).status,403);
 assert.equal((await call(prefix+'capability',{uid},{...env,TASUN_MATERIAL_QA_USERS:actor+',other'})).status,503);
 assert.equal(calls.filter(p=>p===prefix+'capability').length,1);
 assert.equal((await worker.fetch(req(prefix+'capability',{},'https://other.example'),env)).status,200);
 assert.equal(calls.at(-1),'legacy');
 assert.equal((await worker.fetch(req(prefix+'capability',{},origin,'https://tasun-worker.wutasun.workers.dev'),env)).status,403);
});
test('H D1 facade rejects writes and performs only SELECT schema verification',async()=>{
 const sqls=[];
 const raw={prepare(sql){sqls.push(sql);assert.match(sql.trim(),/^SELECT /i);return {bind(){return this;},all:async()=>({results:[]}),first:async()=>({n:1})};},batch:async rows=>rows.map(()=>({results:[]}))};
 const db=readOnlyD1(raw);
 for(const sql of ['UPDATE tasun_rows SET deleted=1','INSERT INTO tasun_rows VALUES(1)','DELETE FROM tasun_store','DROP TABLE tasun_rows','SELECT 1; DELETE FROM tasun_rows'])assert.throws(()=>db.prepare(sql),/H_D1_READ_ONLY/);
 assert.equal(db.prepare('SELECT * FROM tasun_rows').run,undefined);
 await db.batch([db.prepare('SELECT * FROM tasun_rows')]);
 const markers=['tasun_users','tasun_auth','tasun_rows','tasun_store'].map(n=>db.prepare('CREATE TABLE IF NOT EXISTS '+n+' (id TEXT)'));
 markers.push(...['idx_tasun_rows_resource_updated','idx_tasun_rows_resource_deleted'].map(n=>db.prepare('CREATE INDEX IF NOT EXISTS '+n+' ON tasun_rows(id)')));
 assert.equal((await db.batch(markers)).length,6);
 assert.equal(sqls.filter(x=>x.includes('sqlite_master')).length,6);
 await assert.rejects(db.batch([markers[0]]),/H_D1_READ_ONLY/);
});

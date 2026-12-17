import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash,webcrypto} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import candidate from '../tasun-api/h-candidate/worker_tasun.js';
import {makeHWorker,readOnlyD1,H_SHA} from '../tasun-api/worker-h-staging.mjs';
const blobs={"worker_tasun.js":"61da0b75fdbc929e87a6b977ade46b4bf4d758c4","material-attachment-bindings-candidate.mjs":"961a4553dfb28541588e695e9b14e47a54256b27","material-attachment-merge-candidate.mjs":"ffd5fd286158cd407d47a8154d3dc8751e09988f","material-attachment-route-candidate.mjs":"301dd68790d7641aa641b8b6f3c719ef66aeb9c5","material-dropbox-candidate.mjs":"96a376f78a8335aec67fd5976efa2c2b675d987f","material-dropbox-oauth-candidate.mjs":"a7f40713a1f05c64755810320a0e3e8571134372","material-page.snapshot":"412bcfe717ce21fcf920aeaaefcd1958701a79ba","index.snapshot":"6647f2fcae83304a16138df97c6cd254e21da241"};

test('H copies exact folder-response-fix candidate blobs, not a merge of the old QA program',()=>{
 assert.equal(H_SHA,'e79ce6531f7a15d79057b09e3dafdc64738f1159');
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
  return Response.json({ok:true,enabled:true,canCreateFolder:true,canCheckFolderDeletion:false});
 }},makeQa:()=>({verifyRuntimeScope:async()=>scope,allowsRows:rows=>rows.every(r=>r.uid===uid)})});
 const call=(p,b,e=env)=>worker.fetch(req(p,b),e);
 assert.equal((await call(prefix+'capability')).status,200);
 assert.deepEqual(calls,['/api/tasun/me',prefix+'capability']);
 for(const p of [prefix+'upload','/api/tasun/merge','/api/admin/auth/table','/api/tasun/release-version'])assert.equal((await call(p)).status,503);
 assert.equal((await call(prefix+'create-folder')).status,503);
 assert.equal((await call(prefix+'delete-folder-check')).status,503);
 assert.equal((await (await call(prefix+'capability',{uid:'other'})).json()).error,'H_QA_ROW_DENIED');
 user='other';assert.equal((await (await call(prefix+'capability')).json()).error,'H_QA_ACTOR_DENIED');
 user=actor;role='admin';assert.equal((await call(prefix+'capability')).status,403);
 role='write';scope=false;assert.equal((await (await call(prefix+'capability')).json()).error,'H_QA_SCOPE_UNCONFIRMED');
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


// Use the real #206 Worker and real QA guard, not injected /me responses.
// All rows, password and OAuth responses are synthetic; no external service calls.
test('H actual signed login and exact candidate capability/folder reads preserve all QA restrictions',async t=>{
 if(!globalThis.crypto)globalThis.crypto=webcrypto;
 const db=new DatabaseSync(':memory:');const fetchOriginal=globalThis.fetch;
 t.after(()=>{globalThis.fetch=fetchOriginal;db.close();});
 db.exec('CREATE TABLE tasun_users(username TEXT PRIMARY KEY,pass_hash TEXT,role TEXT,enabled INTEGER,createdAt INTEGER DEFAULT 0,updatedAt INTEGER DEFAULT 0);CREATE TABLE tasun_auth(username TEXT PRIMARY KEY,role TEXT,btn1 INTEGER DEFAULT 0,btn2 INTEGER DEFAULT 0,btn3 INTEGER DEFAULT 0,btn4 INTEGER DEFAULT 0,btn5 INTEGER DEFAULT 0,updatedAt INTEGER DEFAULT 0);CREATE TABLE tasun_rows(resourceKey TEXT,uid TEXT,data TEXT,deleted INTEGER,updatedAt INTEGER,rev INTEGER,PRIMARY KEY(resourceKey,uid));CREATE TABLE tasun_store(id TEXT PRIMARY KEY,json TEXT,updatedAt TEXT,rev TEXT);CREATE INDEX idx_tasun_rows_resource_updated ON tasun_rows(resourceKey,updatedAt);CREATE INDEX idx_tasun_rows_resource_deleted ON tasun_rows(resourceKey,deleted)');
 const password='synthetic-test-password',hash=createHash('sha256').update(password).digest('hex');
 const grants={users:{}};
 for(const [name,role] of [[actor,'write'],['fixture-admin','admin'],['fixture-other-admin','admin']]){
  db.prepare('INSERT INTO tasun_users(username,pass_hash,role,enabled) VALUES(?,?,?,1)').run(name,hash,role);
  db.prepare('INSERT INTO tasun_auth(username,role) VALUES(?,?)').run(name,role);
  grants.users[name]={'汐東文件管理表.html':{xidong_material_inspection_control:true}};
 }
 db.prepare('INSERT INTO tasun_store(id,json) VALUES(?,?)').run('auth-table:permMatrix',JSON.stringify(grants));
 db.prepare('INSERT INTO tasun_rows VALUES(?,?,?,?,?,?)').run('sxdh-material-inspection-control',uid,JSON.stringify({uid,pk:uid,'項次':7,'抽查紀錄表編號':'QA-20261210-01','抽查項目':'test','附件':''}),0,100,100);
 const sqls=[],provider=[];
 const DB={prepare(sql){sqls.push(sql);assert.match(sql.trim(),/^SELECT\s/i);const stmt=args=>({bind:(...next)=>stmt(next),first:async()=>db.prepare(sql).get(...args)??null,all:async()=>({results:db.prepare(sql).all(...args)})});return stmt([]);},batch:async ss=>Promise.all(ss.map(s=>s.all()))};
 const live={...env,DB,AUTH_SECRET:'synthetic-auth-secret-for-h-fixture-only',CORS_ALLOW_ORIGINS:origin};
 const root='/Tasun-C-QA/材料',child=root.toLowerCase()+'/fixture';
 const jParent=root.toLowerCase()+'/qa-folder-20261214',created=new Set();
 globalThis.fetch=async(input,init)=>{
  const u=new URL(input);provider.push(u.pathname);
  if(u.pathname==='/oauth2/token'){assert.equal(new URLSearchParams(init.body).get('refresh_token'),'staging-fixture-refresh');return Response.json({access_token:'fixture-access',token_type:'bearer',expires_in:3600});}
  assert.equal(u.origin,'https://api.dropboxapi.com');const body=JSON.parse(init.body);
  if(u.pathname==='/2/files/get_metadata')return Response.json({'.tag':'folder',path_lower:body.path.toLowerCase(),name:body.path.split('/').at(-1),...(created.has(body.path)?{id:'id:'+body.path.split('/').at(-1)}:{})});
  if(u.pathname==='/2/files/list_folder')return Response.json({entries:body.path===root.toLowerCase()?[{'.tag':'folder',path_lower:child,name:'fixture'}]:[...created].filter(p=>p.startsWith(body.path+'/')).map(p=>({'.tag':'folder',path_lower:p,name:p.split('/').at(-1)})),has_more:false});
  if(u.pathname==='/2/files/create_folder_v2'){
   assert.equal(body.autorename,false);assert.ok([jParent+'/qa-j-admin-20261215',jParent+'/qa-j-write-20261215'].includes(body.path));
   if(created.has(body.path))return Response.json({error:{'.tag':'path'}},{status:409});
   created.add(body.path);return Response.json({metadata:{id:'id:'+body.path.split('/').at(-1),path_lower:body.path,name:body.path.split('/').at(-1)}});
  }
  throw Error('Unexpected provider endpoint');
 };
 const h=makeHWorker();
 const call=async(path,body,token,expected=200,worker=h,mapped=live)=>{
  const headers={Origin:origin,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})};
  const r=await worker.fetch(new Request(host+path,{method:'POST',headers,body:JSON.stringify(body)}),mapped);
  const data=await r.json();assert.equal(r.status,expected,path+' '+JSON.stringify(data));return data;
 };
 const write=(await call('/api/tasun/login',{username:actor,password})).token;
 const admin=(await call('/api/tasun/login',{username:'fixture-admin',password})).token;
 const otherAdmin=(await call('/api/tasun/login',{username:'fixture-other-admin',password})).token;
 assert.ok(write&&admin&&otherAdmin);
 assert.equal((await call(prefix+'capability',{uid},write)).canCreateFolder,true);
 assert.equal((await call(prefix+'capability',{uid},admin,403)).error,'H_QA_ACTOR_DENIED');
 assert.equal((await call(prefix+'capability',{uid},null,401)).error,'H_SIGNED_SESSION_REQUIRED');
 assert.equal((await call(prefix+'capability',{uid:'wrong'},write,403)).error,'H_QA_ROW_DENIED');
 const folders=await call(prefix+'folders',{uid},write);assert.equal(folders.path,root.toLowerCase());assert.equal(folders.folders[0].path,child);
 assert.equal((await call(prefix+'folders',{uid,path:child},write)).path,child);
 assert.equal((await call(prefix+'folders',{uid,path:'/Tasun-C-QA'},write,400)).error,'FOLDER_FORBIDDEN');
 const n=provider.length;
 for(const op of ['create-folder','delete-folder','delete-folder-check','upload'])assert.equal((await call(prefix+op,{uid,path:child},write,503)).error,'H_READ_ONLY');
 assert.equal(provider.length,n);
 // Explicit H Admin opt-in is independent of the legacy Write allowlist.
 const adminEnv={...live,TASUN_H_READONLY_ADMIN_USER:'fixture-admin'};
 const adminCall=(op,body={uid},status=200,token=admin,e=adminEnv)=>call(prefix+op,body,token,status,h,e);
 const cap=await adminCall('capability');assert.equal(cap.canCreateFolder,true);assert.equal(cap.canCheckFolderDeletion,true);
 assert.equal((await adminCall('folders')).path,root.toLowerCase());
 assert.equal((await adminCall('folders',{uid,path:child})).path,child);
 assert.equal((await adminCall('folders',{uid,path:'/Tasun-C-QA'},400)).error,'FOLDER_FORBIDDEN');
 assert.equal((await adminCall('capability',{uid:'wrong'},403)).error,'H_QA_ROW_DENIED');
 assert.equal((await adminCall('capability',{uid},403,otherAdmin)).error,'H_QA_ACTOR_DENIED');
 const beforeBlocked=provider.length;
 for(const op of ['create-folder','delete-folder','delete-folder-check','upload','status','verify'])assert.equal((await adminCall(op,{uid,path:child},503)).error,'H_READ_ONLY');
 assert.equal(provider.length,beforeBlocked);
 // J uses the actual candidate Worker, synthetic signed accounts and fake Dropbox.
 const jEnv={...adminEnv,TASUN_H_J_CREATE_ENABLED:'1'};
 const jCall=(op,body,token,status=200,e=jEnv)=>call(prefix+op,body,token,status,h,e);
 const adminBody={uid,path:jParent,name:'qa-j-admin-20261215'},writeBody={uid,path:jParent,name:'qa-j-write-20261215'};
 // K closure: both exact former J requests are denied with the deployed config
 // switch off; even previously valid signed sessions cannot reach Dropbox.
 const kEnv={...jEnv,TASUN_H_J_CREATE_ENABLED:'0'};
 const beforeK=provider.length;
 assert.equal((await jCall('create-folder',adminBody,admin,503,kEnv)).error,'H_READ_ONLY');
 assert.equal((await jCall('create-folder',writeBody,write,503,kEnv)).error,'H_READ_ONLY');
 assert.equal(provider.length,beforeK);
 assert.equal((await jCall('folders',{uid,path:jParent},admin,200,kEnv)).path,jParent);
 assert.equal((await jCall('folders',{uid,path:jParent},write,200,kEnv)).path,jParent);
 // Inspection-only diagnostic on the actual signed H Worker. Existing material
 // grants alone never authorize it, and no write endpoint can be reached.
 const diag='/api/tasun/inspection/oauth-diagnostic';
 const diagEnv={...kEnv,TASUN_INSPECTION_OAUTH_DIAGNOSTIC_ENABLED:'1',TASUN_INSPECTION_ATTACHMENT_ENABLED:'0',TASUN_INSPECTION_ATTACHMENT_POLICY:'explicit-page-grant-v1',TASUN_INSPECTION_ATTACHMENT_ORIGIN:origin,TASUN_INSPECTION_ATTACHMENT_ADMIN_ROOT:'/fixture-construction',TASUN_INSPECTION_ATTACHMENT_WRITE_ROOT:'/fixture-construction'};
 const diagnose=async(e=diagEnv,token=admin,o=origin,body=undefined)=>{
  const headers={Origin:o,...(token?{Authorization:'Bearer '+token}:{})};
  return h.fetch(new Request(host+diag,{method:'POST',headers,body}),e);
 };
 const beforeDiagnostic=provider.length;
 assert.equal((await diagnose({...diagEnv,TASUN_INSPECTION_OAUTH_DIAGNOSTIC_ENABLED:'0'})).status,503);
 assert.equal((await diagnose({...diagEnv,TASUN_INSPECTION_ATTACHMENT_ENABLED:'1'})).status,503);
 assert.equal((await diagnose(diagEnv,otherAdmin)).status,403);
 assert.equal((await diagnose(diagEnv,write)).status,403);
 assert.equal((await diagnose(diagEnv,null)).status,401);
 assert.equal((await diagnose(diagEnv,admin,'https://other.example')).status,403);
 assert.equal((await diagnose(diagEnv,admin,origin,'{}')).status,400);
 assert.equal((await diagnose()).status,403);
 assert.equal(provider.length,beforeDiagnostic);
 grants.users['fixture-admin']['汐東文件管理表.html'].xidong_inspection_control=true;
 db.prepare('UPDATE tasun_store SET json=? WHERE id=?').run(JSON.stringify(grants),'auth-table:permMatrix');
 const diagnostic=await diagnose();assert.equal(diagnostic.status,200);
 const diagnosticBody=await diagnostic.json();assert.equal(diagnosticBody.directoryRead,'PASS');assert.equal(diagnosticBody.sharingPolicy,'NOT_CHECKED');
 assert.deepEqual(provider.slice(beforeDiagnostic),['/oauth2/token','/2/files/get_metadata','/2/files/list_folder']);
 assert.ok(!JSON.stringify(diagnosticBody).includes('fixture-construction'));
 delete grants.users['fixture-admin']['汐東文件管理表.html'].xidong_inspection_control;
 db.prepare('UPDATE tasun_store SET json=? WHERE id=?').run(JSON.stringify(grants),'auth-table:permMatrix');
 const beforeJ=provider.length;
 for(const [body,token] of [[adminBody,write],[writeBody,admin],[{...adminBody,path:root},admin],[{...adminBody,path:'/outside'},admin],[{...adminBody,path:jParent+'/nested'},admin],[{...adminBody,name:'arbitrary'},admin],[{...adminBody,name:'../x'},admin]])assert.equal((await jCall('create-folder',body,token,403)).error,'J_TEST_FOLDER_ONLY');
 assert.equal((await jCall('create-folder',adminBody,otherAdmin,403)).error,'H_QA_ACTOR_DENIED');
 assert.equal((await jCall('create-folder',adminBody,null,401)).error,'H_SIGNED_SESSION_REQUIRED');
 assert.equal((await jCall('create-folder',{...adminBody,uid:'wrong'},admin,403)).error,'H_QA_ROW_DENIED');
 assert.equal(provider.length,beforeJ);
 assert.equal((await jCall('create-folder',adminBody,admin)).path,jParent+'/qa-j-admin-20261215');
 assert.equal((await jCall('create-folder',writeBody,write)).path,jParent+'/qa-j-write-20261215');
 assert.equal((await jCall('folders',{uid,path:jParent},admin)).folders.length,2);
 assert.equal((await jCall('folders',{uid,path:jParent},write)).folders.length,2);
 assert.equal((await jCall('create-folder',adminBody,admin,400)).ok,false);
 assert.equal(created.size,2);
 assert.equal(provider.filter(p=>p==='/2/files/create_folder_v2').length,3);
 const afterJ=provider.length;
 for(const token of [admin,write])for(const op of ['upload','delete-folder','delete-folder-check'])assert.equal((await jCall(op,adminBody,token,503)).error,'H_READ_ONLY');
 assert.equal(provider.length,afterJ);
 assert.equal((await call('/api/tasun/merge',{resourceKey:'sxdh-material-inspection-control'},admin,503,h,jEnv)).error,'H_READ_ONLY');
 for(const name of ['fixture-admin,fixture-other-admin',actor,' fixture-admin'])assert.equal((await adminCall('capability',{uid},403,admin,{...live,TASUN_H_READONLY_ADMIN_USER:name})).error,'H_QA_ACTOR_DENIED');
 db.prepare("UPDATE tasun_rows SET deleted=1 WHERE uid=?").run(uid);
 assert.equal((await adminCall('capability',{uid},403)).error,'H_QA_SCOPE_UNCONFIRMED');
 db.prepare("UPDATE tasun_rows SET deleted=0 WHERE uid=?").run(uid);
 const originalMatrix=JSON.stringify(grants);grants.users['fixture-admin']['汐東文件管理表.html'].xidong_material_inspection_control=false;
 db.prepare('UPDATE tasun_store SET json=? WHERE id=?').run(JSON.stringify(grants),'auth-table:permMatrix');
 assert.equal((await adminCall('capability',{uid},403)).error,'FORBIDDEN');
 db.prepare('UPDATE tasun_store SET json=? WHERE id=?').run(originalMatrix,'auth-table:permMatrix');
 db.prepare("UPDATE tasun_auth SET role='write' WHERE username='fixture-admin'").run();
 assert.equal((await adminCall('capability',{uid},403)).error,'H_QA_ACTOR_DENIED');
 db.prepare("UPDATE tasun_auth SET role='admin' WHERE username='fixture-admin'").run();
 // Admin candidate succeeds against the in-memory fixture; default H stays closed.
 const mapped={...live,DB:readOnlyD1(DB),TASUN_MATERIAL_ATTACHMENT_POLICY:'explicit-page-grant-v1',TASUN_MATERIAL_ATTACHMENT_ADMIN_ROOT:root,TASUN_MATERIAL_ATTACHMENT_WRITE_ROOT:root,TASUN_MATERIAL_ATTACHMENT_MAX_BYTES:'52428800',TASUN_MATERIAL_ATTACHMENT_MAX_REQUEST_BYTES:'8388608',TASUN_MATERIAL_ATTACHMENT_EXTENSIONS:'*',TASUN_MATERIAL_DROPBOX_APP_KEY:'fixture-key',TASUN_MATERIAL_DROPBOX_APP_SECRET:'fixture-secret',TASUN_MATERIAL_DROPBOX_REFRESH_TOKEN:'staging-fixture-refresh'};
 const ac=await call(prefix+'capability',{uid},admin,200,candidate,mapped);assert.equal(ac.canCreateFolder,true);assert.equal(ac.canCheckFolderDeletion,true);
 assert.equal((await call(prefix+'folders',{uid},admin,200,candidate,mapped)).path,root.toLowerCase());
 assert.equal(db.prepare('SELECT COUNT(*) AS n FROM tasun_rows').get().n,1);
 assert.ok(sqls.every(s=>/^SELECT\s/i.test(s.trim())));
});

// The approved live selection is configuration only; fixture identities remain synthetic.
test('H deployment pins only the designated Admin and retains the original write and row scope',()=>{
 const config=readFileSync(new URL('../tasun-api/wrangler.staging.toml',import.meta.url),'utf8');
 assert.match(config,/^name = "tasun-worker-staging"$/m);
 assert.match(config,/^main = "worker-h-staging.mjs"$/m);
 assert.match(config,/^TASUN_H_READONLY_ADMIN_USER = "alex"$/m);
 assert.match(config,/^TASUN_H_J_CREATE_ENABLED = "0"$/m);
 assert.equal((config.match(/^TASUN_H_READONLY_ADMIN_USER\s*=/gm)||[]).length,1);
 assert.match(config,/^TASUN_MATERIAL_QA_USERS = "g3_crosspc_qa_write_261109"$/m);
 assert.match(config,/^TASUN_MATERIAL_QA_ROW_UIDS = "ic-mxhqylby-ev2w7g1d"$/m);
 assert.match(config,/^TASUN_ALLOW_BROWSER_SESSION_BRIDGE = "0"$/m);
});

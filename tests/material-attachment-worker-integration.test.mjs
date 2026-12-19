import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createHash,webcrypto} from 'node:crypto';
import worker from '../tasun-api/worker_tasun.js';

if (!globalThis.crypto) globalThis.crypto=webcrypto;

// Actual candidate Worker, actual SQL transactions, synthetic accounts and
// intercepted provider transport. No Cloudflare/Dropbox requests or credentials.
test('candidate Worker integrates signed login, role roots, restricted upload, guarded merge, independent readback and ordinary edits',async t=>{
 // Freeze the incident-relative clock so the old signed token remains unexpired
 // even when this regression is run months later.
 const cutoff=Date.parse('2026-12-15T20:45:00+08:00');
 const realNow=Date.now, started=realNow();
 let loginTime, useIncidentClock=true;
 t.mock.method(Date,'now',()=>useIncidentClock?(loginTime??(cutoff+60000+realNow()-started)):realNow());
 const sqlite=new DatabaseSync(':memory:');
 const originalFetch=globalThis.fetch;
 t.after(()=>{globalThis.fetch=originalFetch;sqlite.close();});
 const DB={
  prepare(sql){
   function statement(args){
    return {bind:(...next)=>statement(next),all:async()=>({results:sqlite.prepare(sql).all(...args)}),
     first:async()=>sqlite.prepare(sql).get(...args)??null,
     run:()=>{const r=sqlite.prepare(sql).run(...args);return {success:true,meta:{changes:Number(r.changes)}};}};
   }
   return statement([]);
  },
  async batch(statements){
   sqlite.exec('BEGIN');
   try{const results=statements.map(s=>s.run());sqlite.exec('COMMIT');return results;}
   catch(e){sqlite.exec('ROLLBACK');throw e;}
  }
 };
 const origin='https://fixture.invalid', api='https://worker.fixture.invalid';
 const root='/fixture/material/write', adminRoot='/fixture/material', uid='fixture-row', resourceKey='sxdh-material-inspection-control';
 const filename='fictional.pdf', linkUrl='https://www.dropbox.com/scl/fi/fixture/fictional.pdf?rlkey=synthetic';
 const env={DB,AUTH_SECRET:'synthetic-auth-test-only-not-a-deployment-secret',CORS_ALLOW_ORIGINS:origin,TASUN_ALLOW_BROWSER_SESSION_BRIDGE:'1',
 TASUN_MATERIAL_ATTACHMENT_ENABLED:'1',TASUN_MATERIAL_ATTACHMENT_POLICY:'explicit-page-grant-v1',TASUN_MATERIAL_ATTACHMENT_ORIGIN:origin,
 TASUN_MATERIAL_ATTACHMENT_MAX_BYTES:'52428800',TASUN_MATERIAL_ATTACHMENT_MAX_REQUEST_BYTES:'8388608',TASUN_MATERIAL_ATTACHMENT_EXTENSIONS:'*',
 TASUN_MATERIAL_ATTACHMENT_ADMIN_ROOT:adminRoot,TASUN_MATERIAL_ATTACHMENT_WRITE_ROOT:root,
 TASUN_MATERIAL_DROPBOX_APP_KEY:'fixture-key',TASUN_MATERIAL_DROPBOX_APP_SECRET:'fixture-secret',TASUN_MATERIAL_DROPBOX_REFRESH_TOKEN:'fixture-refresh'};
 let uploaded=false,shared=false,oauthFailure=null,directoryFailure=false;
 const calls=[];
 const folder=p=>({'.tag':'folder',path_lower:p,name:p.split('/').pop()});
 const file={'.tag':'file',id:'id:fixture-file',path_lower:root+'/'+filename,name:filename,size:2};
 const link={...file,url:linkUrl,link_permissions:{effective_audience:{'.tag':'no_one'},resolved_visibility:{'.tag':'no_one'}}};
 globalThis.fetch=async (input,init)=>{
  const u=new URL(input);calls.push(u.pathname);
  assert.equal(init.redirect,'manual');
  if(u.href==='https://api.dropboxapi.com/oauth2/token'){
   const body=new URLSearchParams(init.body);
   assert.equal(body.get('grant_type'),'refresh_token');assert.equal(body.get('refresh_token'),'fixture-refresh');
   if(oauthFailure)return Response.json({error:oauthFailure,error_description:'fixture-secret fixture-refresh'},{status:400});
   return Response.json({access_token:'fixture-access',token_type:'bearer',expires_in:3600});
  }
  assert.equal(init.headers.Authorization,'Bearer fixture-access');
  if(u.href==='https://content.dropboxapi.com/2/files/upload'){
   assert.equal(uploaded,false);const arg=JSON.parse(init.headers['Dropbox-API-Arg']);
   assert.deepEqual(arg,{path:file.path_lower,mode:'add',autorename:false,mute:true,strict_conflict:true});
   assert.deepEqual([...init.body],[65,66]);uploaded=true;return Response.json(file);
  }
  assert.equal(u.origin,'https://api.dropboxapi.com');
  const body=JSON.parse(init.body);
  switch(u.pathname){
   case '/2/files/get_metadata':
    if(body.path===adminRoot||body.path===root)return Response.json(folder(body.path));
    assert.equal(body.path,file.path_lower);assert.ok(uploaded);return Response.json(file);
   case '/2/files/list_folder':
    if(directoryFailure)return Response.json({error:{'.tag':'missing_scope'},error_summary:'fixture-secret fixture-refresh'},{status:403});
    assert.ok([adminRoot,root].includes(body.path));
    return Response.json({entries:body.path===adminRoot?[folder(root)]:[],has_more:false});
   case '/2/files/create_folder_v2':
    assert.ok([root+'/new',root+'/write-new'].includes(body.path));assert.equal(body.autorename,false);return Response.json({metadata:folder(body.path)});
   case '/2/sharing/create_shared_link_with_settings':
    assert.ok(uploaded);assert.equal(body.path,file.id);assert.equal(body.settings.audience['.tag'],'no_one');shared=true;return Response.json(link);
   case '/2/sharing/get_shared_link_metadata':
    assert.ok(shared);assert.equal(body.url,linkUrl);return Response.json(link);
   default:throw Error('Unexpected synthetic provider endpoint');
  }
 };
 const request=(route,body,token,o=origin)=>new Request(api+route,{method:'POST',headers:{Origin:o,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});
 async function call(route,body,token,status=200,o=origin){
  const res=await worker.fetch(request(route,body,token,o),env);const json=await res.json();
  assert.equal(res.status,status,route+': '+JSON.stringify(json));return json;
 }
 const prefix='/api/tasun/material/attachment/';
 // First unauthenticated request initializes only the in-memory schema.
 await call('/api/tasun/login',{},null,400);
 const password='fictional-password',hash=createHash('sha256').update(password).digest('hex');
 const grants={users:{}};
 for(const [name,role,grant] of [['admin-fixture','admin',true],['write-fixture','write',true],['read-fixture','read',true],['denied-fixture','write',false],['admin-no-grant','admin',false]]){
  sqlite.prepare('INSERT INTO tasun_users(username,pass_hash,role,enabled) VALUES(?,?,?,1)').run(name,hash,role);
  sqlite.prepare('INSERT INTO tasun_auth(username,role) VALUES(?,?)').run(name,role);
  grants.users[name]={'汐東文件管理表.html':{xidong_material_inspection_control:grant}};
 }
 sqlite.prepare('INSERT INTO tasun_store(id,json) VALUES(?,?)').run('auth-table:permMatrix',JSON.stringify(grants));
 sqlite.prepare('INSERT INTO tasun_rows(resourceKey,uid,data,updatedAt,rev,deleted) VALUES(?,?,?,?,?,0)').run(resourceKey,uid,JSON.stringify({uid,'項次':1,'附件':'','抽查項目':'fictional'}),100,100);
 const login=async username=>(await call('/api/tasun/login',{username,password})).token;
 const loginAt=async at=>{loginTime=at;try{return await login('admin-fixture');}finally{loginTime=undefined;}};
 const oldAdmin=await loginAt(cutoff-1), boundaryAdmin=await loginAt(cutoff), futureAdmin=await loginAt(cutoff+2*60*60*1000);
 let admin=await login('admin-fixture'),write=await login('write-fixture'),read=await login('read-fixture'),denied=await login('denied-fixture'),deniedAdmin=await login('admin-no-grant');
 // Diagnostic route is independent, disabled by default, and never initializes
 // schema or writes D1. Existing signed Admin + explicit grant are required.
 const diag='/api/tasun/material/oauth-diagnostic';
 const diagnostic=async (token,status=200,opts={})=>{
  const headers={Origin:opts.origin||origin,...(token?{Authorization:'Bearer '+token}:{}),...opts.headers};
  const res=await worker.fetch(new Request(api+diag+(opts.query||''),{method:opts.method||'POST',headers,...(opts.body===undefined?{}:{body:opts.body,duplex:'half'})}),env);
  assert.equal(res.status,status);assert.equal(res.headers.get('cache-control'),'no-store');return res.json();
 };
 const beforeDiag=sqlite.prepare('SELECT total_changes() AS n').get().n;
 const diagnosticDb=env.DB;
 env.DB={prepare(sql){assert.match(sql,/^\s*SELECT\b/i);return diagnosticDb.prepare(sql);}};
 await diagnostic(admin,503);
 env.TASUN_MATERIAL_OAUTH_DIAGNOSTIC_ENABLED='1';
 await diagnostic(admin,503); // attachment still enabled
 env.TASUN_MATERIAL_ATTACHMENT_ENABLED='0';
 await diagnostic(null,401);
 const freshRequired={ok:false,error:'DIAGNOSTIC_FRESH_LOGIN_REQUIRED'};
 assert.deepEqual(await diagnostic(oldAdmin,403),freshRequired);
 assert.deepEqual(await diagnostic(null,403,{headers:{Cookie:'tasun_session_v4='+oldAdmin}}),freshRequired);
 assert.deepEqual(await diagnostic(oldAdmin,403,{headers:{Cookie:'tasun_session_v4='+admin}}),freshRequired);
 assert.deepEqual(await diagnostic(futureAdmin,403),freshRequired);
 await diagnostic(admin.slice(0,-1)+(admin.endsWith('A')?'B':'A'),401);
 assert.equal(calls.length,0);
 await diagnostic(write,403);await diagnostic(read,403);await diagnostic(deniedAdmin,403);
 await diagnostic(null,401,{headers:{'x-tasun-session-bridge':'1','x-tasun-user':'admin-fixture','x-tasun-role':'admin'}});
 await diagnostic(admin,403,{origin:'https://untrusted.invalid'});
 const emptyStream=()=>new ReadableStream({start(c){c.close();}});
 const byteStream=()=>new ReadableStream({start(c){c.enqueue(new Uint8Array(0));c.enqueue(new Uint8Array([1]));c.close();}});
 await diagnostic(admin,400,{body:'{}'});await diagnostic(admin,400,{query:'?path=/other'});
 await diagnostic(admin,400,{body:' '});
 await diagnostic(admin,400,{body:byteStream(),headers:{'content-length':'0'}});
 await diagnostic(admin,400,{body:emptyStream(),headers:{'content-length':'1'}});
 await diagnostic(admin,400,{body:new ReadableStream({start(c){for(let i=0;i<40;i++)c.enqueue(new Uint8Array(0));c.close();}})});
 await diagnostic(admin,400,{body:new ReadableStream({start(){}})});
 await diagnostic(write,403,{body:emptyStream()});
 await diagnostic(deniedAdmin,403,{body:emptyStream()});
 await diagnostic(null,401,{body:emptyStream()});
 await diagnostic(admin,405,{method:'GET'});
 const savedRefresh=env.TASUN_MATERIAL_DROPBOX_REFRESH_TOKEN;
 delete env.TASUN_MATERIAL_DROPBOX_REFRESH_TOKEN;
 assert.deepEqual(await diagnostic(admin,400),{ok:false,error:'DROPBOX_OAUTH_UNCONFIGURED',stage:'configuration'});
 env.TASUN_MATERIAL_DROPBOX_REFRESH_TOKEN=savedRefresh;
 assert.equal(calls.length,0);
 oauthFailure='invalid_client';
 assert.deepEqual(await diagnostic(admin,400),{ok:false,error:'DROPBOX_OAUTH_CLIENT_REJECTED',stage:'token_exchange'});
 assert.deepEqual(calls.splice(0),['/oauth2/token']);
 oauthFailure=null;
 const expectedDiagnostic={ok:true,configuration:'PASS',tokenExchange:'PASS',directoryRead:'PASS',readOnly:true};
 for(const opts of [{},{body:''},{headers:{'content-length':'0'}},{body:emptyStream()},{body:emptyStream(),headers:{'content-length':'0'}},{body:new ReadableStream({start(c){c.enqueue(new Uint8Array(0));c.close();}})}]){
  assert.deepEqual(await diagnostic(admin,200,opts),expectedDiagnostic);
  assert.deepEqual(calls.splice(0),['/oauth2/token','/2/files/get_metadata','/2/files/list_folder']);
 }
 for(const [token,opts] of [[boundaryAdmin,{}],[null,{headers:{Cookie:'tasun_session_v4='+admin}}]]){
  assert.deepEqual(await diagnostic(token,200,opts),expectedDiagnostic);
  assert.deepEqual(calls.splice(0),['/oauth2/token','/2/files/get_metadata','/2/files/list_folder']);
 }
 directoryFailure=true;
 assert.deepEqual(await diagnostic(admin,400),{ok:false,error:'DROPBOX_SCOPE_MISSING',stage:'directory_read'});
 assert.deepEqual(calls.splice(0),['/oauth2/token','/2/files/get_metadata','/2/files/list_folder']);
 directoryFailure=false;
 env.DB=diagnosticDb;
 for(const op of ['folders','create-folder','upload','verify','delete-folder-check'])await call(prefix+op,{uid},admin,503);
 assert.equal(calls.length,0);assert.equal(sqlite.prepare('SELECT total_changes() AS n').get().n,beforeDiag);
 delete env.TASUN_MATERIAL_OAUTH_DIAGNOSTIC_ENABLED;
 env.TASUN_MATERIAL_ATTACHMENT_ENABLED='1';
 // Incident cutoff applies only to diagnostics; an otherwise valid old session
 // still follows existing ordinary authorization, unchanged.
 assert.equal((await call('/api/tasun/read',{resourceKey},oldAdmin)).rows[0].uid,uid);
 // The real SQLite transaction clock is not mocked by Date.now. After the
 // incident-relative diagnostic checks, obtain new synthetic sessions using
 // the actual clock so the unchanged SQL expiry guard is exercised correctly.
 useIncidentClock=false;
 [admin,write,read,denied,deniedAdmin]=await Promise.all(['admin-fixture','write-fixture','read-fixture','denied-fixture','admin-no-grant'].map(login));
 assert.equal((await call(prefix+'capability',{uid},admin)).canCreateFolder,true);
 assert.equal((await call(prefix+'capability',{uid},write)).canCreateFolder,true);
 assert.equal((await call(prefix+'capability',{uid},write)).canCheckFolderDeletion,false);
 assert.equal((await call(prefix+'capability',{uid},admin)).canCheckFolderDeletion,true);
 await call(prefix+'capability',{uid},read,403);
 await call(prefix+'capability',{uid},denied,403);
 await call(prefix+'capability',{uid},null,401);
 await call(prefix+'capability',{uid:'absent'},write,403);
 // Wrong-origin bindings are absent, so fail closed before provider access.
 await call(prefix+'capability',{uid},write,503,'https://untrusted.invalid');
 assert.equal(calls.length,0);
 assert.equal((await call(prefix+'folders',{uid,path:adminRoot},write,400)).error,'FOLDER_FORBIDDEN');
 assert.equal(calls.length,0);
 // Real Worker route must expose only a fixed diagnostic to authorized editors.
 oauthFailure='invalid_client';
 const beforeOAuthFailure=calls.length;
 assert.deepEqual(await call(prefix+'folders',{uid},admin,400),{ok:false,error:'DROPBOX_OAUTH_CLIENT_REJECTED'});
 assert.deepEqual(await call(prefix+'folders',{uid},write,400),{ok:false,error:'DROPBOX_OAUTH_CLIENT_REJECTED'});
 await call(prefix+'folders',{uid},denied,403);
 assert.deepEqual(calls.slice(beforeOAuthFailure),['/oauth2/token','/oauth2/token']);
 assert.equal(JSON.parse(sqlite.prepare('SELECT data FROM tasun_rows WHERE uid=?').get(uid).data)['附件'],'');
 oauthFailure=null;
 assert.equal((await call(prefix+'folders',{uid,path:adminRoot},admin)).root,adminRoot);
 assert.equal((await call(prefix+'folders',{uid},write)).root,root);
 const folderRequest={uid,path:root,name:'new',role:'admin'},beforeFolderCalls=calls.length;
 await call(prefix+'delete-folder-check',{uid,path:root+'/new',role:'admin'},write,403);
 await call(prefix+'create-folder',folderRequest,read,403);
 await call(prefix+'create-folder',folderRequest,denied,403);
 assert.equal(calls.length,beforeFolderCalls);
 assert.equal((await call(prefix+'create-folder',folderRequest,admin)).path,root+'/new');
 assert.equal((await call(prefix+'create-folder',{...folderRequest,name:'write-new'},write)).path,root+'/write-new');
 assert.equal(calls.filter(x=>x==='/2/files/create_folder_v2').length,2);
 const readRows=async token=>(await call('/api/tasun/read',{resourceKey},token)).rows;
 const before=(await readRows(write))[0];
 const newLink={...before,'附件':linkUrl,updatedAt:101,rev:101};
 const base={uid,updatedAt:100,rev:100,previousAttachment:'',nextAttachment:linkUrl};
 const merge=(rows,token,status=200,attachmentBase)=>call('/api/tasun/merge',{resourceKey,payload:{rows,...(attachmentBase?{attachmentBase}:{})}},token,status);
 await merge([newLink],write,409);
 assert.equal((await readRows(write))[0]['附件'],'');
 const result=await call(prefix+'upload',{uid,folder:root,name:filename,base64:'QUI='},write);
 assert.equal(result.url,linkUrl);assert.ok(uploaded&&shared);
 assert.equal((await call(prefix+'verify',{uid,folder:root,name:filename,url:linkUrl},write)).url,linkUrl);
 await merge([newLink],write,200,base);
 const saved=(await readRows(read))[0];assert.equal(saved['附件'],linkUrl);
 assert.equal((await readRows(admin))[0]['附件'],linkUrl);
 await merge([newLink],write,409,base);
 // Explicitly denied Dropbox editors retain ordinary role-based editing.
 await call(prefix+'capability',{uid},deniedAdmin,403);
 const beforeOrdinary=calls.length;
 for(const [token,role] of [[denied,'write'],[deniedAdmin,'admin']]){
  const current=(await readRows(token)).find(r=>r.uid===uid);
  const update={...current,'抽查項目':'ordinary '+role,updatedAt:current.updatedAt+1,rev:current.rev+1};
  await merge([update],token);
  const after=(await readRows(token)).find(r=>r.uid===uid);assert.equal(after['抽查項目'],'ordinary '+role);assert.equal(after['附件'],linkUrl);
  const clear={...after,'附件':'',updatedAt:after.updatedAt+1,rev:after.rev+1};
  await merge([clear],token,403,{uid,updatedAt:after.updatedAt,rev:after.rev,previousAttachment:linkUrl,nextAttachment:''});
  const replacement='https://www.dropbox.com/scl/fi/fixture/other.pdf';
  await merge([{...clear,'附件':replacement}],token,403,{uid,updatedAt:after.updatedAt,rev:after.rev,previousAttachment:linkUrl,nextAttachment:replacement});
  assert.equal((await readRows(token)).find(r=>r.uid===uid)['附件'],linkUrl);
  await call(prefix+'create-folder',{uid,path:root,name:'denied-new'},token,403);
 }
 assert.equal(calls.length,beforeOrdinary);
 await merge([{...saved,'抽查項目':'read denied',updatedAt:saved.updatedAt+1,rev:saved.rev+1}],read,403);
 // Dropbox unavailable: unchanged ordinary data must still work with same grant.
 delete env.TASUN_MATERIAL_DROPBOX_REFRESH_TOKEN;
 const priorCalls=calls.length;
 const current=(await readRows(write)).find(r=>r.uid===uid);
 await merge([{...current,'抽查項目':'ordinary edit',updatedAt:current.updatedAt+1,rev:current.rev+1}],write);
 const edited=(await readRows(write))[0];assert.equal(edited['抽查項目'],'ordinary edit');assert.equal(edited['附件'],linkUrl);
 const newUid='fixture-new';
 await merge([{uid:newUid,'附件':'','抽查項目':'ordinary new',updatedAt:edited.updatedAt+1,rev:edited.rev+1}],denied);
 const added=(await readRows(write)).find(r=>r.uid===newUid);assert.ok(added);
 await merge([{...added,deleted:true,updatedAt:added.updatedAt+1,rev:added.rev+1}],deniedAdmin);
 assert.equal((await readRows(write)).find(r=>r.uid===newUid).deleted,true);
 assert.equal(calls.length,priorCalls);
 // Legacy bridge may edit unchanged data, but not add/remove links even with a page grant.
 const bridgeBody={resourceKey,pageKey:'xidong-material-inspection-control',payload:{rows:[{...edited,'抽查項目':'bridge edit',updatedAt:edited.updatedAt+1,rev:edited.rev+1}]}};
 const bridgeCall=async body=>worker.fetch(new Request(api+'/api/tasun/merge',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','x-tasun-session-bridge':'1','x-tasun-user':'write-fixture','x-tasun-role':'write'},body:JSON.stringify(body)}),env);
 const bridgeResponse=await bridgeCall(bridgeBody);assert.equal(bridgeResponse.status,200,await bridgeResponse.text());
 const bridged=(await readRows(write)).find(r=>r.uid===uid);assert.equal(bridged['抽查項目'],'bridge edit');
 const bridgeClear={...bridged,'附件':'',updatedAt:bridged.updatedAt+1,rev:bridged.rev+1};
 const rejected=await bridgeCall({...bridgeBody,payload:{rows:[bridgeClear],attachmentBase:{uid,updatedAt:bridged.updatedAt,rev:bridged.rev,previousAttachment:linkUrl,nextAttachment:''}}});
 assert.equal(rejected.status,403);assert.equal((await readRows(write)).find(r=>r.uid===uid)['附件'],linkUrl);
 assert.equal(calls.length,priorCalls);
 // Hold blocks all new attachment operations and material merges, but reads remain.
 env.TASUN_MATERIAL_ATTACHMENT_WRITE_HOLD='1';
 await call(prefix+'folders',{uid},write,503);
 await merge([{...edited,'抽查項目':'blocked',updatedAt:edited.updatedAt+1,rev:edited.rev+1}],write,503);
 assert.equal((await readRows(write)).find(r=>r.uid===uid)['抽查項目'],'bridge edit');
 assert.equal(calls.length,priorCalls);
 // Actual Worker + SQL: reuse a historic number without changing the tombstone,
 // reject competing live owners, keep allocation monotonic and reject stale base.
 delete env.TASUN_MATERIAL_ATTACHMENT_WRITE_HOLD;
 const history=sqlite.prepare('SELECT * FROM tasun_rows WHERE resourceKey=? AND uid=?').get(resourceKey,newUid);
 const oldLive=(await readRows(admin)).find(r=>r.uid===uid);
 const historicNumber=JSON.parse(history.data)['項次'];
 const renumber={...oldLive,'項次':historicNumber,updatedAt:oldLive.updatedAt+1,rev:oldLive.rev+1};
 const itemBase={uid,updatedAt:oldLive.updatedAt,rev:oldLive.rev,previousItemNumber:oldLive['項次']};
 const itemMerge=(r,token,base,status=200)=>call('/api/tasun/merge',{resourceKey,payload:{rows:[r],itemNumberBase:base}},token,status);
 assert.equal((await itemMerge(renumber,admin,itemBase)).materialItemReuseEnabled,true);
 const moved=(await readRows(admin)).find(r=>r.uid===uid);
 assert.equal(moved['項次'],historicNumber);assert.equal(moved['附件'],linkUrl);
 assert.deepEqual(sqlite.prepare('SELECT * FROM tasun_rows WHERE resourceKey=? AND uid=?').get(resourceKey,newUid),history);
 await itemMerge(renumber,admin,itemBase,409);
 await merge([{...moved,'項次':999,updatedAt:moved.updatedAt+1,rev:moved.rev+1}],write);
 assert.equal((await readRows(admin)).find(r=>r.uid===uid)['項次'],historicNumber);
 const readOnly=(await readRows(read)).find(r=>r.uid===uid);
 await merge([{...readOnly,'項次':999,updatedAt:readOnly.updatedAt+1,rev:readOnly.rev+1}],read,403);
 const beforeOff=(await readRows(admin)).find(r=>r.uid===uid);
 env.TASUN_MATERIAL_ATTACHMENT_ENABLED='0';
 await itemMerge({...beforeOff,'項次':1,updatedAt:beforeOff.updatedAt+1,rev:beforeOff.rev+1},admin,{uid,updatedAt:beforeOff.updatedAt,rev:beforeOff.rev,previousItemNumber:beforeOff['項次']});
 assert.equal((await readRows(admin)).find(r=>r.uid===uid)['項次'],1);
 assert.deepEqual(sqlite.prepare('SELECT * FROM tasun_rows WHERE resourceKey=? AND uid=?').get(resourceKey,newUid),history);
 // Construction scope: isolated row, existing grant and signed session only.
 const inspectionKey='sxdh-inspection-control',inspectionUid='construction-only',inspectionPrefix='/api/tasun/inspection/attachment/';
 const inspectionRead=async token=>call('/api/tasun/read',{resourceKey:inspectionKey},token);
 const inspectionMerge=(rows,token,status=200,attachmentBase)=>call('/api/tasun/merge',{resourceKey:inspectionKey,payload:{rows,...(attachmentBase?{attachmentBase}:{})}},token,status);
 const constructionLegacy='https://www.dropbox.com/scl/fi/synthetic/construction.pdf';
 sqlite.prepare('INSERT INTO tasun_rows(resourceKey,uid,data,updatedAt,rev,deleted) VALUES(?,?,?,?,?,0)').run(inspectionKey,inspectionUid,JSON.stringify({uid:inspectionUid,'項次':1,'附件':constructionLegacy,'抽查項目':'construction'}),100,100);
 assert.equal((await inspectionRead(admin)).inspectionAttachmentEnabled,false);
 await call(inspectionPrefix+'capability',{uid:inspectionUid},admin,503);
 Object.assign(env,{TASUN_INSPECTION_ATTACHMENT_ENABLED:'1',TASUN_INSPECTION_ATTACHMENT_POLICY:'explicit-page-grant-v1',TASUN_INSPECTION_ATTACHMENT_ORIGIN:origin,TASUN_INSPECTION_ATTACHMENT_ADMIN_ROOT:'/fixture/construction',TASUN_INSPECTION_ATTACHMENT_WRITE_ROOT:'/fixture/construction',TASUN_INSPECTION_ATTACHMENT_MAX_BYTES:'65536',TASUN_INSPECTION_ATTACHMENT_MAX_REQUEST_BYTES:'100000',TASUN_INSPECTION_ATTACHMENT_EXTENSIONS:'pdf',TASUN_MATERIAL_DROPBOX_REFRESH_TOKEN:'fixture-refresh'});
 for(const name of ['admin-fixture','write-fixture','read-fixture'])grants.users[name]['汐東文件管理表.html'].xidong_inspection_control=true;
 sqlite.prepare('UPDATE tasun_store SET json=? WHERE id=?').run(JSON.stringify(grants),'auth-table:permMatrix');
 assert.equal((await inspectionRead(admin)).inspectionAttachmentEnabled,true);
 await call(inspectionPrefix+'capability',{uid:inspectionUid},admin);
 await call(inspectionPrefix+'capability',{uid:inspectionUid},write);
 await call(inspectionPrefix+'capability',{uid:inspectionUid},read,403);
 await call(inspectionPrefix+'capability',{uid:inspectionUid},denied,403);
 await call(inspectionPrefix+'capability',{uid},admin,403);
 const original=(await inspectionRead(admin)).rows[0];
 const changed={...original,'附件':'',updatedAt:101,rev:101};
 const constructionBase={uid:inspectionUid,updatedAt:100,rev:100,previousAttachment:constructionLegacy,nextAttachment:''};
 await inspectionMerge([changed],admin,409);
 await inspectionMerge([changed],denied,403,constructionBase);
 await inspectionMerge([changed],read,403,constructionBase);
 await inspectionMerge([changed],admin,200,constructionBase);
 assert.equal((await inspectionRead(admin)).rows[0]['附件'],'');
 await inspectionMerge([changed],admin,409,constructionBase);
 const constructionCurrent=(await inspectionRead(admin)).rows[0];
 await inspectionMerge([{...constructionCurrent,'抽查項目':'ordinary construction edit',updatedAt:constructionCurrent.updatedAt+1,rev:constructionCurrent.rev+1}],denied);
 const ordinaryConstruction=(await inspectionRead(admin)).rows[0];assert.equal(ordinaryConstruction['抽查項目'],'ordinary construction edit');
 assert.equal((await readRows(admin)).find(r=>r.uid===uid)['附件'],linkUrl);
 env.TASUN_INSPECTION_ATTACHMENT_WRITE_HOLD='1';
 await call(inspectionPrefix+'capability',{uid:inspectionUid},admin,503);
 await inspectionMerge([{...ordinaryConstruction,'抽查項目':'blocked',updatedAt:ordinaryConstruction.updatedAt+1,rev:ordinaryConstruction.rev+1}],admin,503);
 assert.equal((await inspectionRead(admin)).rows[0]['抽查項目'],'ordinary construction edit');
 assert.equal((await inspectionRead(admin)).inspectionAttachmentWriteHold,true);
 assert.equal(calls.length,priorCalls);

 // Positive construction upload, independent readback, and cross-root denial.
 // Keep the existing material row untouched; all provider calls are synthetic.
 delete env.TASUN_INSPECTION_ATTACHMENT_WRITE_HOLD;
 const constructionRoot='/fixture/construction',child=constructionRoot+'/qa';
 const constructionName='inspection-fixture.pdf';
 const constructionFile={'.tag':'file',id:'id:construction-file',path_lower:child+'/'+constructionName,name:constructionName,size:2};
 const constructionUrl='https://www.dropbox.com/scl/fi/construction-fixture/inspection-fixture.pdf?rlkey=synthetic';
 const constructionLink={...constructionFile,url:constructionUrl,link_permissions:{effective_audience:{'.tag':'no_one'},resolved_visibility:{'.tag':'no_one'}}};
 const providerCalls=[];let madeChild=false,uploadedConstruction=false,sharedConstruction=false;
 globalThis.fetch=async(input,init)=>{
  const u=new URL(input);providerCalls.push(u.pathname);assert.equal(init.redirect,'manual');
  if(u.href==='https://api.dropboxapi.com/oauth2/token'){
   const params=new URLSearchParams(init.body);assert.equal(params.get('refresh_token'),'fixture-refresh');
   return Response.json({access_token:'fixture-access',token_type:'bearer',expires_in:3600});
  }
  assert.equal(init.headers.Authorization,'Bearer fixture-access');
  if(u.href==='https://content.dropboxapi.com/2/files/upload'){
   assert.deepEqual(JSON.parse(init.headers['Dropbox-API-Arg']),{path:constructionFile.path_lower,mode:'add',autorename:false,mute:true,strict_conflict:true});
   if(uploadedConstruction)return Response.json({error:{'.tag':'path',path:{'.tag':'conflict'}}},{status:409});
   assert.deepEqual([...init.body],[67,68]);uploadedConstruction=true;return Response.json(constructionFile);
  }
  assert.equal(u.origin,'https://api.dropboxapi.com');
  const body=JSON.parse(init.body);
  switch(u.pathname){
   case '/2/files/get_metadata':
    if(body.path===constructionRoot||body.path===child&&madeChild)return Response.json(folder(body.path));
    assert.equal(body.path,constructionFile.path_lower);assert.ok(uploadedConstruction);return Response.json(constructionFile);
   case '/2/files/list_folder':
    assert.ok([constructionRoot,child].includes(body.path));
    return Response.json({entries:body.path===constructionRoot&&madeChild?[folder(child)]:[],has_more:false});
   case '/2/files/create_folder_v2':
    assert.equal(body.path,child);assert.equal(body.autorename,false);assert.equal(madeChild,false);madeChild=true;return Response.json({metadata:folder(child)});
   case '/2/sharing/create_shared_link_with_settings':
    assert.equal(body.path,constructionFile.id);assert.equal(body.settings.audience['.tag'],'no_one');assert.ok(uploadedConstruction);sharedConstruction=true;return Response.json(constructionLink);
   case '/2/sharing/get_shared_link_metadata':
    if(body.url===linkUrl)return Response.json(link); // existing material link, deliberately outside construction root
    assert.equal(body.url,constructionUrl);assert.ok(sharedConstruction);return Response.json(constructionLink);
   default:throw Error('Unexpected construction provider endpoint');
  }
 };
 const initialProviderCount=providerCalls.length;
 for(const token of [admin,write]){
  const outside=await call(inspectionPrefix+'folders',{uid:inspectionUid,path:root},token,400);assert.equal(outside.error,'FOLDER_FORBIDDEN');
  const crossUpload=await call(inspectionPrefix+'upload',{uid:inspectionUid,folder:root,name:constructionName,base64:'Q0Q='},token,400);assert.equal(crossUpload.error,'FOLDER_FORBIDDEN');
 }
 assert.equal(providerCalls.length,initialProviderCount);
 assert.equal((await call(inspectionPrefix+'folders',{uid:inspectionUid},write)).root,constructionRoot);
 assert.equal((await call(inspectionPrefix+'create-folder',{uid:inspectionUid,path:constructionRoot,name:'qa'},write)).path,child);
 assert.deepEqual((await call(inspectionPrefix+'folders',{uid:inspectionUid},admin)).folders,[{path:child,name:'qa'}]);
 const constructionUpload={uid:inspectionUid,folder:child,name:constructionName,base64:'Q0Q='};
 const up=await call(inspectionPrefix+'upload',constructionUpload,write);assert.equal(up.url,constructionUrl);assert.equal(up.audience,'no_one');
 const duplicate=await call(inspectionPrefix+'upload',constructionUpload,write,400);assert.equal(duplicate.error,'UPLOAD_NAME_CONFLICT');
 assert.equal(providerCalls.filter(x=>x==='/2/sharing/create_shared_link_with_settings').length,1);
 assert.equal((await call(inspectionPrefix+'verify',{uid:inspectionUid,folder:child,name:constructionName,url:constructionUrl},write)).url,constructionUrl);
 const beforeConstruction=(await inspectionRead(write)).rows.find(r=>r.uid===inspectionUid);
 const nextConstruction={...beforeConstruction,'附件':constructionUrl,updatedAt:beforeConstruction.updatedAt+1,rev:beforeConstruction.rev+1};
 const nextBase={uid:inspectionUid,updatedAt:beforeConstruction.updatedAt,rev:beforeConstruction.rev,previousAttachment:'',nextAttachment:constructionUrl};
 await inspectionMerge([nextConstruction],write,200,nextBase);
 const afterConstruction=(await inspectionRead(admin)).rows.find(r=>r.uid===inspectionUid);
 assert.equal(afterConstruction['附件'],constructionUrl);
 assert.equal((await inspectionRead(read)).rows.find(r=>r.uid===inspectionUid)['附件'],constructionUrl);
 await inspectionMerge([nextConstruction],write,409,nextBase);
 const crossLink={...afterConstruction,'附件':linkUrl,updatedAt:afterConstruction.updatedAt+1,rev:afterConstruction.rev+1};
 await inspectionMerge([crossLink],admin,400,{uid:inspectionUid,updatedAt:afterConstruction.updatedAt,rev:afterConstruction.rev,previousAttachment:constructionUrl,nextAttachment:linkUrl});
 assert.equal((await inspectionRead(admin)).rows.find(r=>r.uid===inspectionUid)['附件'],constructionUrl);
 assert.equal((await readRows(admin)).find(r=>r.uid===uid)['附件'],linkUrl);

 // F-1: real Worker and isolated SQLite; historical duplicates must not
 // shadow the live UID in either payload order.
 const insertHistory=(id,number,stamp)=>sqlite.prepare('INSERT INTO tasun_rows(resourceKey,uid,data,updatedAt,rev,deleted) VALUES(?,?,?,?,?,1)').run(inspectionKey,id,JSON.stringify({uid:id,'項次':number,'附件':'','抽查項目':'historical fixture '+id}),stamp,stamp);
 insertHistory('aaa-history-shared',1,200);
 insertHistory('zzz-history-shared',1,201);
 insertHistory('history-reserved',7,202);
 const historySnapshot=()=>sqlite.prepare('SELECT uid,data,updatedAt,rev,deleted FROM tasun_rows WHERE resourceKey=? AND deleted=1 ORDER BY uid').all(inspectionKey).map(r=>({uid:r.uid,number:JSON.parse(r.data)['項次'],attachment:JSON.parse(r.data)['附件'],updatedAt:r.updatedAt,rev:r.rev,deleted:r.deleted}));
 const historyBefore=historySnapshot();
 const readConstruction=async()=> (await inspectionRead(admin)).rows;
 const newRow={uid:'new-construction-f1','項次':8,'附件':'','抽查項目':'new fixture',updatedAt:Date.now()+100,rev:Date.now()+100,deleted:false};
 const batch=await readConstruction();
 const tombs=batch.filter(r=>r.deleted),active=batch.filter(r=>!r.deleted);
 assert.equal(tombs.length,3);
 await inspectionMerge([...tombs,...active,newRow],admin);
 let verified=await readConstruction();
 assert.equal(verified.find(r=>r.uid===inspectionUid)['項次'],1);
 assert.equal(verified.find(r=>r.uid===inspectionUid)['附件'],constructionUrl);
 assert.equal(verified.find(r=>r.uid===newRow.uid)['項次'],8);
 assert.deepEqual(historySnapshot(),historyBefore);
 await inspectionMerge([...verified.filter(r=>!r.deleted),...verified.filter(r=>r.deleted)],admin);
 assert.deepEqual(historySnapshot(),historyBefore);

 // Actual collisions and historical reservations remain rejected atomically.
 const snapshot=async()=>JSON.stringify((await readConstruction()).sort((a,b)=>a.uid.localeCompare(b.uid)));
 const beforeReject=await snapshot();
 const fresh=verified.find(r=>r.uid===newRow.uid),nextTime=Date.now()+1000;
 for(const number of [1,7]){
  const rejected=await inspectionMerge([{...fresh,'項次':number,updatedAt:nextTime,rev:nextTime}],admin,409);
  assert.equal(rejected.error,'ITEM_NUMBER_DUPLICATE');
 }
 const historicalNew={...newRow,uid:'new-historical-f1','項次':7,updatedAt:nextTime,rev:nextTime};
 assert.equal((await inspectionMerge([historicalNew],admin,409)).error,'ITEM_NUMBER_DUPLICATE');
 const duplicateA={...newRow,uid:'duplicate-a-f1','項次':9,updatedAt:nextTime,rev:nextTime};
 const duplicateB={...duplicateA,uid:'duplicate-b-f1','抽查項目':'other fixture'};
 assert.equal((await inspectionMerge([duplicateA,duplicateB],admin,409)).error,'ITEM_NUMBER_DUPLICATE');
 assert.equal(await snapshot(),beforeReject);
 // Existing Write item numbers remain authoritative; Read cannot merge.
 await inspectionMerge([{...fresh,'項次':99,updatedAt:nextTime,rev:nextTime}],read,403);
 await inspectionMerge([{...fresh,'項次':99,updatedAt:nextTime,rev:nextTime}],write);
 await inspectionMerge([{...newRow,uid:'new-write-f1','抽查項目':'write fixture','項次':1,updatedAt:nextTime+100,rev:nextTime+100}],write);
 verified=await readConstruction();
 assert.equal(verified.find(r=>r.uid===newRow.uid)['項次'],8);
 assert.equal(verified.find(r=>r.uid==='new-write-f1')['項次'],9);
 assert.equal(verified.find(r=>r.uid===inspectionUid)['附件'],constructionUrl);
 assert.deepEqual(historySnapshot(),historyBefore);
 assert.equal((await readRows(admin)).find(r=>r.uid===uid)['附件'],linkUrl);

});

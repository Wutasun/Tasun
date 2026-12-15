import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createHash,webcrypto} from 'node:crypto';
import worker from '../tasun-api/worker_tasun.js';

if (!globalThis.crypto) globalThis.crypto=webcrypto;

// Actual candidate Worker, actual SQL transactions, synthetic accounts and
// intercepted provider transport. No Cloudflare/Dropbox requests or credentials.
test('candidate Worker integrates signed login, role roots, restricted upload, guarded merge, independent readback and ordinary edits',async t=>{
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
 const root='/fixture/material', adminRoot='/fixture', uid='fixture-row', resourceKey='sxdh-material-inspection-control';
 const filename='fictional.pdf', linkUrl='https://www.dropbox.com/scl/fi/fixture/fictional.pdf?rlkey=synthetic';
 const env={DB,AUTH_SECRET:'synthetic-auth-test-only-not-a-deployment-secret',CORS_ALLOW_ORIGINS:origin,TASUN_ALLOW_BROWSER_SESSION_BRIDGE:'1',
 TASUN_MATERIAL_ATTACHMENT_ENABLED:'1',TASUN_MATERIAL_ATTACHMENT_POLICY:'explicit-page-grant-v1',TASUN_MATERIAL_ATTACHMENT_ORIGIN:origin,
 TASUN_MATERIAL_ATTACHMENT_MAX_BYTES:'52428800',TASUN_MATERIAL_ATTACHMENT_MAX_REQUEST_BYTES:'8388608',TASUN_MATERIAL_ATTACHMENT_EXTENSIONS:'*',
 TASUN_MATERIAL_ATTACHMENT_ADMIN_ROOT:adminRoot,TASUN_MATERIAL_ATTACHMENT_WRITE_ROOT:root,
 TASUN_MATERIAL_DROPBOX_APP_KEY:'fixture-key',TASUN_MATERIAL_DROPBOX_APP_SECRET:'fixture-secret',TASUN_MATERIAL_DROPBOX_REFRESH_TOKEN:'fixture-refresh'};
 let uploaded=false,shared=false;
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
 for(const [name,role,grant] of [['admin-fixture','admin',true],['write-fixture','write',true],['read-fixture','read',true],['denied-fixture','write',false]]){
  sqlite.prepare('INSERT INTO tasun_users(username,pass_hash,role,enabled) VALUES(?,?,?,1)').run(name,hash,role);
  sqlite.prepare('INSERT INTO tasun_auth(username,role) VALUES(?,?)').run(name,role);
  grants.users[name]={'汐東文件管理表.html':{xidong_material_inspection_control:grant}};
 }
 sqlite.prepare('INSERT INTO tasun_store(id,json) VALUES(?,?)').run('auth-table:permMatrix',JSON.stringify(grants));
 sqlite.prepare('INSERT INTO tasun_rows(resourceKey,uid,data,updatedAt,rev,deleted) VALUES(?,?,?,?,?,0)').run(resourceKey,uid,JSON.stringify({uid,'項次':1,'附件':'','抽查項目':'fictional'}),100,100);
 const login=async username=>(await call('/api/tasun/login',{username,password})).token;
 const admin=await login('admin-fixture'),write=await login('write-fixture'),read=await login('read-fixture'),denied=await login('denied-fixture');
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
 await merge([{...saved,'抽查項目':'denied',updatedAt:saved.updatedAt+1,rev:saved.rev+1}],denied,403);
 await merge([{...saved,'抽查項目':'read denied',updatedAt:saved.updatedAt+1,rev:saved.rev+1}],read,403);
 // Dropbox unavailable: unchanged ordinary data must still work with same grant.
 delete env.TASUN_MATERIAL_DROPBOX_REFRESH_TOKEN;
 const priorCalls=calls.length;
 await merge([{...saved,'抽查項目':'ordinary edit',updatedAt:saved.updatedAt+1,rev:saved.rev+1}],write);
 const edited=(await readRows(write))[0];assert.equal(edited['抽查項目'],'ordinary edit');assert.equal(edited['附件'],linkUrl);
 const newUid='fixture-new';
 await merge([{uid:newUid,'附件':'','抽查項目':'ordinary new',updatedAt:edited.updatedAt+1,rev:edited.rev+1}],write);
 const added=(await readRows(write)).find(r=>r.uid===newUid);assert.ok(added);
 await merge([{...added,deleted:true,updatedAt:added.updatedAt+1,rev:added.rev+1}],write);
 assert.equal((await readRows(write)).find(r=>r.uid===newUid).deleted,true);
 assert.equal(calls.length,priorCalls);
 // Hold blocks all new attachment operations and material merges, but reads remain.
 env.TASUN_MATERIAL_ATTACHMENT_WRITE_HOLD='1';
 await call(prefix+'folders',{uid},write,503);
 await merge([{...edited,'抽查項目':'blocked',updatedAt:edited.updatedAt+1,rev:edited.rev+1}],write,503);
 assert.equal((await readRows(write)).find(r=>r.uid===uid)['抽查項目'],'ordinary edit');
 assert.equal(calls.length,priorCalls);
});

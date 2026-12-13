'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {webcrypto,randomBytes}=require('node:crypto');
const fs=require('node:fs'),vm=require('node:vm');
const origin='https://fix-material-dropbox-pkce-20.tasun-g3-pr104-preview.pages.dev';
const endpoint='https://tasun-attachment-auth-staging.wutasun.workers.dev';
function fixture(){
 const records=new Map();
 const db={prepare(sql){return {bind(...args){return {async first(){assert.match(sql,/^SELECT/);return records.get(args[0])||null;},async run(){
 let id,expected,fields;
 if(sql.startsWith('INSERT')){[id,...fields]=args;expected=0;}else{assert.match(sql,/^UPDATE/);fields=args.slice(0,5);[id,expected]=args.slice(5);}
 if((records.get(id)?.version||0)!==expected)return {success:true,meta:{changes:0}};
 const [version,revoked,iv,ciphertext,tag]=fields;records.set(id,{version,revoked,iv,ciphertext,tag});return {success:true,meta:{changes:1}};
 }}}}}};
 let role='write',calls=0,permission=true,conflict=false,missing=false;
 const entry=()=>missing?{}:{'汐東文件管理表.html':{xidong_material_inspection_control:permission},...(conflict?{'xidong-doc-manager':{xidong_material_inspection_control:false}}:{})};
 const env={ATTACHMENT_ENV:'staging',ATTACHMENT_ENABLED:'1',ATTACHMENT_GRANTS:db,ATTACHMENT_VAULT_KEY:randomBytes(32).toString('base64'),TASUN_STAGING_AUTH:{async fetch(req){assert.equal(req.redirect,'manual');if(new URL(req.url).pathname==='/api/auth/public')return Response.json({ok:true,data:{auth:['a','b'].map(user=>({user,role,enabled:1})),permMatrix:{users:{a:entry(),b:entry()}},legacyMatrixAliases:[]}});assert.equal(new URL(req.url).pathname,'/api/tasun/me');const token=req.headers.get('Authorization');return Response.json({ok:true,user:token==='Bearer b'?'b':'a',role,exp:Date.now()+3600000});}}};
 const mock=async(url,opts)=>{calls++;assert.equal(url,'https://api.dropboxapi.com/oauth2/token');assert.equal(opts.redirect,'manual');const p=new URLSearchParams(opts.body);return Response.json(p.get('grant_type')==='authorization_code'?{access_token:'mock-access',refresh_token:'mock-refresh',expires_in:3600}:{access_token:'mock-renewed',expires_in:3600});};
 return {env,records,mock,calls:()=>calls,role:v=>role=v,permission:v=>permission=v,conflict:v=>conflict=v,missing:v=>missing=v};
}
test('B2 runtime exchange, refresh, account isolation and revoke through actual modules',async()=>{
 const h=fixture(),oldFetch=global.fetch,oldCrypto=global.crypto;
 if(!global.crypto)Object.defineProperty(global,'crypto',{value:webcrypto,configurable:true});
 global.fetch=h.mock;
 try{
 const {default:worker}=await import('../tasun-api/attachment-auth-staging/worker.mjs');
 const call=(path,body={},token='a',from=origin,env=h.env)=>worker.fetch(new Request(endpoint+'/b3'+path,{method:'POST',headers:{Origin:from,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)}),env);
 assert.equal((await call('/refresh')).status,409);
 const grant=await call('/exchange',{code:'mock-code',verifier:'a'.repeat(43),version:0});assert.equal(grant.status,200);assert.deepEqual(Object.keys(await grant.json()).sort(),['authorized','expiresAt','ok','protocol']);
 assert.ok(!JSON.stringify([...h.records]).includes('mock-refresh'));
 const refreshed=await call('/refresh');assert.equal(refreshed.status,200);const body=await refreshed.json();assert.equal(body.accessToken,undefined);assert.equal(body.protocol,'b3');assert.equal(body.refreshToken,undefined);
 assert.equal((await call('/refresh',{},'b')).status,409);
 h.permission(false);assert.equal((await call('/refresh')).status,403);h.permission(true);
 h.conflict(true);assert.equal((await call('/refresh')).status,403);h.conflict(false);
 h.missing(true);assert.equal((await call('/refresh')).status,403);h.missing(false);
 h.role('read');assert.equal((await call('/refresh')).status,403);h.role('write');
 assert.equal((await call('/refresh',{},'a','https://wutasun.github.io')).status,403);
 assert.equal((await call('/refresh',{},'a',origin,{...h.env,ATTACHMENT_ENABLED:'0'})).status,503);
 assert.equal((await call('/revoke')).status,200);assert.equal((await call('/refresh')).status,409);
 assert.equal((await call('/exchange',{code:'old',verifier:'a'.repeat(43),version:0})).status,409);
 assert.equal(h.calls(),2);
 }finally{global.fetch=oldFetch;if(!oldCrypto)delete global.crypto;}
});
test('B3 frontend requires server protocol on staging even without opt-in query',async()=>{
 const source=fs.readFileSync(require('node:path').join(__dirname,'../tasun-material-dropbox.js'),'utf8');
 let calls=0;
 const ctx={window:{},location:{origin,search:'?attachment_b2=1'},URL,URLSearchParams,Date,fetch:async(url,opts)=>{calls++;assert.equal(url,endpoint+'/b3/refresh');assert.equal(opts.headers.Authorization,'Bearer mock');assert.equal(opts.credentials,'omit');return {ok:true,json:async()=>({ok:true,authorized:true,protocol:'b3',expiresAt:Date.now()+3600000})};}};
 vm.runInNewContext(source,ctx);
 const manager=ctx.window.TasunMaterialDropbox.stagingSessionManager(()=> 'Bearer mock');
 const a=await manager.get('a',()=>true);assert.ok(a.valid());assert.equal(await manager.get('a',()=>true),a);assert.equal(calls,1);
 manager.clear();await manager.get('a',()=>true);assert.equal(calls,2);
 ctx.location.search='';await ctx.window.TasunMaterialDropbox.stagingSessionManager(()=> 'Bearer mock').get('a',()=>true);assert.equal(calls,3);
 ctx.location.origin='https://wutasun.github.io';ctx.window.TasunMaterialDropbox.stagingSessionManager(()=>{throw Error('must not read bearer');});assert.equal(calls,3);
});

test('B2 refuses upstream redirect without forwarding bearer or exchanging token',async()=>{
 const h=fixture();const {default:worker}=await import('../tasun-api/attachment-auth-staging/worker.mjs');let calls=0;
 h.env.TASUN_STAGING_AUTH={async fetch(req){calls++;assert.equal(req.redirect,'manual');return new Response(null,{status:302,headers:{Location:'https://example.invalid/'}});}};
 const r=await worker.fetch(new Request(endpoint+'/b3/refresh',{method:'POST',headers:{Origin:origin,Authorization:'Bearer mock'},body:'{}'}),h.env);
 assert.equal(r.status,503);assert.equal((await r.json()).error,'AUTH_REQUEST_FAILED');assert.equal(calls,1);assert.equal(h.records.size,0);
});

test('B3 backend enforces exact root, admin creation, existing parents and protected sharing',async()=>{
 const h=fixture(),oldFetch=global.fetch,oldCrypto=global.crypto;
 if(!global.crypto)Object.defineProperty(global,'crypto',{value:webcrypto,configurable:true});
 const root='/捷運汐止東湖線監造專案/施工查驗/材料',file=root+'/qa.pdf',calls=[];
 const folder=(path)=>({'.tag':'folder',id:'id:folder',name:path.split('/').at(-1),path_display:path});
 const fileMeta={'.tag':'file',id:'id:qa',name:'qa.pdf',path_display:file};
 global.fetch=async(url,opts)=>{
  if(url.endsWith('/oauth2/token'))return h.mock(url,opts);
  const op=url.split('/2/')[1],b=opts.headers['Dropbox-API-Arg']?JSON.parse(opts.headers['Dropbox-API-Arg']):JSON.parse(opts.body);calls.push({op,b});
  assert.equal(opts.redirect,'manual');assert.match(opts.headers.Authorization,/^Bearer mock-/);
  if(op==='files/get_metadata'){if(b.path===root||b.path===root+'/child')return Response.json(folder(b.path));if(b.path===file)return Response.json(fileMeta);return Response.json({error:{'.tag':'path'}},{status:409});}
  if(op==='files/list_folder')return Response.json({entries:[folder(root+'/child'),folder(root+'-outside'),folder(root+'/child/deep')],has_more:false});
  if(op==='files/create_folder_v2')return Response.json({metadata:folder(b.path)});
  if(op==='files/upload')return Response.json(fileMeta);
  if(op==='files/upload_session/start')return Response.json({session_id:'mock-session'});
  if(op==='files/upload_session/append_v2')return new Response(null,{status:200});
  if(op==='files/upload_session/finish')return Response.json(fileMeta);
  if(op==='sharing/create_shared_link_with_settings'||op==='sharing/get_shared_link_metadata')return Response.json({'.tag':'file',id:'id:qa',url:'https://www.dropbox.com/scl/fi/example/qa.pdf',link_permissions:{effective_audience:{'.tag':'no_one'},link_access_level:{'.tag':'viewer'}}});
  throw Error('unexpected Dropbox op '+op);
 };
 try{
  const {default:worker}=await import('../tasun-api/attachment-auth-staging/worker.mjs');
  const call=(op,b={},bytes,token='a')=>worker.fetch(new Request(endpoint+'/b3/'+op,{method:'POST',headers:{Origin:origin,Authorization:'Bearer '+token,'Content-Type':bytes===undefined?'application/json':'application/octet-stream',...(bytes===undefined?{}:{'X-Attachment-Args':JSON.stringify(b).replace(/[\u007f-\uffff]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'))})},body:bytes===undefined?JSON.stringify(b):bytes}),h.env);
  const grant=await call('exchange',{code:'mock-code',verifier:'a'.repeat(43),version:0});assert.equal(grant.status,200);assert.doesNotMatch(JSON.stringify(await grant.json()),/mock-access|mock-refresh/);
  const legacy=await worker.fetch(new Request(endpoint+'/refresh',{method:'POST',headers:{Origin:origin,Authorization:'Bearer a'},body:'{}'}),h.env);assert.equal(legacy.status,403);
  for(const path of ['',root+'-outside',root+'/../other',root+'//child','/other',root+'/child/'])assert.equal((await call('folders',{path})).status,403);
  assert.equal((await call('create-folder',{path:root,name:'new'})).status,403);assert.equal(calls.length,0);
  const list=await call('folders',{path:root});assert.equal(list.status,200);assert.equal((await list.json()).result.length,1);
  assert.equal((await call('upload',{path:root+'/missing',name:'qa.pdf'},new Uint8Array([1]))).status,409);
  assert.equal(calls.filter(x=>x.op==='files/upload').length,0);
  assert.equal((await call('upload',{path:root,name:'../qa.pdf'},new Uint8Array([1]))).status,400);
  const upload=await call('upload',{path:root,name:'qa.pdf'},new Uint8Array([1,2]));assert.equal(upload.status,200);assert.equal((await upload.json()).result.id,'id:qa');assert.equal(calls.at(-1).b.mode['.tag'],'add');
  assert.equal((await call('share',{path:file,id:'id:wrong'})).status,409);
  const shared=await call('share',{path:file,id:'id:qa'});assert.equal(shared.status,200);assert.match((await shared.json()).result,/dropbox\.com/);assert.equal(calls.at(-2).b.settings.audience['.tag'],'no_one');assert.equal(calls.at(-1).op,'sharing/get_shared_link_metadata');assert.equal(calls.at(-1).b.url,'https://www.dropbox.com/scl/fi/example/qa.pdf');
  h.role('admin');assert.equal((await call('create-folder',{path:root,name:'new'})).status,200);assert.equal(calls.at(-1).b.autorename,false);
  assert.equal((await call('create-folder',{path:root,name:'bad/name'})).status,400);
  h.role('write');const size=8*1024*1024+3,start=await call('upload-start',{path:root,name:'qa.pdf',size},new Uint8Array(size-3));assert.equal(start.status,200);const ticket=(await start.json()).result.ticket;
  assert.equal((await call('upload-finish',{ticket:ticket+'x'},new Uint8Array(3))).status,403);
  const finish=await call('upload-finish',{ticket},new Uint8Array(3));assert.equal(finish.status,200);assert.equal(calls.at(-1).b.commit.path,file);
  h.role('read');assert.equal((await call('folders',{path:root})).status,403);
 }finally{global.fetch=oldFetch;if(!oldCrypto)delete global.crypto;}
});


test('B3 folder 409 diagnostics distinguish metadata/list/continue and redact provider data',async()=>{
 const h=fixture(),oldFetch=global.fetch,oldCrypto=global.crypto,oldWarn=console.warn,logs=[];
 if(!global.crypto)Object.defineProperty(global,'crypto',{value:webcrypto,configurable:true});
 const root='/捷運汐止東湖線監造專案/施工查驗/材料';
 let failAt='files/get_metadata',problem={'.tag':'path',path:{'.tag':'not_found',secret:'mock-private-path'}},badJson=false,folderCalls=0;
 console.warn=value=>logs.push(JSON.parse(value));
 global.fetch=async(url,opts)=>{
  if(url.endsWith('/oauth2/token'))return h.mock(url,opts);
  const op=url.split('/2/')[1];folderCalls++;
  if(op===failAt)return badJson?new Response('mock-private-raw',{status:409}):Response.json({error:problem,error_summary:'mock-private-summary',token:'mock-private-token'},{status:409});
  if(op==='files/get_metadata')return Response.json({'.tag':'folder',id:'id:mock-private-id',name:'材料',path_display:root});
  if(op==='files/list_folder')return Response.json({entries:[],has_more:true,cursor:'mock-private-cursor'});
  if(op==='files/list_folder/continue')return Response.json({entries:[],has_more:false});
  throw Error('unexpected endpoint');
 };
 try{
  const {default:worker}=await import('../tasun-api/attachment-auth-staging/worker.mjs');
  const call=(op,body)=>worker.fetch(new Request(endpoint+'/b3/'+op,{method:'POST',headers:{Origin:origin,Authorization:'Bearer a','Content-Type':'application/json'},body:JSON.stringify(body)}),h.env);
  assert.equal((await call('exchange',{code:'mock-code',verifier:'a'.repeat(43),version:0})).status,200);
  async function expectConflict(ep,tag,detail){
   const r=await call('folders',{path:root});assert.equal(r.status,409);assert.deepEqual(await r.json(),{ok:false,error:'DROPBOX_CONFLICT'});
   assert.deepEqual(logs.at(-1),{event:'B3_FOLDER_CONFLICT',endpoint:ep,status:409,tag,detail});
  }
  await expectConflict(failAt,'path','not_found');
  failAt='files/list_folder';problem={'.tag':'path',path:{'.tag':'not_folder'}};await expectConflict(failAt,'path','not_folder');
  failAt='files/list_folder/continue';problem={'.tag':'reset'};await expectConflict(failAt,'reset','unknown');
  problem={'.tag':'path',path:{'.tag':'mock-private-path'}};await expectConflict(failAt,'path','unknown');
  badJson=true;await expectConflict(failAt,'unknown','unknown');
  assert.doesNotMatch(JSON.stringify(logs),/mock-private|捷運|材料|Bearer/);
  const before=folderCalls;assert.equal((await call('folders',{path:root+'-outside'})).status,403);assert.equal((await call('create-folder',{path:root,name:'qa'})).status,403);assert.equal(folderCalls,before);
  assert.equal(logs.length,5);
  failAt='';const ok=await call('folders',{path:root});assert.equal(ok.status,200);assert.deepEqual(await ok.json(),{ok:true,result:[]});assert.equal(logs.length,5);
 }finally{global.fetch=oldFetch;console.warn=oldWarn;if(!oldCrypto)delete global.crypto;}
});


test('B3 root conflict offers one explicit fresh Dropbox login, preserves scope and never revokes grants',async()=>{
 const source=fs.readFileSync(require('node:path').join(__dirname,'../tasun-material-dropbox.js'),'utf8');
 const root='/捷運汐止東湖線監造專案/施工查驗/材料',requests=[],popups=[],listeners=new Map();
 let rootConflict=true,cancel=false;
 const ctx={location:{origin,protocol:'https:',hostname:new URL(origin).hostname,href:origin+'/material.html'},URL,URLSearchParams,Date,crypto:webcrypto,TextEncoder,btoa,setInterval,clearInterval,setTimeout,clearTimeout,
 fetch:async(url,opts)=>{
  const op=url.split('/b3/')[1],body=JSON.parse(opts.body);requests.push({op,body});
  assert.equal(opts.headers.Authorization,'Bearer mock');
  const auth={ok:true,authorized:true,protocol:'b3',expiresAt:Date.now()+3600000};
  if(op==='refresh'||op==='exchange')return Response.json(auth);
  if(op==='grant-version')return Response.json({ok:true,version:3});
  if(op==='folders')return rootConflict?Response.json({ok:false,error:'DROPBOX_CONFLICT'},{status:409}):Response.json({ok:true,result:[]});
  throw Error('unexpected op: '+op);
 }};
 ctx.window={addEventListener:(name,fn)=>listeners.set(name,fn),removeEventListener:(name)=>listeners.delete(name),open:()=>{
  const popup={closed:false,close(){this.closed=true;},location:{replace(value){
   const url=new URL(value);popups.push(url);
   queueMicrotask(()=>listeners.get('message')?.({origin,source:popup,data:{type:'tasun-dropbox-attachment-oauth-v1',state:url.searchParams.get('state'),...(cancel?{error:'access_denied'}:{code:'mock-code'})}}));
  }}};
  return popup;
 }};
 vm.runInNewContext(source,ctx);
 const manager=ctx.window.TasunMaterialDropbox.stagingSessionManager(()=> 'Bearer mock');
 let client=await manager.get('a',()=>true);
 await assert.rejects(client.folders(root+'/child'),/DROPBOX_CONFLICT/);
 assert.equal(await manager.get('a',()=>true),client);
 await assert.rejects(client.folders(root),/再次按「選擇資料夾2」/);
 assert.equal(popups.length,0);assert.equal(client.valid(),false);
 client=await manager.get('a',()=>true);
 assert.equal(popups.length,1);
 assert.equal(popups[0].searchParams.get('force_reauthentication'),'true');
 assert.equal(popups[0].searchParams.get('token_access_type'),'offline');
 assert.equal(popups[0].searchParams.get('code_challenge_method'),'S256');
 assert.equal(popups[0].searchParams.get('scope'),'files.metadata.read files.content.write sharing.read sharing.write');
 assert.equal(requests.filter(x=>x.op==='exchange').length,1);
 assert.equal(requests.find(x=>x.op==='exchange').body.version,3);
 await assert.rejects(client.folders(root),/停止重試/);
 assert.equal(await manager.get('a',()=>true),client);assert.equal(popups.length,1);
 rootConflict=false;assert.equal((await client.folders(root)).length,0);
 const other=await manager.get('b',()=>true);rootConflict=true;
 await assert.rejects(other.folders(root),/再次按/);
 cancel=true;await assert.rejects(manager.get('b',()=>true),/授權未完成/);
 assert.equal(requests.filter(x=>x.op==='exchange').length,1);
 assert.ok(!requests.some(x=>x.op==='revoke'));
});

test('B3 share fails closed on public, mismatched, missing and contradictory metadata, including conflict fallback',async()=>{
 const h=fixture(),oldFetch=global.fetch,oldCrypto=global.crypto;
 if(!global.crypto)Object.defineProperty(global,'crypto',{value:webcrypto,configurable:true});
 const file='/捷運汐止東湖線監造專案/施工查驗/材料/qa.pdf',url='https://www.dropbox.com/scl/fi/example/qa.pdf?rlkey=mock';
 const perm=(a='no_one',v)=>({effective_audience:{'.tag':a},link_access_level:{'.tag':'viewer'},...(v?{resolved_visibility:{'.tag':v}}:{})});
 const good={'.tag':'file',id:'id:qa',url,link_permissions:perm()};
 let candidate=good,verified=good,conflict=false,failLookup=false,calls=[];
 global.fetch=async(u,opts)=>{
  if(u.endsWith('/oauth2/token'))return h.mock(u,opts);
  const op=u.split('/2/')[1],b=JSON.parse(opts.body);calls.push(op);
  if(op==='files/get_metadata')return Response.json({'.tag':'file',id:'id:qa',name:'qa.pdf',path_display:file});
  if(op==='sharing/create_shared_link_with_settings')return conflict?Response.json({error:{'.tag':'shared_link_already_exists',shared_link_already_exists:{metadata:candidate}}},{status:409}):Response.json(candidate);
  if(op==='sharing/list_shared_links'){assert.equal(b.direct_only,true);return Response.json({links:[candidate],has_more:false});}
  if(op==='sharing/get_shared_link_metadata'){assert.equal(b.url,url);return failLookup?Response.json({error:{'.tag':'shared_link_not_found'}},{status:409}):Response.json(verified);}
  throw Error('unexpected Dropbox call '+op);
 };
 try{
  const {default:worker}=await import('../tasun-api/attachment-auth-staging/worker.mjs');
  const call=(op,b)=>worker.fetch(new Request(endpoint+'/b3/'+op,{method:'POST',headers:{Origin:origin,Authorization:'Bearer a','Content-Type':'application/json'},body:JSON.stringify(b)}),h.env);
  assert.equal((await call('exchange',{code:'mock-code',verifier:'a'.repeat(43),version:0})).status,200);
  const share=()=>call('share',{path:file,id:'id:qa'});
  const reject=async()=>{const r=await share();assert.equal(r.status,409);assert.deepEqual(await r.json(),{ok:false,error:'SHARE_POLICY'});};
  let r=await share();assert.equal(r.status,200);assert.equal((await r.json()).result,url);assert.equal(calls.at(-1),'sharing/get_shared_link_metadata');
  for(const bad of [
   {...good,link_permissions:perm('public','public')},
   {...good,id:'id:other'}, {...good,id:undefined}, {...good,'.tag':'folder'},
   {...good,link_permissions:{}},
   {...good,link_permissions:{effective_audience:{'.tag':'no_one'}}},
   {...good,link_permissions:perm('no_one','public')},
   {...good,link_permissions:perm('team','no_one')},
   {...good,link_permissions:perm('other')},
   {...good,link_permissions:{...perm(),link_access_level:{'.tag':'editor'}}},
   {...good,link_permissions:{...perm(),resolved_visibility:{}}},
  ]){candidate=bad;verified=good;conflict=false;await reject();candidate=good;verified=bad;await reject();}
  verified=good;candidate={...good,link_permissions:perm('public','public')};conflict=true;await reject();
  candidate=good;verified={...good,url:url.replace('example','different')};await reject();
  verified={...good,url:url.replace('rlkey=mock','rlkey=different')};await reject();
  verified=good;failLookup=true;await reject();failLookup=false;
  r=await share();assert.equal(r.status,200);assert.equal((await r.json()).result,url);
  assert.ok(!calls.some(x=>/modify_shared_link|revoke_shared_link|files\/upload/.test(x)));
 }finally{global.fetch=oldFetch;if(!oldCrypto)delete global.crypto;}
});

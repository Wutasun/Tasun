import {test} from 'node:test';
import assert from 'node:assert/strict';
import {permittedFolder,listFolders,verifyDirectoryLink,uploadDirectoryQa,QA_ROOT,MATERIAL_ROOT} from '../tasun-api/c-dropbox-directory-qa.mjs';
const qa='Tasun-B1-QA-20261210-C.txt';
const root=MATERIAL_ROOT.toLowerCase(),sub=root+'/sub';
const url='https://www.dropbox.com/scl/fi/example/'+qa+'?rlkey=test';
const response=(value)=>({ok:true,json:async()=>value});
const folder=path=>({'.tag':'folder',path_lower:path,name:path.split('/').pop()});
const file=path=>({'.tag':'file',id:'id:qa',name:qa,path_lower:path+'/'+qa.toLowerCase()});
const link=path=>({...file(path),url,link_permissions:{effective_audience:{'.tag':'no_one'},resolved_visibility:{'.tag':'no_one'}}});
test('C role scope rejects traversal, sibling prefixes, path aliases, read and unknown roles',()=>{
 assert.equal(permittedFolder('write',MATERIAL_ROOT),true);
 assert.equal(permittedFolder('write',sub),true);
 assert.equal(permittedFolder('admin',QA_ROOT),true);
 assert.equal(permittedFolder('admin',QA_ROOT+'/other'),true);
 for(const p of [QA_ROOT,QA_ROOT+'/other',root+'2',root+'/../other',root+'/%2e%2e',root+'//sub',root+'/./sub',root+'\\other',root+'/sub/',root+'?x',root+'/ sub','id:123','/捷運汐止東湖線監造專案/施工查驗/材料',''])assert.equal(permittedFolder('write',p),false,p);
 for(const r of ['read','unknown','',null])assert.equal(permittedFolder(r,root),false);
 assert.equal(permittedFolder('admin','/'),false);
});
test('C listing queries only the authorized folder and filters provider entries',async()=>{
 const calls=[];
 const fetchImpl=async(u,o)=>{calls.push([u,JSON.parse(o.body)]);return response(u.endsWith('/get_metadata')?folder(root):{has_more:false,entries:[folder(sub),folder(QA_ROOT.toLowerCase()+'/other'),folder(sub+'/deep'),file(root)]});};
 const result=await listFolders({role:'write',path:MATERIAL_ROOT,token:'mock',fetchImpl});
 assert.equal(result.ok,true);assert.deepEqual(result.folders,[{path:sub,name:'sub'}]);assert.equal(calls.length,2);
 assert.equal((await listFolders({role:'write',path:QA_ROOT,token:'mock',fetchImpl})).error,'FOLDER_FORBIDDEN');assert.equal(calls.length,2);
 assert.equal((await listFolders({role:'read',path:MATERIAL_ROOT,token:'mock',fetchImpl})).error,'FOLDER_FORBIDDEN');assert.equal(calls.length,2);
 assert.equal((await listFolders({role:'write',path:MATERIAL_ROOT,token:'mock',fetchImpl:async()=>response(folder(QA_ROOT.toLowerCase()))})).error,'FOLDER_UNVERIFIED');
});
test('C verifies Dropbox-owned file and its real path; rejects outside folder or public link',async()=>{
 const fetchFor=p=>async u=>response(u.endsWith('/get_shared_link_metadata')?link(p):file(p));
 const verify=(role,p,selected,fetchImpl=fetchFor(p))=>verifyDirectoryLink({role,token:'mock',url,name:qa,folder:selected,fetchImpl});
 assert.equal((await verify('write',sub,sub)).ok,true);
 assert.equal((await verify('write',QA_ROOT.toLowerCase()+'/other',sub)).ok,false);
 assert.equal((await verify('write',sub,root)).ok,false);
 assert.equal((await verify('admin',QA_ROOT.toLowerCase()+'/other',QA_ROOT+'/other')).ok,true);
 assert.equal((await verifyDirectoryLink({role:'write',token:'mock',url,name:qa,fetchImpl:fetchFor(QA_ROOT.toLowerCase()+'/other')})).ok,false);
 const publicLink={...link(sub),link_permissions:{effective_audience:{'.tag':'public'}}};
 assert.equal((await verify('write',sub,sub,async()=>response(publicLink))).ok,false);
 assert.equal((await verify('write',sub,sub,async u=>response(u.endsWith('/get_shared_link_metadata')?link(sub):{...file(sub),id:'id:other'}))).ok,false);
});
test('C uploads synthetic files without overwrite, then verifies restricted link; denied paths never contact Dropbox',async()=>{
 const calls=[];
 const fetchImpl=async(u,o)=>{
  calls.push(u);
  if(u.endsWith('/files/upload')){
   const arg=JSON.parse(o.headers['Dropbox-API-Arg']);
   assert.equal(arg.path,sub+'/'+qa);assert.equal(arg.mode,'add');assert.equal(arg.autorename,false);assert.equal(arg.strict_conflict,true);
   assert.deepEqual(Array.from(o.body),[65,66]);return response(file(sub));
  }
  if(u.endsWith('/create_shared_link_with_settings')){
   assert.equal(JSON.parse(o.body).settings.audience['.tag'],'no_one');return response(link(sub));
  }
  if(u.endsWith('/get_shared_link_metadata'))return response(link(sub));
  return response(JSON.parse(o.body).path===sub?folder(sub):file(sub));
 };
 const args={role:'write',token:'mock',folder:sub,name:qa,base64:'QUI=',fetchImpl};
 assert.equal((await uploadDirectoryQa({...args,folder:QA_ROOT})).ok,false);
 assert.equal((await uploadDirectoryQa({...args,role:'read'})).ok,false);
 assert.equal((await uploadDirectoryQa({...args,name:'engineering.pdf'})).ok,false);
 assert.equal(calls.length,0);
 assert.equal((await uploadDirectoryQa(args)).ok,true);
 assert.equal(calls.filter(u=>u.endsWith('/files/upload')).length,1);
});

test('C authorization accepts exact staging preview origins and rejects unauthorized contexts',async()=>{
 const {readFileSync}=await import('node:fs');
 const {runInNewContext}=await import('node:vm');
 const source=readFileSync(new URL('../tasun-api/worker_tasun.js',import.meta.url),'utf8');
 const names=['isStagingPreviewCorsOriginAllowed','isB1Staging','isCDirectoryStaging','isCDirectoryRequestAuthorized'];
 const definitions=names.map(name=>{
  const start=source.indexOf('function '+name+'(');
  assert.ok(start>=0,name);
  const end=source.indexOf('\n}',start);
  assert.ok(end>start,name);
  return source.slice(start,end+2);
 }).join('\n');
 const auth=runInNewContext(definitions+'\nisCDirectoryRequestAuthorized',{URL,norm:s=>String(s||'').trim()});
 const env={STAGING_PREVIEW_CORS_PROJECT_DOMAIN:'tasun-g3-pr104-preview.pages.dev',TASUN_ALLOW_BROWSER_SESSION_BRIDGE:'0',TASUN_C_QA_ENABLED:'1'};
 const req=(origin,host='tasun-worker-staging.wutasun.workers.dev')=>({url:'https://'+host+'/api/tasun/c/attachment/folders',headers:{get:k=>k==='Origin'?origin:null}});
 const write={r:'write',source:'cookie'},admin={r:'admin'};
 const preview='https://a8e12c95.tasun-g3-pr104-preview.pages.dev';
 for(const origin of [preview,'https://tasun-c-dropbox-qa.tasun-g3-pr104-preview.pages.dev','https://tasun-g3-pr104-preview.pages.dev']){
  assert.equal(auth(req(origin),env,write),true);
  assert.equal(auth(req(origin),env,admin),true);
 }
 for(const origin of ['', 'null','https://wutasun.github.io','http://a8e12c95.tasun-g3-pr104-preview.pages.dev',preview+':444',preview+'.evil.example','https://x.y.tasun-g3-pr104-preview.pages.dev',preview+'/','https://evil.example']){
  assert.equal(auth(req(origin),env,write),false,origin);
 }
 for(const me of [{r:'read'},{r:'admin',source:'access'},{r:'write',source:'bridge'},null])assert.equal(auth(req(preview),env,me),false);
 assert.equal(auth(req(preview,'tasun-worker.wutasun.workers.dev'),env,write),false);
 assert.equal(auth(req(preview),{...env,TASUN_C_QA_ENABLED:'0'},write),false);
 assert.equal(auth(req(preview),{...env,TASUN_ALLOW_BROWSER_SESSION_BRIDGE:'1'},write),false);
 assert.match(source,/if \(!isCDirectoryRequestAuthorized\(request, env, me\)\)/);
});

test('C folder diagnostics classify provider failures without returning secrets or raw errors',async()=>{
 const cases=[
 [409,{'.tag':'path',path:{'.tag':'not_found'}},'DROPBOX_FOLDER_NOT_FOUND'],
 [409,{'.tag':'path',path:{'.tag':'not_folder'}},'DROPBOX_PATH_NOT_FOLDER'],
 [401,{'.tag':'expired_access_token'},'DROPBOX_TOKEN_EXPIRED'],
 [401,{'.tag':'invalid_access_token'},'DROPBOX_AUTH_FAILED'],
 [403,{'.tag':'missing_scope'},'DROPBOX_SCOPE_MISSING'],
 [403,{'.tag':'other'},'DROPBOX_ACCESS_DENIED'],
 [400,null,'DROPBOX_BAD_REQUEST'],[429,null,'DROPBOX_RATE_LIMITED'],[503,null,'DROPBOX_SERVICE_UNAVAILABLE'],
 [409,{'.tag':'unrecognized'},'DROPBOX_REQUEST_FAILED']
 ];
 for(const [status,error,expected] of cases){
  const r=await listFolders({role:'write',path:MATERIAL_ROOT,token:'mock-secret',fetchImpl:async()=>({ok:false,status,json:async()=>({error,error_summary:'private-path mock-secret'})})});
  assert.deepEqual(r,{ok:false,error:expected});
 }
 const failed=await listFolders({role:'write',path:MATERIAL_ROOT,token:'mock-secret',fetchImpl:async()=>{throw Error('mock-secret private-path');}});
 assert.deepEqual(failed,{ok:false,error:'DROPBOX_TRANSPORT_FAILED'});
 const denied=await listFolders({role:'write',path:QA_ROOT,token:'mock-secret',fetchImpl:async()=>{throw Error('must not call');}});
 assert.deepEqual(denied,{ok:false,error:'FOLDER_FORBIDDEN'});
});

test('C default transport preserves native Worker fetch receiver and reports parse errors safely',async()=>{
 const original=globalThis.fetch;
 let calls=0;
 try{
  globalThis.fetch=async function(u,o){
   if(this!==globalThis)throw new TypeError('Illegal invocation: incorrect this reference');
   calls++;
   return response(u.endsWith('/get_metadata')?folder(root):{has_more:false,entries:[folder(sub)]});
  };
  // No injected fetchImpl: exercises exactly the production default.
  const result=await listFolders({role:'write',path:MATERIAL_ROOT,token:'mock'});
  assert.equal(result.ok,true);assert.equal(calls,2);
  assert.deepEqual(result.folders,[{path:sub,name:'sub'}]);
 }finally{globalThis.fetch=original;}
 const badReceiver=await listFolders({role:'write',path:MATERIAL_ROOT,token:'mock',fetchImpl:async()=>{throw new TypeError('Illegal invocation: private detail');}});
 assert.deepEqual(badReceiver,{ok:false,error:'DROPBOX_FETCH_RECEIVER_ERROR'});
 const badJson=await listFolders({role:'write',path:MATERIAL_ROOT,token:'mock',fetchImpl:async()=>({ok:true,json:async()=>{throw Error('private response');}})});
 assert.deepEqual(badJson,{ok:false,error:'DROPBOX_RESPONSE_INVALID'});
});

test('C transport works with older redirect modes and refuses redirects without forwarding credentials',async()=>{
 const original=globalThis.fetch;
 try{
  const calls=[];
  globalThis.fetch=async function(u,o){
   if(o.redirect!=='manual')throw new TypeError('Unsupported redirect mode');
   calls.push(u);
   return response(u.endsWith('/get_metadata')?folder(root):{has_more:false,entries:[folder(sub)]});
  };
  assert.equal((await listFolders({role:'write',path:MATERIAL_ROOT,token:'mock'})).ok,true);
  assert.equal(calls.length,2);
  for(const status of [301,302,303,307,308]){
   const seen=[];
   const redirect=async(u,o)=>{
    seen.push(u);assert.equal(o.redirect,'manual');
    return {ok:false,status,headers:new Headers({Location:'https://outside.invalid/'})};
   };
   assert.deepEqual(await listFolders({role:'write',path:MATERIAL_ROOT,token:'mock',fetchImpl:redirect}),{ok:false,error:'DROPBOX_REDIRECT_DENIED'});
   assert.equal(seen.length,1);assert.ok(seen[0].startsWith('https://api.dropboxapi.com/'));
  }
  const uploads=[];
  const upload=async(u,o)=>{
   uploads.push(u);assert.equal(o.redirect,'manual');
   return u.endsWith('/get_metadata')?response(folder(sub)):{ok:false,status:307,headers:new Headers({Location:'https://outside.invalid/'})};
  };
  assert.deepEqual(await uploadDirectoryQa({role:'write',token:'mock',folder:sub,name:qa,base64:'QUI=',fetchImpl:upload}),{ok:false,error:'DROPBOX_REDIRECT_DENIED'});
  assert.equal(uploads.length,2);
  assert.ok(uploads.every(u=>u.startsWith('https://api.dropboxapi.com/')||u.startsWith('https://content.dropboxapi.com/')));
 }finally{globalThis.fetch=original;}
});

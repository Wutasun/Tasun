import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createMaterialDropboxCandidate} from '../tasun-api/material-dropbox-candidate.mjs';
const root='/example/material', sub=root+'/sub', name='engineering.pdf';
const url='https://www.dropbox.com/scl/fi/example/engineering.pdf?rlkey=test';
const folder=p=>({'.tag':'folder',path_lower:p,name:p.split('/').pop()});
const file=p=>({'.tag':'file',id:'id:test',name,path_lower:p+'/'+name});
const link=p=>({...file(p),url,link_permissions:{effective_audience:{'.tag':'no_one'},resolved_visibility:{'.tag':'no_one'}}});
const response=value=>({ok:true,json:async()=>value});
const settings={roleRoots:{admin:'/example',write:root},allowedExtensions:['pdf'],maxBytes:100,getToken:async()=>({ok:true,token:'mock'})};
test('candidate requires explicit policy, denies unknown roles and traversal before provider calls',async()=>{
 assert.throws(()=>createMaterialDropboxCandidate(),TypeError);
 assert.throws(()=>createMaterialDropboxCandidate({...settings,roleRoots:{admin:'/',write:root}}),TypeError);
 const c=createMaterialDropboxCandidate(settings);
 assert.equal(c.permittedFolder('write',sub),true);
 for(const p of ['/example',root+'2',root+'/../x',root+'/%2e%2e',root+'//x'])assert.equal(c.permittedFolder('write',p),false);
 let calls=0;const fetchImpl=async()=>{calls++;throw Error('unexpected');};
 assert.equal((await c.listFolders({role:'read',path:sub,fetchImpl})).ok,false);
 assert.equal((await c.uploadDirectoryFile({role:'write',folder:sub,name:'wrong.txt',base64:'QUI=',fetchImpl})).ok,false);
 assert.equal(calls,0);
});
test('candidate lists only direct authorized folders and rejects absent OAuth',async()=>{
 const c=createMaterialDropboxCandidate(settings);
 const r=await c.listFolders({role:'write',path:root,fetchImpl:async u=>response(u.endsWith('/get_metadata')?folder(root):{has_more:false,entries:[folder(sub),folder('/example/other'),folder(sub+'/deep')]})});
 assert.deepEqual(r.folders,[{path:sub,name:'sub'}]);
 const disabled=createMaterialDropboxCandidate({...settings,getToken:undefined});
 assert.deepEqual(await disabled.listFolders({role:'write',path:root,fetchImpl:async()=>{throw Error('unexpected');}}),{ok:false,error:'DROPBOX_OAUTH_UNCONFIGURED'});
});
test('candidate verifies identity, authorized path and restricted sharing',async()=>{
 const c=createMaterialDropboxCandidate(settings);
 const args={role:'write',folder:sub,name,url};
 assert.equal((await c.verifyDirectoryLink({...args,fetchImpl:async u=>response(u.endsWith('/get_shared_link_metadata')?link(sub):file(sub))})).ok,true);
 assert.equal((await c.verifyDirectoryLink({...args,fetchImpl:async()=>response({...link(sub),link_permissions:{effective_audience:{'.tag':'public'}}})})).ok,false);
 assert.equal((await c.verifyDirectoryLink({...args,fetchImpl:async()=>response(link('/example/other'))})).ok,false);
});
test('candidate upload enforces configured size and never overwrites',async()=>{
 const c=createMaterialDropboxCandidate(settings);let uploads=0;
 const fetchImpl=async(u,o)=>{
  if(u.endsWith('/files/upload')){uploads++;const a=JSON.parse(o.headers['Dropbox-API-Arg']);assert.equal(a.mode,'add');assert.equal(a.autorename,false);assert.equal(a.strict_conflict,true);return response(file(sub));}
  if(u.endsWith('/create_shared_link_with_settings')){assert.equal(JSON.parse(o.body).settings.audience['.tag'],'no_one');return response(link(sub));}
  if(u.endsWith('/get_shared_link_metadata'))return response(link(sub));
  return response(JSON.parse(o.body).path===sub?folder(sub):file(sub));
 };
 const args={role:'write',folder:sub,name,base64:'QUI=',fetchImpl};
 assert.equal((await c.uploadDirectoryFile(args)).ok,true);
 assert.equal(uploads,1);
 const small=createMaterialDropboxCandidate({...settings,maxBytes:1});
 assert.equal((await small.uploadDirectoryFile(args)).ok,false);
 assert.equal(uploads,1);
});

test('candidate discovers only server-configured role root with explicit size policy',async()=>{
 const c=createMaterialDropboxCandidate(settings);
 const r=await c.listFolders({role:'write',fetchImpl:async(u,o)=>{
  assert.equal(JSON.parse(o.body).path,root);
  return response(u.endsWith('/get_metadata')?folder(root):{has_more:false,entries:[]});
 }});
 assert.equal(r.ok,true);assert.equal(r.path,root);assert.equal(r.root,root);assert.equal(r.maxBytes,settings.maxBytes);
 assert.equal((await c.listFolders({role:'read',fetchImpl:async()=>{throw Error('unexpected');}})).ok,false);
});

test('stored-link verification derives actual name and rejects links outside policy',async()=>{
 const c=createMaterialDropboxCandidate(settings);
 const result=await c.verifyStoredLink({role:'write',url,fetchImpl:async u=>response(u.endsWith('/get_shared_link_metadata')?link(sub):file(sub))});
 assert.equal(result.ok,true);
 assert.equal((await c.verifyStoredLink({role:'write',url,fetchImpl:async()=>response(link('/example/other'))})).ok,false);
 assert.equal((await c.verifyDirectoryLink({role:'write',url,fetchImpl:async()=>{throw Error('unexpected');}})).ok,false);
});

test('create folder is one direct authorized child and never autorenames',async()=>{
 const c=createMaterialDropboxCandidate(settings);let calls=[];
 const fetchImpl=async(u,o)=>{const body=JSON.parse(o.body);calls.push([u,body]);if(u.endsWith('/get_metadata'))return response(folder(sub));assert.ok(u.endsWith('/files/create_folder_v2'));assert.deepEqual(body,{path:sub+'/new',autorename:false});return response({metadata:folder(sub+'/new')});};
 assert.deepEqual(await c.createFolder({role:'admin',path:sub,name:'new',fetchImpl}),{ok:true,path:sub+'/new',name:'new'});
 assert.equal(calls.length,2);
 for(const [role,path,name] of [['read',sub,'new'],['write','/outside','new'],['admin','/outside','new'],['admin',sub,'../x'],['admin',sub,'x/y'],['admin',sub,'..'],['admin',sub,''],['admin',sub,'%2e']]){
  assert.equal((await c.createFolder({role,path,name,fetchImpl})).ok,false);
 }
 assert.equal(calls.length,2);
 const bad=await c.createFolder({role:'admin',path:sub,name:'new',fetchImpl:async(u)=>response(u.endsWith('/get_metadata')?folder(sub):{metadata:folder('/example/other')})});
 assert.equal(bad.ok,false);
});

test('status checks exact authorized file without writing or exposing file details',async()=>{
 const c=createMaterialDropboxCandidate(settings),calls=[];
 const fetchImpl=async(u,o)=>{assert.ok(u.endsWith('/files/get_metadata'));const p=JSON.parse(o.body).path;calls.push(p);return response(p===sub?folder(sub):file(sub));};
 assert.deepEqual(await c.inspectDirectoryFile({role:'write',folder:sub,name,fetchImpl}),{ok:true,fileState:'present'});
 assert.deepEqual(calls,[sub,sub+'/'+name]);
 assert.equal((await c.inspectDirectoryFile({role:'write',folder:'/example',name,fetchImpl})).ok,false);
 assert.equal(calls.length,2);
 const missing=await c.inspectDirectoryFile({role:'write',folder:sub,name,fetchImpl:async(u,o)=>JSON.parse(o.body).path===sub?response(folder(sub)):{ok:false,status:409,json:async()=>({error:{'.tag':'path',path:{'.tag':'not_found'}}})}});
 assert.deepEqual(missing,{ok:true,fileState:'absent'});
});
test('upload distinguishes explicit conflict and sharing failure without overwriting',async()=>{
 const c=createMaterialDropboxCandidate(settings);
 const args={role:'write',folder:sub,name,base64:'QUI='};
 const conflict=await c.uploadDirectoryFile({...args,fetchImpl:async(u)=>u.endsWith('/files/upload')?{ok:false,status:409,json:async()=>({error:{'.tag':'path',path:{'.tag':'conflict'}}})}:response(folder(sub))});
 assert.deepEqual(conflict,{ok:false,error:'UPLOAD_NAME_CONFLICT',stage:'upload',uploadConfirmed:false});
 const scope=await c.uploadDirectoryFile({...args,fetchImpl:async(u)=>u.endsWith('/files/upload')?response(file(sub)):u.endsWith('/create_shared_link_with_settings')?{ok:false,status:403,json:async()=>({error:{'.tag':'missing_scope'}})}:response(folder(sub))});
 assert.deepEqual(scope,{ok:false,error:'DROPBOX_SCOPE_MISSING',stage:'share',uploadConfirmed:true});
});
test('confirmed upload may recover existing restricted link only for exact uploaded file',async()=>{
 const c=createMaterialDropboxCandidate(settings);
 for(const safe of [true,false]){
  let uploads=0,lists=0;
  const fetchImpl=async(u,o)=>{
   if(u.endsWith('/files/upload')){uploads++;return response(file(sub));}
   if(u.endsWith('/create_shared_link_with_settings'))return {ok:false,status:409,json:async()=>({error:{'.tag':'shared_link_already_exists'}})};
   if(u.endsWith('/list_shared_links')){lists++;assert.deepEqual(JSON.parse(o.body),{path:sub+'/'+name,direct_only:true});return response({links:[safe?link(sub):{...link(sub),id:'other'}],has_more:false});}
   if(u.endsWith('/get_shared_link_metadata'))return response(link(sub));
   return response(JSON.parse(o.body).path===sub?folder(sub):file(sub));
  };
  const result=await c.uploadDirectoryFile({role:'write',folder:sub,name,base64:'QUI=',fetchImpl});
  assert.equal(result.ok,safe);assert.equal(uploads,1);assert.equal(lists,1);
 }
});

test('explicit unrestricted file type policy supports binary and extensionless files without changing safety rules',async()=>{
 const c=createMaterialDropboxCandidate({...settings,allowedExtensions:'*'});
 for(const filename of ['設計圖說.pdf','報表.xlsx','現場照片.JPG','設計.dwg','模型.ifc','附件.zip','README','sample.特殊']){
  let uploads=0;
  const actual={'.tag':'file',id:'id:test',name:filename,path_lower:sub+'/'+filename.toLowerCase()};
  const shared={...actual,url:'https://www.dropbox.com/scl/fi/example/'+encodeURIComponent(filename)+'?rlkey=test',link_permissions:{effective_audience:{'.tag':'no_one'},resolved_visibility:{'.tag':'no_one'}}};
  const fetchImpl=async(u,o)=>{
   if(u.endsWith('/files/upload')){
    uploads++;const arg=JSON.parse(o.headers['Dropbox-API-Arg']);
    assert.equal(arg.path,sub+'/'+filename);assert.equal(arg.mode,'add');assert.equal(arg.autorename,false);assert.equal(arg.strict_conflict,true);
    assert.deepEqual([...o.body],[0,255,128,65]);return response(actual);
   }
   if(u.endsWith('/create_shared_link_with_settings')||u.endsWith('/get_shared_link_metadata'))return response(shared);
   return response(JSON.parse(o.body).path===sub?folder(sub):actual);
  };
  assert.equal((await c.uploadDirectoryFile({role:'write',folder:sub,name:filename,base64:'AP+AQQ==',fetchImpl})).ok,true,filename);
  assert.equal(uploads,1);
 }
 for(const filename of ['../bad.pdf','a/b.txt','a\\b.txt','bad%2f.txt','bad?.txt','bad#.txt','.','..','']){
  assert.equal((await c.uploadDirectoryFile({role:'write',folder:sub,name:filename,base64:'QUI=',fetchImpl:async()=>{throw Error('must not contact provider');}})).ok,false);
 }
 assert.equal((await c.uploadDirectoryFile({role:'read',folder:sub,name:'file.pdf',base64:'QUI=',fetchImpl:async()=>{throw Error('must not contact provider');}})).ok,false);
 assert.equal((await c.uploadDirectoryFile({role:'write',folder:sub,name:'file.pdf',base64:'',fetchImpl:async()=>{throw Error('must not contact provider');}})).ok,false);
 const restricted=createMaterialDropboxCandidate(settings);
 assert.equal((await restricted.uploadDirectoryFile({role:'write',folder:sub,name:'file.xlsx',base64:'QUI=',fetchImpl:async()=>{throw Error('must not contact provider');}})).ok,false);
});

test('50 MiB binary transfer streams bytes, verifies exact size, and never overwrites',async()=>{
 const size=52_428_800,chunkSize=1_000_000;
 let sent=0,read=0,uploadCalls=0;
 const makeFixedLengthStream=expected=>{
  let n=0;
  return new TransformStream({transform(chunk,controller){n+=chunk.byteLength;if(n>expected)throw Error('overflow');controller.enqueue(chunk);},flush(){if(n!==expected)throw Error('short');}});
 };
 const c=createMaterialDropboxCandidate({...settings,allowedExtensions:'*',maxBytes:size,makeFixedLengthStream});
 const stream=new ReadableStream({pull(controller){if(sent===size)return controller.close();const chunk=new Uint8Array(Math.min(chunkSize,size-sent));sent+=chunk.length;controller.enqueue(chunk);}});
 const actual={...file(sub),size};
 const shared={...link(sub),size};
 const fetchImpl=async(u,o)=>{
  if(u.endsWith('/files/upload')){
   uploadCalls++;assert.equal(JSON.parse(o.headers['Dropbox-API-Arg']).mode,'add');
   for await(const chunk of o.body)read+=chunk.byteLength;
   return response(actual);
  }
  if(u.endsWith('/create_shared_link_with_settings')||u.endsWith('/get_shared_link_metadata'))return response(shared);
  return response(JSON.parse(o.body).path===sub?folder(sub):actual);
 };
 assert.equal((await c.uploadDirectoryFile({role:'write',folder:sub,name,stream,size,fetchImpl})).ok,true);
 assert.equal(read,size);assert.equal(uploadCalls,1);
 for(const badSize of [0,size+1]){
  const result=await c.uploadDirectoryFile({role:'write',folder:sub,name,size:badSize,stream:new ReadableStream(),fetchImpl:async()=>{throw Error('must not contact provider');}});
  assert.equal(result.ok,false);
 }
 const short=new ReadableStream({start(c){c.enqueue(Uint8Array.of(1));c.close();}});
 const result=await c.uploadDirectoryFile({role:'write',folder:sub,name,stream:short,size:2,fetchImpl:async(u,o)=>{
  if(u.endsWith('/files/upload')){for await(const chunk of o.body){};return response(actual);}
  return response(folder(sub));
 }});
 assert.equal(result.ok,false);
});


test('Write can create an authorized child; Admin-only deletion check is read-only and fail-closed',async()=>{
 const c=createMaterialDropboxCandidate(settings);const calls=[];
 let entries=[],more=false;
 const fetchImpl=async(u,o)=>{
  const body=JSON.parse(o.body);calls.push(u);
  if(u.endsWith('/get_metadata'))return response(folder(body.path));
  if(u.endsWith('/create_folder_v2'))return response({metadata:folder(body.path)});
  if(u.endsWith('/list_folder'))return response({entries,has_more:more});
  throw Error('no destructive endpoint allowed');
 };
 assert.equal((await c.createFolder({role:'write',path:sub,name:'new',fetchImpl})).ok,true);
 const before=calls.length;
 for(const [role,path] of [['write',sub],['read',sub],['admin','/example'],['admin',root],['admin','/outside']])assert.equal((await c.checkFolderDeletion({role,path,fetchImpl})).ok,false);
 assert.equal(calls.length,before);
 entries=[file(sub)];assert.equal((await c.checkFolderDeletion({role:'admin',path:sub,fetchImpl})).error,'FOLDER_DELETE_NOT_EMPTY');
 entries=[folder(sub+'/child')];assert.equal((await c.checkFolderDeletion({role:'admin',path:sub,fetchImpl})).error,'FOLDER_DELETE_NOT_EMPTY');
 entries=[];more=true;assert.equal((await c.checkFolderDeletion({role:'admin',path:sub,fetchImpl})).error,'FOLDER_LIST_INCOMPLETE');
 more=false;assert.deepEqual(await c.checkFolderDeletion({role:'admin',path:sub,fetchImpl}),{ok:true,empty:true,deletionEnabled:false});
 assert.equal(calls.some(u=>u.includes('delete')),false);
});


test('official untagged create_folder_v2 response requires exact tagged metadata readback without repeating create',async()=>{
 const c=createMaterialDropboxCandidate(settings);
 const path=sub+'/new',id='id:fixture-created-folder';
 for(const mode of ['ok','wrong-id','file','wrong-path','wrong-name','missing-id','provider-error']){
  const calls=[];
  const fetchImpl=async(u,o)=>{
   const body=JSON.parse(o.body);calls.push([u.split('/').at(-1),body.path]);
   if(u.endsWith('/create_folder_v2')){
    assert.equal(body.autorename,false);assert.equal(body.path,path);
    return response({metadata:{id:mode==='missing-id'?undefined:id,name:'new',path_lower:path}});
   }
   assert.ok(u.endsWith('/get_metadata'));
   if(body.path===sub)return response(folder(sub));
   assert.equal(body.path,path);
   if(mode==='provider-error')return {ok:false,status:429,json:async()=>({})};
   return response({...folder(path),id:mode==='wrong-id'?'id:other':id,'.tag':mode==='file'?'file':'folder',path_lower:mode==='wrong-path'?'/example/outside':path,name:mode==='wrong-name'?'other':'new'});
  };
  const result=await c.createFolder({role:'write',path:sub,name:'new',fetchImpl});
  assert.equal(result.ok,mode==='ok',mode);
  assert.equal(calls.filter(x=>x[0]==='create_folder_v2').length,1);
  if(mode!=='missing-id')assert.equal(calls.filter(x=>x[0]==='get_metadata').length,2);
  if(mode==='provider-error')assert.equal(result.error,'DROPBOX_RATE_LIMITED');
 }
});

test('OAuth failures propagate fixed categories only and never contact Dropbox data endpoints',async()=>{
 let calls=0;
 const fetchImpl=async()=>{calls++;throw Error('unexpected data endpoint');};
 const operations=c=>[
  c.listFolders({role:'write',path:root,fetchImpl}),
  c.createFolder({role:'write',path:root,name:'new',fetchImpl}),
  c.checkFolderDeletion({role:'admin',path:sub,fetchImpl}),
  c.inspectDirectoryFile({role:'write',folder:sub,name:'fixture.pdf',fetchImpl}),
  c.uploadDirectoryFile({role:'write',folder:sub,name:'fixture.pdf',base64:'QUI=',fetchImpl}),
  c.verifyDirectoryLink({role:'write',folder:sub,name:'fixture.pdf',url:'https://www.dropbox.com/scl/fi/fixture/fixture.pdf',fetchImpl}),
  c.verifyStoredLink({role:'write',url:'https://www.dropbox.com/scl/fi/fixture/fixture.pdf',fetchImpl})
 ];
 for(const [credential,expected] of [
  [{ok:false,error:'DROPBOX_OAUTH_CLIENT_REJECTED',token:'fixture-secret'},'DROPBOX_OAUTH_CLIENT_REJECTED'],
  [{ok:false,error:'DROPBOX_OAUTH_REAUTH_REQUIRED'},'DROPBOX_OAUTH_REAUTH_REQUIRED'],
  [{ok:false,error:'DROPBOX_OAUTH_TIMEOUT'},'DROPBOX_OAUTH_TIMEOUT'],
  [{ok:false,error:'DROPBOX_OAUTH_RESPONSE_INVALID'},'DROPBOX_OAUTH_RESPONSE_INVALID'],
  [{ok:false,error:'fixture-secret'},'DROPBOX_OAUTH_UNAVAILABLE'],
  [{ok:true,token:'invalid token'},'DROPBOX_OAUTH_UNAVAILABLE']
 ]){
  const c=createMaterialDropboxCandidate({...settings,getToken:async()=>credential});
  for(const result of await Promise.all(operations(c)))assert.deepEqual(result,{ok:false,error:expected});
 }
 const thrown=createMaterialDropboxCandidate({...settings,getToken:async()=>{throw Error('fixture-secret');}});
 for(const result of await Promise.all(operations(thrown)))assert.deepEqual(result,{ok:false,error:'DROPBOX_OAUTH_UNAVAILABLE'});
 assert.equal(calls,0);
});


test('existing attachment adoption is read-only, verifies exact content, path, identity and restricted link',async()=>{
 const c=createMaterialDropboxCandidate(settings),contentHash='a'.repeat(64),actual={...file(sub),size:25,content_hash:contentHash,rev:'fixture-rev'};
 for(const mode of ['ok','mismatch','missing-hash','wrong-size','wrong-id','public','incomplete','changed-after-link']){
  let reads=0;const calls=[];
  const fetchImpl=async(u,o)=>{
   const route=u.split('/').at(-1),body=JSON.parse(o.body);calls.push(route);
   if(route==='get_metadata'){
    if(body.path===sub)return response(folder(sub));
    assert.equal(body.path,sub+'/'+name);reads++;
    return response({...actual,...(mode==='mismatch'||mode==='changed-after-link'&&reads>1?{content_hash:'b'.repeat(64)}:mode==='missing-hash'?{content_hash:undefined}:mode==='wrong-size'?{size:26}:{})});
   }
   if(route==='list_shared_links')return response({has_more:mode==='incomplete',links:[mode==='public'?{...link(sub),link_permissions:{effective_audience:{'.tag':'public'}}}:link(sub)]});
   if(route==='get_shared_link_metadata')return response({...link(sub),...(mode==='wrong-id'?{id:'other'}:{})});
   throw Error('unexpected provider mutation');
  };
  const result=await c.adoptExistingDirectoryFile({role:'write',folder:sub,name,size:25,contentHash,fetchImpl});
  assert.equal(result.ok,mode==='ok',mode);
  if(mode==='ok'){assert.equal(result.adoptedExisting,true);assert.equal(result.contentMatched,true);assert.equal(result.url,url);}
  assert.ok(calls.every(x=>['get_metadata','list_shared_links','get_shared_link_metadata'].includes(x)));
 }
 let calls=0;const fetchImpl=async()=>{calls++;throw Error('unexpected');};
 for(const args of [{role:'read'},{folder:'/outside'},{name:'../qa.pdf'},{size:101},{contentHash:'invalid'}]){
  assert.equal((await c.adoptExistingDirectoryFile({role:'write',folder:sub,name,size:25,contentHash,fetchImpl,...args})).ok,false);
 }
 assert.equal(calls,0);
});


test('official-only restricted link creation after matching hash, complete listing and fresh authority; no file or ACL mutation',async()=>{
 const hash='a'.repeat(64),actual={...file(sub),size:25,content_hash:hash,rev:'rev-1'};
 for(const mode of ['create','reuse','conflict-reuse','conflict-public','incomplete','mismatch','changed','denied','scope','public-response','wrong-id','wrong-path','verify-mismatch','network','default-off']){
  const enabled=mode!=='default-off',c=createMaterialDropboxCandidate({...settings,allowExistingRestrictedLinkCreation:enabled});
  let creates=0,reads=0,lists=0,rechecks=0;const calls=[];
  const fetchImpl=async(u,o)=>{
   const route=u.split('/').at(-1),body=JSON.parse(o.body);calls.push(route);
   if(route==='get_metadata'){
    if(body.path===sub)return response(folder(sub));
    assert.equal(body.path,sub+'/'+name);reads++;
    return response({...actual,...(mode==='mismatch'||mode==='changed'&&reads>1||mode==='verify-mismatch'&&creates?{content_hash:'b'.repeat(64)}:{})});
   }
   if(route==='list_shared_links'){
    lists++;return response({has_more:mode==='incomplete',links:mode==='reuse'||mode==='conflict-reuse'&&lists>1?[link(sub)]:mode==='conflict-public'?[{...link(sub),link_permissions:{effective_audience:{'.tag':'public'}}}]:[]});
   }
   if(route==='create_shared_link_with_settings'){
    creates++;assert.equal(body.path,actual.id);assert.deepEqual(body.settings,{audience:{'.tag':'no_one'}});
    if(mode.startsWith('conflict'))return {ok:false,status:409,json:async()=>({error:{'.tag':'shared_link_already_exists'}})};
    if(mode==='scope')return {ok:false,status:403,json:async()=>({error:{'.tag':'missing_scope'}})};
    if(mode==='network')throw Error('fixture network');
    return response({...link(sub),...(mode==='public-response'?{link_permissions:{effective_audience:{'.tag':'public'}}}:mode==='wrong-id'?{id:'id:other'}:mode==='wrong-path'?{path_lower:'/outside/engineering.pdf'}:{})});
   }
   if(route==='get_shared_link_metadata')return response(link(sub));
   throw Error('unexpected provider mutation');
  };
  const result=await c.adoptExistingDirectoryFile({role:'write',folder:sub,name,size:25,contentHash:hash,fetchImpl,recheckAuthority:async()=>{rechecks++;return mode!=='denied';}});
  assert.equal(result.ok,['create','reuse','conflict-reuse'].includes(mode),mode);
  assert.equal(creates,['create','conflict-reuse','conflict-public','scope','public-response','wrong-id','wrong-path','verify-mismatch','network'].includes(mode)?1:0,mode);
  if(mode==='create'){assert.equal(result.contentMatched,true);assert.equal(result.adoptedExisting,true);assert.equal(result.url,url);assert.equal(rechecks,1);}
  if(mode==='scope')assert.equal(result.error,'DROPBOX_SCOPE_MISSING');
  if(mode==='incomplete')assert.equal(result.error,'ATTACHMENT_LINK_LIST_INCOMPLETE');
  assert.ok(calls.every(x=>['get_metadata','list_shared_links','get_shared_link_metadata','create_shared_link_with_settings'].includes(x)),mode);
 }
});


// Dropbox documents alternative effective_audience / resolved_visibility fields.
// Only actual no_one is sufficient; requested visibility never proves access.
test('official adoption accepts actual resolved no_one when effective audience is absent, never conflicting or requested-only',async()=>{
 const hash='a'.repeat(64),actual={...file(sub),size:25,content_hash:hash,rev:'rev-1'};
 const noOne={'.tag':'no_one'},pub={'.tag':'public'};
 for(const [mode,permissions,expected] of [
  ['resolved-only',{resolved_visibility:noOne},true],
  ['effective-only',{effective_audience:noOne},true],
  ['both',{effective_audience:noOne,resolved_visibility:noOne},true],
  ['conflict',{effective_audience:pub,resolved_visibility:noOne},false],
  ['reverse-conflict',{effective_audience:noOne,resolved_visibility:pub},false],
  ['requested-only',{requested_visibility:noOne},false],
  ['public',{resolved_visibility:pub},false],
  ['invalid-effective',{effective_audience:{},resolved_visibility:noOne},false],
  ['missing',{},false]
 ]){
  const c=createMaterialDropboxCandidate({...settings,allowExistingRestrictedLinkCreation:true});
  const providerLink={...link(sub),link_permissions:permissions};
  let creates=0;
  const fetchImpl=async(u,o)=>{
   const route=u.split('/').at(-1),body=JSON.parse(o.body);
   if(route==='get_metadata')return response(body.path===sub?folder(sub):actual);
   if(route==='get_shared_link_metadata')return response(providerLink);
   if(route==='list_shared_links')return response({has_more:false,links:[providerLink]});
   if(route==='create_shared_link_with_settings'){creates++;return {ok:false,status:409,json:async()=>({error:{'.tag':'shared_link_already_exists'}})};}
   throw Error('unexpected provider operation');
  };
  const out=await c.adoptExistingDirectoryFile({role:'write',folder:sub,name,size:25,contentHash:hash,preferredUrl:url,fetchImpl,recheckAuthority:async()=>true});
  assert.equal(out.ok,expected,mode);
  assert.equal(creates,expected?0:1,mode);
  if(!expected)assert.equal(out.error,'ATTACHMENT_RESTRICTED_LINK_CONFLICT',mode);
  assert.equal((await c.verifyDirectoryLink({role:'write',folder:sub,name,url,expectedContentHash:hash,expectedSize:25,fetchImpl})).ok,expected,mode);
 }
 const legacy=createMaterialDropboxCandidate(settings);
 assert.equal((await legacy.verifyDirectoryLink({role:'write',folder:sub,name,url,fetchImpl:async u=>response(u.endsWith('/get_shared_link_metadata')?{...link(sub),link_permissions:{resolved_visibility:noOne}}:actual)})).ok,false);
});
test('official adoption verifies newly created resolved-only link independently and rejects invalid create response',async()=>{
 const hash='a'.repeat(64),actual={...file(sub),size:25,content_hash:hash,rev:'rev-1'};
 for(const mode of ['resolved-only','public','incomplete','metadata-changed']){
  const c=createMaterialDropboxCandidate({...settings,allowExistingRestrictedLinkCreation:true});let creates=0,reads=0;
  const providerLink={...link(sub),link_permissions:{resolved_visibility:{'.tag':mode==='public'?'public':'no_one'}}};
  const fetchImpl=async(u,o)=>{
   const route=u.split('/').at(-1),body=JSON.parse(o.body);
   if(route==='get_metadata'){if(body.path===sub)return response(folder(sub));reads++;return response({...actual,...(mode==='metadata-changed'&&reads>2?{content_hash:'b'.repeat(64)}:{})});}
   if(route==='list_shared_links')return response({has_more:mode==='incomplete',links:[]});
   if(route==='create_shared_link_with_settings'){creates++;assert.equal(body.settings.audience['.tag'],'no_one');return response(providerLink);}
   if(route==='get_shared_link_metadata')return response(providerLink);
   throw Error('unexpected provider operation');
  };
  const out=await c.adoptExistingDirectoryFile({role:'write',folder:sub,name,size:25,contentHash:hash,fetchImpl,recheckAuthority:async()=>true});
  assert.equal(out.ok,mode==='resolved-only',mode);
  assert.equal(creates,mode==='incomplete'?0:1,mode);
  if(mode==='incomplete')assert.equal(out.error,'ATTACHMENT_LINK_LIST_INCOMPLETE');
  if(mode==='public')assert.equal(out.error,'ATTACHMENT_CREATED_LINK_UNVERIFIED');
  if(mode==='metadata-changed')assert.equal(out.error,'ATTACHMENT_CONTENT_MISMATCH');
 }
});

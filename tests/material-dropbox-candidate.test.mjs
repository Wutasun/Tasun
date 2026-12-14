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
 assert.deepEqual(await c.createFolder({role:'write',path:sub,name:'new',fetchImpl}),{ok:true,path:sub+'/new',name:'new'});
 assert.equal(calls.length,2);
 for(const [role,path,name] of [['read',sub,'new'],['write','/example','new'],['write',sub,'../x'],['write',sub,'x/y'],['write',sub,'..'],['write',sub,''],['write',sub,'%2e']]){
  assert.equal((await c.createFolder({role,path,name,fetchImpl})).ok,false);
 }
 assert.equal(calls.length,2);
 const bad=await c.createFolder({role:'write',path:sub,name:'new',fetchImpl:async(u)=>response(u.endsWith('/get_metadata')?folder(sub):{metadata:folder('/example/other')})});
 assert.equal(bad.ok,false);
});

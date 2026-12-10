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

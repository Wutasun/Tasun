// C: isolated synthetic QA namespace, never browse the account root.
export const QA_ROOT='/Tasun-C-QA';
export const MATERIAL_ROOT=QA_ROOT+'/材料';
const tag=x=>x?.['.tag'];
const fail=error=>({ok:false,error});
const lower=s=>s.toLowerCase();
// Keep the Workers native fetch receiver intact when injecting the testable transport.
const workerFetch=(input,init)=>globalThis.fetch(input,init);
// Older Workers compatibility dates do not support redirect:error.
// Manual redirects must never be followed, especially with Authorization.
function safeFailure(code){const e=new Error('DROPBOX_REQUEST_FAILED');e.safeCode=code;return e;}
const qaName=s=>typeof s==='string' && /^Tasun-B1-QA-[0-9]{8}(?:-[A-Za-z0-9-]{1,32})?\.txt$/i.test(s);
function validPath(s){
 return typeof s==='string' && s.length<=1024 && s.startsWith('/') &&
   !/[\\%?#\x00-\x1f\x7f]/.test(s) &&
   s.slice(1).split('/').every(p=>p && p!=='.' && p!=='..' && p===p.trim() && p===p.normalize('NFC'));
}
function within(path,root){return lower(path)===lower(root)||lower(path).startsWith(lower(root)+'/');}
export function permittedFolder(role,path){
 const root=role==='admin'?QA_ROOT:role==='write'?MATERIAL_ROOT:null;
 return !!root && validPath(path) && within(path,root);
}
function fileUrl(s){
 try{const u=new URL(s);return u.origin==='https://www.dropbox.com'&&!u.username&&!u.password&&!u.hash&&/^\/(?:scl\/fi|s)\/[^/]+\/[^/]+\/?$/.test(u.pathname)?u.href:'';}catch{return '';}
}
function restricted(m){return tag(m?.link_permissions?.effective_audience)==='no_one'&&(!m.link_permissions.resolved_visibility||tag(m.link_permissions.resolved_visibility)==='no_one');}
function parent(path){return path.slice(0,path.lastIndexOf('/'));}
async function rpc(token,route,body,fetchImpl){
 let r;
 try{r=await fetchImpl('https://api.dropboxapi.com/2/'+route,{method:'POST',redirect:'manual',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)});}
 catch(e){throw safeFailure(e instanceof TypeError&&/illegal invocation/i.test(e.message)?'DROPBOX_FETCH_RECEIVER_ERROR':'DROPBOX_TRANSPORT_FAILED');}
 if(r.status>=300&&r.status<400)throw safeFailure('DROPBOX_REDIRECT_DENIED');
 if(!r.ok){
  // Classify only known provider tags. Never expose raw Dropbox response, path, or token.
  let code='DROPBOX_REQUEST_FAILED';
  if(r.status===401)code='DROPBOX_AUTH_FAILED';
  else if(r.status===403)code='DROPBOX_ACCESS_DENIED';
  else if(r.status===429)code='DROPBOX_RATE_LIMITED';
  else if(r.status>=500)code='DROPBOX_SERVICE_UNAVAILABLE';
  else if(r.status===400)code='DROPBOX_BAD_REQUEST';
  if(r.status===401||r.status===403||r.status===409){
   let payload;try{payload=await r.json();}catch{}
   const error=payload?.error,kind=tag(error);
   if(kind==='missing_scope')code='DROPBOX_SCOPE_MISSING';
   else if(kind==='expired_access_token')code='DROPBOX_TOKEN_EXPIRED';
   else if(kind==='invalid_access_token')code='DROPBOX_AUTH_FAILED';
   else if(kind==='path'&&tag(error.path)==='not_found')code='DROPBOX_FOLDER_NOT_FOUND';
   else if(kind==='path'&&tag(error.path)==='not_folder')code='DROPBOX_PATH_NOT_FOLDER';
   else if(kind==='path'&&tag(error.path)==='restricted_content')code='DROPBOX_ACCESS_DENIED';
  }
  throw safeFailure(code);
 }
 try{return await r.json();}catch{throw safeFailure('DROPBOX_RESPONSE_INVALID');}
}
async function resolveOperationToken(token,getToken){
 if(typeof getToken!=='function')return token?{ok:true,token}:fail('DROPBOX_UNCONFIGURED');
 // OAuth mode must never fall back to the expired legacy static token.
 return getToken();
}
export async function listFolders({role,path,token,getToken,fetchImpl=workerFetch}){
 if(!permittedFolder(role,path))return fail('FOLDER_FORBIDDEN');
 const credential=await resolveOperationToken(token,getToken);
 if(!credential.ok)return credential;
 token=credential.token;
 try{
  const m=await rpc(token,'files/get_metadata',{path},fetchImpl);
  if(tag(m)!=='folder'||typeof m.path_lower!=='string'||!permittedFolder(role,m.path_lower)||lower(m.path_lower)!==lower(path))return fail('FOLDER_UNVERIFIED');
  const r=await rpc(token,'files/list_folder',{path:m.path_lower,recursive:false,include_deleted:false,limit:200},fetchImpl);
  if(!r||!Array.isArray(r.entries)||r.has_more!==false)return fail('FOLDER_LIST_INCOMPLETE');
  const folders=r.entries.filter(x=>tag(x)==='folder'&&permittedFolder(role,x.path_lower)&&lower(parent(x.path_lower))===lower(path)).map(x=>({path:x.path_lower,name:x.name}));
  return {ok:true,path:m.path_lower,folders,root:role==='admin'?QA_ROOT:MATERIAL_ROOT};
 }catch(e){
  const codes=['DROPBOX_AUTH_FAILED','DROPBOX_ACCESS_DENIED','DROPBOX_RATE_LIMITED','DROPBOX_SERVICE_UNAVAILABLE','DROPBOX_BAD_REQUEST','DROPBOX_SCOPE_MISSING','DROPBOX_TOKEN_EXPIRED','DROPBOX_FOLDER_NOT_FOUND','DROPBOX_PATH_NOT_FOLDER','DROPBOX_REQUEST_FAILED','DROPBOX_FETCH_RECEIVER_ERROR','DROPBOX_TRANSPORT_FAILED','DROPBOX_RESPONSE_INVALID','DROPBOX_REDIRECT_DENIED'];
  return fail(codes.includes(e?.safeCode)?e.safeCode:'FOLDER_UNAVAILABLE');
 }
}
export async function verifyDirectoryLink({role,token,getToken,url,name,folder,fetchImpl=workerFetch}){
 const link=fileUrl(url);
 if(!link||!qaName(name))return fail('QA_FILE_REQUIRED');
 if(folder!==undefined&&!permittedFolder(role,folder))return fail('FOLDER_FORBIDDEN');
 if(!['admin','write'].includes(role))return fail('FOLDER_FORBIDDEN');
 const credential=await resolveOperationToken(token,getToken);
 if(!credential.ok)return credential;
 token=credential.token;
 try{
  const m=await rpc(token,'sharing/get_shared_link_metadata',{url:link},fetchImpl);
  if(tag(m)!=='file'||fileUrl(m.url)!==link||!restricted(m)||!qaName(m.name)||m.name!==name||typeof m.id!=='string'||!m.id||!validPath(m.path_lower))return fail('LINK_UNVERIFIED');
  const p=parent(m.path_lower);
  if(!permittedFolder(role,p)||(folder!==undefined&&lower(folder)!==lower(p))||lower(m.path_lower)!==lower(p+'/'+name))return fail('FOLDER_FORBIDDEN');
  const actual=await rpc(token,'files/get_metadata',{path:m.path_lower},fetchImpl);
  if(tag(actual)!=='file'||actual.id!==m.id||actual.path_lower!==m.path_lower||actual.name!==name)return fail('LINK_UNVERIFIED');
  return {ok:true,url:link,audience:'no_one',folder:p};
 }catch{return fail('LINK_UNVERIFIED');}
}
// C only creates synthetic files under the authorized isolated namespace. Never overwrite.
export async function uploadDirectoryQa({role,token,getToken,folder,name,base64,fetchImpl=workerFetch}){
 if(!permittedFolder(role,folder))return fail('FOLDER_FORBIDDEN');
 if(!qaName(name)||typeof base64!=='string'||!base64||base64.length>90000||!/^[A-Za-z0-9+/]+={0,2}$/.test(base64))return fail('QA_FILE_REQUIRED');
 const credential=await resolveOperationToken(token,getToken);
 if(!credential.ok)return credential;
 token=credential.token;
 let uploaded=false;
 try{
  const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
  if(!bytes.length||bytes.length>65536)return fail('QA_FILE_REQUIRED');
  const m=await rpc(token,'files/get_metadata',{path:folder},fetchImpl);
  if(tag(m)!=='folder'||!permittedFolder(role,m.path_lower)||lower(m.path_lower)!==lower(folder))return fail('FOLDER_UNVERIFIED');
  const path=m.path_lower+'/'+name;
  const arg=JSON.stringify({path,mode:'add',autorename:false,mute:true,strict_conflict:true}).replace(/[\u007f-\uffff]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
  const response=await fetchImpl('https://content.dropboxapi.com/2/files/upload',{method:'POST',redirect:'manual',headers:{Authorization:'Bearer '+token,'Content-Type':'application/octet-stream','Dropbox-API-Arg':arg},body:bytes});
  if(response.status>=300&&response.status<400)return fail('DROPBOX_REDIRECT_DENIED');
  if(!response.ok)return fail('UPLOAD_FAILED_OR_CONFLICT');
  uploaded=true;
  const file=await response.json();
  if(tag(file)&&tag(file)!=='file'||file.path_lower!==lower(path)||file.name!==name||!file.id)return fail('UPLOAD_METADATA_UNVERIFIED');
  const share=await rpc(token,'sharing/create_shared_link_with_settings',{path:file.id,settings:{audience:{'.tag':'no_one'}}},fetchImpl);
  const link=fileUrl(share.url);
  if(!link||share.id!==file.id||!restricted(share))return fail('UPLOADED_LINK_UNVERIFIED');
  return await verifyDirectoryLink({role,token,url:link,name,folder,fetchImpl});
 }catch{return fail(uploaded?'UPLOADED_LINK_UNVERIFIED':'UPLOAD_FAILED');}
}

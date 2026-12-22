// Candidate only: not wired to any Worker route. Explicit server-side policy is required.
import {safeMaterialOAuthError} from './material-dropbox-oauth-candidate.mjs';
const tag=x=>x?.['.tag'];
const fail=error=>({ok:false,error});
const lower=s=>s.toLowerCase();
// Keep the Workers native fetch receiver intact when injecting the testable transport.
const workerFetch=(input,init)=>globalThis.fetch(input,init);
// Older Workers compatibility dates do not support redirect:error.
// Manual redirects must never be followed, especially with Authorization.
function safeFailure(code){const e=new Error('DROPBOX_REQUEST_FAILED');e.safeCode=code;return e;}
function validPath(s){
 return typeof s==='string' && s.length<=1024 && s.startsWith('/') &&
   !/[\\%?#\x00-\x1f\x7f]/.test(s) &&
   s.slice(1).split('/').every(p=>p && p!=='.' && p!=='..' && p===p.trim() && p===p.normalize('NFC'));
}
function within(path,root){return lower(path)===lower(root)||lower(path).startsWith(lower(root)+'/');}
// Shared provider credentials require disjoint page roots, including both role scopes.
export function disjointDropboxRoots(first,second){
 return validPath(first)&&validPath(second)&&!within(first,second)&&!within(second,first);
}
function fileUrl(s){
 try{const u=new URL(s);return u.origin==='https://www.dropbox.com'&&!u.username&&!u.password&&!u.hash&&/^\/(?:scl\/fi|s)\/[^/]+\/[^/]+\/?$/.test(u.pathname)?u.href:'';}catch{return '';}
}
function restrictedAudience(m,allowResolvedOnly=false){const p=m?.link_permissions;if(!p)return false;if(allowResolvedOnly!==true)return tag(p.effective_audience)==='no_one'&&(!p.resolved_visibility||tag(p.resolved_visibility)==='no_one');if(p.effective_audience!==undefined)return tag(p.effective_audience)==='no_one'&&(p.resolved_visibility===undefined||tag(p.resolved_visibility)==='no_one');return tag(p.resolved_visibility)==='no_one';}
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
   if(kind==='shared_link_already_exists')code='DROPBOX_LINK_ALREADY_EXISTS';
   else if(kind==='missing_scope')code='DROPBOX_SCOPE_MISSING';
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
export function createMaterialDropboxCandidate({roleRoots,allowedExtensions,maxBytes,getToken,allowExistingRestrictedLinkCreation=false,makeFixedLengthStream=size=>new FixedLengthStream(size)}={}){
 if(!roleRoots||!validPath(roleRoots.admin)||!validPath(roleRoots.write)||!within(roleRoots.write,roleRoots.admin))throw new TypeError('Explicit authorized roots required');
 const anyExtension=allowedExtensions==='*';
 if(!anyExtension&&(!Array.isArray(allowedExtensions)||!allowedExtensions.length||!allowedExtensions.every(x=>typeof x==='string'&&/^[a-z0-9]{1,12}$/.test(x))))throw new TypeError('Explicit allowed extensions required');
 if(!Number.isSafeInteger(maxBytes)||maxBytes<1||maxBytes>Math.floor(Number.MAX_SAFE_INTEGER/4))throw new TypeError('Explicit size limit required');
 const roots=Object.freeze({admin:roleRoots.admin,write:roleRoots.write});
 // Dropbox may return either actual effective audience or actual resolved visibility.
 // Only the official-document opt-in accepts resolved-only no_one; reject conflicts.
 const restricted=m=>restrictedAudience(m,allowExistingRestrictedLinkCreation===true);
 const extensions=new Set(anyExtension?[]:allowedExtensions);
 function permittedFolder(role,path){
  return (role==='admin'||role==='write')&&validPath(path)&&within(path,roots[role]);
 }
 function allowedName(name){
  return typeof name==='string'&&name.length<=255&&validPath('/'+name)&&!name.includes('/')&&(anyExtension||(name.lastIndexOf('.')>0&&extensions.has(name.slice(name.lastIndexOf('.')+1).toLowerCase())));
 }
async function resolveOperationToken(){
 if(typeof getToken!=='function')return fail('DROPBOX_OAUTH_UNCONFIGURED');
 try {
  const credential=await getToken();
  if(credential?.ok===false)return fail(safeMaterialOAuthError(credential.error));
  if(credential?.ok!==true || typeof credential.token!=='string' || !credential.token || /[\x00-\x20\x7f]/.test(credential.token)) return fail('DROPBOX_OAUTH_UNAVAILABLE');
  return {ok:true,token:credential.token};
 } catch { return fail('DROPBOX_OAUTH_UNAVAILABLE'); }
}
async function listFolders({role,path,fetchImpl=workerFetch}){
 if(path===undefined&&['admin','write'].includes(role))path=roots[role];
 if(!permittedFolder(role,path))return fail('FOLDER_FORBIDDEN');
 const credential=await resolveOperationToken();
 if(!credential.ok)return credential;
 const token=credential.token;
 try{
  const m=await rpc(token,'files/get_metadata',{path},fetchImpl);
  if(tag(m)!=='folder'||typeof m.path_lower!=='string'||!permittedFolder(role,m.path_lower)||lower(m.path_lower)!==lower(path))return fail('FOLDER_UNVERIFIED');
  const r=await rpc(token,'files/list_folder',{path:m.path_lower,recursive:false,include_deleted:false,limit:200},fetchImpl);
  if(!r||!Array.isArray(r.entries)||r.has_more!==false)return fail('FOLDER_LIST_INCOMPLETE');
  const folders=r.entries.filter(x=>tag(x)==='folder'&&permittedFolder(role,x.path_lower)&&lower(parent(x.path_lower))===lower(path)).map(x=>({path:x.path_lower,name:x.name}));
  return {ok:true,path:m.path_lower,folders,root:roots[role],maxBytes};
 }catch(e){
  const codes=['DROPBOX_AUTH_FAILED','DROPBOX_ACCESS_DENIED','DROPBOX_RATE_LIMITED','DROPBOX_SERVICE_UNAVAILABLE','DROPBOX_BAD_REQUEST','DROPBOX_SCOPE_MISSING','DROPBOX_TOKEN_EXPIRED','DROPBOX_FOLDER_NOT_FOUND','DROPBOX_PATH_NOT_FOLDER','DROPBOX_REQUEST_FAILED','DROPBOX_FETCH_RECEIVER_ERROR','DROPBOX_TRANSPORT_FAILED','DROPBOX_RESPONSE_INVALID','DROPBOX_REDIRECT_DENIED'];
  return fail(codes.includes(e?.safeCode)?e.safeCode:'FOLDER_UNAVAILABLE');
 }
}
// Create exactly one child inside the authorized root. Never overwrite or autorename.
async function createFolder({role,path,name,fetchImpl=workerFetch}){
 if(!permittedFolder(role,path))return fail('FOLDER_FORBIDDEN');
 if(typeof name!=='string'||name.length>255||name.includes('/')||!validPath('/'+name)||!validPath(path+'/'+name))return fail('FOLDER_NAME_INVALID');
 const credential=await resolveOperationToken();
 if(!credential.ok)return credential;
 try{
  const m=await rpc(credential.token,'files/get_metadata',{path},fetchImpl);
  if(tag(m)!=='folder'||!permittedFolder(role,m.path_lower)||lower(m.path_lower)!==lower(path))return fail('FOLDER_UNVERIFIED');
  const child=m.path_lower+'/'+name;
  if(!permittedFolder(role,child))return fail('FOLDER_FORBIDDEN');
  const result=await rpc(credential.token,'files/create_folder_v2',{path:child,autorename:false},fetchImpl);
  const created=result?.metadata;
  // create_folder_v2 returns concrete FolderMetadata, not the Metadata union.
  // Its official success response has no .tag. Verify the exact returned folder
  // with a separate read rather than guessing its type or repeating creation.
  if(!created||(tag(created)!==undefined&&tag(created)!=='folder')||!permittedFolder(role,created.path_lower)||lower(created.path_lower)!==lower(child)||created.name!==name)return fail('FOLDER_CREATE_UNCONFIRMED');
  if(tag(created)===undefined){
   if(typeof created.id!=='string'||!created.id.startsWith('id:')||created.id.length<=3)return fail('FOLDER_CREATE_UNCONFIRMED');
   const actual=await rpc(credential.token,'files/get_metadata',{path:child},fetchImpl);
   if(tag(actual)!=='folder'||actual.id!==created.id||actual.name!==name||!permittedFolder(role,actual.path_lower)||lower(actual.path_lower)!==lower(child))return fail('FOLDER_CREATE_UNCONFIRMED');
  }
  return {ok:true,path:created.path_lower,name:created.name};
 }catch(e){
  return fail(['DROPBOX_SCOPE_MISSING','DROPBOX_ACCESS_DENIED','DROPBOX_AUTH_FAILED','DROPBOX_TOKEN_EXPIRED','DROPBOX_RATE_LIMITED','DROPBOX_SERVICE_UNAVAILABLE','DROPBOX_TRANSPORT_FAILED','DROPBOX_FOLDER_NOT_FOUND','DROPBOX_PATH_NOT_FOLDER','DROPBOX_BAD_REQUEST'].includes(e?.safeCode)?e.safeCode:'FOLDER_CREATE_UNCONFIRMED');
 }
}
// Deletion is deliberately fail-closed: Dropbox has no atomic empty-folder delete.
async function checkFolderDeletion({role,path,fetchImpl=workerFetch}){
 if(role!=='admin')return fail('FOLDER_DELETE_ADMIN_REQUIRED');
 if(!permittedFolder(role,path))return fail('FOLDER_FORBIDDEN');
 if(Object.values(roots).some(r=>within(r,path)))return fail('FOLDER_DELETE_ROOT_FORBIDDEN');
 const credential=await resolveOperationToken();if(!credential.ok)return credential;
 try{
  const m=await rpc(credential.token,'files/get_metadata',{path},fetchImpl);
  if(tag(m)!=='folder'||!permittedFolder(role,m.path_lower)||lower(m.path_lower)!==lower(path))return fail('FOLDER_UNVERIFIED');
  const r=await rpc(credential.token,'files/list_folder',{path:m.path_lower,recursive:false,include_deleted:false,limit:200},fetchImpl);
  if(!r||!Array.isArray(r.entries)||r.has_more!==false)return fail('FOLDER_LIST_INCOMPLETE');
  if(r.entries.length)return fail('FOLDER_DELETE_NOT_EMPTY');
  return {ok:true,empty:true,deletionEnabled:false};
 }catch(e){return fail('FOLDER_DELETE_CHECK_UNCONFIRMED');}
}
async function verifyDirectoryLink(args){return verifyLink(args,true);}
// Merge verification derives the file name from provider metadata, never from client input.
async function verifyStoredLink({role,url,fetchImpl=workerFetch}){return verifyLink({role,url,fetchImpl},false);}
async function verifyLink({role,url,name,folder,expectedFileId,expectedContentHash,expectedSize,fetchImpl=workerFetch},requireName){
 const compareContent=expectedContentHash!==undefined||expectedSize!==undefined;
 if(compareContent&&(!/^[a-f0-9]{64}$/.test(expectedContentHash||'')||!Number.isSafeInteger(expectedSize)||expectedSize<1||expectedSize>maxBytes))return fail('ATTACHMENT_FILE_REQUIRED');
 const link=fileUrl(url);
 if(!link||(requireName&&!allowedName(name)))return fail('ATTACHMENT_FILE_REQUIRED');
 if(folder!==undefined&&!permittedFolder(role,folder))return fail('FOLDER_FORBIDDEN');
 if(!['admin','write'].includes(role))return fail('FOLDER_FORBIDDEN');
 const credential=await resolveOperationToken();
 if(!credential.ok)return credential;
 const token=credential.token;
 try{
  const m=await rpc(token,'sharing/get_shared_link_metadata',{url:link},fetchImpl);
  if(tag(m)!=='file'||fileUrl(m.url)!==link||!restricted(m)||!allowedName(m.name)||(requireName&&m.name!==name)||typeof m.id!=='string'||!m.id||(expectedFileId!==undefined&&m.id!==expectedFileId)||!validPath(m.path_lower))return fail('LINK_UNVERIFIED');
  name=m.name;
  const p=parent(m.path_lower);
  if(!permittedFolder(role,p)||(folder!==undefined&&lower(folder)!==lower(p))||lower(m.path_lower)!==lower(p+'/'+name))return fail('FOLDER_FORBIDDEN');
  const actual=await rpc(token,'files/get_metadata',{path:m.path_lower},fetchImpl);
  if(tag(actual)!=='file'||actual.id!==m.id||actual.path_lower!==m.path_lower||actual.name!==name)return fail('LINK_UNVERIFIED');
  if(compareContent&&(actual.size!==expectedSize||actual.content_hash!==expectedContentHash))return fail('ATTACHMENT_CONTENT_MISMATCH');
  return {ok:true,url:link,audience:'no_one',folder:p,...(compareContent?{contentMatched:true}:{})};
 }catch(e){return fail(e?.safeCode||'LINK_UNVERIFIED');}
}
// Read-only diagnosis: presence is not proof of this upload or permission to attach.
async function inspectDirectoryFile({role,folder,name,fetchImpl=workerFetch}){
 if(!permittedFolder(role,folder))return fail('FOLDER_FORBIDDEN');
 if(!allowedName(name))return fail('ATTACHMENT_FILE_REQUIRED');
 const credential=await resolveOperationToken();
 if(!credential.ok)return credential;
 try{
  const m=await rpc(credential.token,'files/get_metadata',{path:folder},fetchImpl);
  if(tag(m)!=='folder'||!permittedFolder(role,m.path_lower)||lower(m.path_lower)!==lower(folder))return fail('FOLDER_UNVERIFIED');
  try{
   const actual=await rpc(credential.token,'files/get_metadata',{path:m.path_lower+'/'+name},fetchImpl);
   if(tag(actual)==='file'&&actual.name===name&&typeof actual.id==='string'&&actual.id&&actual.path_lower===lower(m.path_lower+'/'+name))return {ok:true,fileState:'present'};
   return {ok:true,fileState:'occupied'};
  }catch(e){if(e?.safeCode==='DROPBOX_FOLDER_NOT_FOUND')return {ok:true,fileState:'absent'};return fail(e?.safeCode||'FILE_STATUS_UNCONFIRMED');}
 }catch(e){return fail(e?.safeCode||'FILE_STATUS_UNCONFIRMED');}
}
async function restrictedLinkListing(token,file,fetchImpl){
 const listing=await rpc(token,'sharing/list_shared_links',{path:file.path_lower,direct_only:true},fetchImpl);
 if(!Array.isArray(listing?.links)||listing.has_more!==false)return {complete:false,link:null};
 return {complete:true,link:listing.links.find(m=>tag(m)==='file'&&m.id===file.id&&m.path_lower===file.path_lower&&restricted(m)&&fileUrl(m.url))||null};
}
async function existingRestrictedLink(token,file,fetchImpl){return (await restrictedLinkListing(token,file,fetchImpl)).link;}
// Explicit recovery defaults to read-only. Only official-document server bindings
// may opt into creating a no_one pointer; never change existing sharing, upload or delete.
// Dropbox content_hash is SHA-256 of concatenated per-4MiB SHA-256 digests.
async function adoptExistingDirectoryFile({role,folder,name,size,contentHash,preferredUrl,recheckAuthority,fetchImpl=workerFetch}){
 if(!permittedFolder(role,folder))return fail('FOLDER_FORBIDDEN');
 if(!allowedName(name)||!validPath(folder+'/'+name)||!Number.isSafeInteger(size)||size<1||size>maxBytes||typeof contentHash!=='string'||!/^[a-f0-9]{64}$/.test(contentHash))return fail('ATTACHMENT_FILE_REQUIRED');
 const credential=await resolveOperationToken();if(!credential.ok)return credential;
 try{
  const token=credential.token,m=await rpc(token,'files/get_metadata',{path:folder},fetchImpl);
  if(tag(m)!=='folder'||!permittedFolder(role,m.path_lower)||lower(m.path_lower)!==lower(folder))return fail('FOLDER_UNVERIFIED');
  const path=lower(m.path_lower+'/'+name),actual=await rpc(token,'files/get_metadata',{path:m.path_lower+'/'+name},fetchImpl);
  if(tag(actual)!=='file'||actual.path_lower!==path||actual.name!==name||typeof actual.id!=='string'||!actual.id)return fail('ATTACHMENT_EXISTING_UNVERIFIED');
  if(actual.size!==size||actual.content_hash!==contentHash)return fail('ATTACHMENT_CONTENT_MISMATCH');
  // Prefer the already-persisted restricted link; avoid unnecessary row changes.
  const preferred=fileUrl(preferredUrl);
  if(preferred){const verified=await verifyLink({role,url:preferred,name,folder,expectedFileId:actual.id,expectedContentHash:contentHash,expectedSize:size,fetchImpl},true);if(verified.ok&&verified.contentMatched===true)return {...verified,adoptedExisting:true};}
  const listing=await restrictedLinkListing(token,actual,fetchImpl);
  let share=listing.link;
  if(!share){
   if(allowExistingRestrictedLinkCreation!==true)return fail('ATTACHMENT_EXISTING_LINK_UNAVAILABLE');
   if(!listing.complete)return fail('ATTACHMENT_LINK_LIST_INCOMPLETE');
   // Recheck current file identity and content after the complete list, and
   // fresh row/page/session authority immediately before the only mutation.
   const current=await rpc(token,'files/get_metadata',{path:actual.path_lower},fetchImpl);
   if(tag(current)!=='file'||current.id!==actual.id||current.path_lower!==path||current.name!==name)return fail('ATTACHMENT_EXISTING_UNVERIFIED');
   if(current.size!==size||current.content_hash!==contentHash)return fail('ATTACHMENT_CONTENT_MISMATCH');
   if(typeof actual.rev!=='string'||!actual.rev||current.rev!==actual.rev)return fail('ATTACHMENT_EXISTING_UNVERIFIED');
   if(typeof recheckAuthority!=='function'||await recheckAuthority()!==true)return fail('ATTACHMENT_FORBIDDEN');
   try{share=await rpc(token,'sharing/create_shared_link_with_settings',{path:actual.id,settings:{audience:{'.tag':'no_one'}}},fetchImpl);}
   catch(e){
    if(e?.safeCode!=='DROPBOX_LINK_ALREADY_EXISTS')throw e;
    // One read-only reconciliation of a concurrent creation, never change a
    // public link, retry creation, or fall back to a broader audience.
    const afterConflict=await restrictedLinkListing(token,actual,fetchImpl);
    if(!afterConflict.complete)return fail('ATTACHMENT_LINK_LIST_INCOMPLETE');
    share=afterConflict.link;
    if(!share)return fail('ATTACHMENT_RESTRICTED_LINK_CONFLICT');
   }
   if(tag(share)!=='file'||share.id!==actual.id||share.path_lower!==path||share.name!==name||!restricted(share)||!fileUrl(share.url))return fail('ATTACHMENT_CREATED_LINK_UNVERIFIED');
  }
  const verified=await verifyLink({role,url:share.url,name,folder,expectedFileId:actual.id,expectedContentHash:contentHash,expectedSize:size,fetchImpl},true);
  return verified.ok&&verified.contentMatched===true?{...verified,adoptedExisting:true}:verified;
 }catch(e){return fail(e?.safeCode||'ATTACHMENT_EXISTING_UNVERIFIED');}
}
// Never overwrite or automatically rename an existing attachment.
async function uploadDirectoryFile({role,folder,name,base64,stream,size,fetchImpl=workerFetch}){
 if(!permittedFolder(role,folder))return fail('FOLDER_FORBIDDEN');
 const streaming=stream!==undefined;
 if(!allowedName(name)||!validPath(folder+'/'+name))return fail('ATTACHMENT_FILE_REQUIRED');
 if(streaming){
  if(base64!==undefined||!stream||typeof stream.pipeTo!=='function'||!Number.isSafeInteger(size)||size<1||size>maxBytes)return fail('ATTACHMENT_FILE_REQUIRED');
 }else if(typeof base64!=='string'||!base64||base64.length>4*Math.ceil(Math.min(maxBytes,5*1024*1024)/3)||!/^[A-Za-z0-9+/]+={0,2}$/.test(base64))return fail('ATTACHMENT_FILE_REQUIRED');
 const credential=await resolveOperationToken();
 if(!credential.ok)return credential;
 const token=credential.token;
 let uploaded=false,stage='folder',pumpAbort=null;
 try{
  const bytes=streaming?null:Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
  if(!streaming&&(!bytes.length||bytes.length>Math.min(maxBytes,5*1024*1024)))return fail('ATTACHMENT_FILE_REQUIRED');
  const m=await rpc(token,'files/get_metadata',{path:folder},fetchImpl);
  if(tag(m)!=='folder'||!permittedFolder(role,m.path_lower)||lower(m.path_lower)!==lower(folder))return fail('FOLDER_UNVERIFIED');
  const path=m.path_lower+'/'+name;
  const arg=JSON.stringify({path,mode:'add',autorename:false,mute:true,strict_conflict:true}).replace(/[\u007f-\uffff]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
  stage='upload';
  let uploadBody=bytes,pump=null;
  if(streaming){
   // Workers FixedLengthStream supplies the outgoing Content-Length and rejects
   // any excess or short input. No full-file Base64 conversion or buffering.
   const fixed=makeFixedLengthStream(size);
   pumpAbort=new AbortController();
   pump=stream.pipeTo(fixed.writable,{signal:pumpAbort.signal}).then(()=>true,()=>false);
   uploadBody=fixed.readable;
  }
  const response=await fetchImpl('https://content.dropboxapi.com/2/files/upload',{method:'POST',redirect:'manual',headers:{Authorization:'Bearer '+token,'Content-Type':'application/octet-stream','Dropbox-API-Arg':arg},body:uploadBody});
  if(streaming&&response.ok&&!(await pump))return {...fail('UPLOAD_LENGTH_UNVERIFIED'),stage,uploadConfirmed:false};
  if(response.status>=300&&response.status<400)return fail('DROPBOX_REDIRECT_DENIED');
  if(!response.ok){
   let code='UPLOAD_FAILED_OR_CONFLICT';
   if(response.status===409){
    let payload;try{payload=await response.json();}catch{}
    if(tag(payload?.error)==='path'&&tag(payload.error.path)==='conflict')code='UPLOAD_NAME_CONFLICT';
   }else if(response.status===401)code='DROPBOX_AUTH_FAILED';
   else if(response.status===403)code='DROPBOX_ACCESS_DENIED';
   else if(response.status===429)code='DROPBOX_RATE_LIMITED';
   else if(response.status>=500)code='DROPBOX_SERVICE_UNAVAILABLE';
   return {...fail(code),stage:'upload',uploadConfirmed:false};
  }
  uploaded=true;stage='metadata';
  const file=await response.json();
  if(tag(file)&&tag(file)!=='file'||file.path_lower!==lower(path)||file.name!==name||!file.id||(streaming&&file.size!==size))return {...fail('UPLOAD_METADATA_UNVERIFIED'),stage,uploadConfirmed:true};
  stage='share';
  let share;
  try{share=await rpc(token,'sharing/create_shared_link_with_settings',{path:file.id,settings:{audience:{'.tag':'no_one'}}},fetchImpl);}
  catch(e){
   if(e?.safeCode!=='DROPBOX_LINK_ALREADY_EXISTS')throw e;
   // Only after THIS upload was confirmed: read existing restricted link; never alter access.
   share=await existingRestrictedLink(token,file,fetchImpl);
  }
  const link=fileUrl(share?.url);
  if(!link||share.id!==file.id||!restricted(share))return {...fail('UPLOADED_LINK_UNVERIFIED'),stage,uploadConfirmed:true};
  stage='verify';
  const verified=await verifyLink({role,url:link,name,folder,fetchImpl,expectedFileId:file.id},true);
  return verified.ok?verified:{...verified,stage,uploadConfirmed:true};
 }catch(e){return {...fail(e?.safeCode||(uploaded?'UPLOADED_LINK_UNVERIFIED':'UPLOAD_FAILED')),stage,uploadConfirmed:uploaded};}
 finally{if(pumpAbort)pumpAbort.abort();}
}

 return Object.freeze({permittedFolder,listFolders,createFolder,checkFolderDeletion,inspectDirectoryFile,adoptExistingDirectoryFile,verifyDirectoryLink,verifyStoredLink,uploadDirectoryFile});
}

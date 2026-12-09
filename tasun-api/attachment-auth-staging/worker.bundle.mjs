// Generated staging-only bundle; source blobs:
// storage.mjs 7d972df6af632dfdbad52c4d75fce668b44015ad
// vault.mjs dd8146cae6394c1fcc9c3464ac7b7b207d521c30
// worker.mjs ad664e9639cb8d6366c442e6f61adcb474b3e4a4
// Dedicated staging credential DB only. Never bind the engineering DB.
function createStorage(db){
 if(!db||typeof db.prepare!=='function')throw Error('missing credential storage');
 return Object.freeze({
  async read(id){
   const r=await db.prepare('SELECT version, revoked, iv, ciphertext, tag FROM attachment_grants WHERE principal = ?').bind(id).first();
   return r?{version:r.version,revoked:r.revoked===1,iv:r.iv,ciphertext:r.ciphertext,tag:r.tag}:null;
  },
  async compareAndSwap(id,expected,value){
   if(!Number.isSafeInteger(expected)||expected<0||value.version!==expected+1)throw Error('invalid version');
   const fields=[value.version,value.revoked?1:0,value.revoked?null:value.iv,value.revoked?null:value.ciphertext,value.revoked?null:value.tag];
   const result=expected===0
    ?await db.prepare('INSERT INTO attachment_grants (principal,version,revoked,iv,ciphertext,tag) VALUES (?,?,?,?,?,?) ON CONFLICT(principal) DO NOTHING').bind(id,...fields).run()
    :await db.prepare('UPDATE attachment_grants SET version=?,revoked=?,iv=?,ciphertext=?,tag=? WHERE principal=? AND version=?').bind(...fields,id,expected).run();
   if(!result.success)throw Error('credential storage failed');
   return result.meta.changes===1;
  }
 });
}

// Staging only; key supplied through a dedicated Worker secret, never from browser.
const enc=new TextEncoder(),dec=new TextDecoder();
const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b)));
const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function createVault(env){
 if(env.ATTACHMENT_ENV!=='staging'||!env.ATTACHMENT_GRANTS||!env.ATTACHMENT_VAULT_KEY)throw Error('vault unavailable');
 const raw=bytes(env.ATTACHMENT_VAULT_KEY);
 if(raw.length!==32)throw Error('vault unavailable');
 const key=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt','decrypt']);raw.fill(0);
 const storage=createStorage(env.ATTACHMENT_GRANTS);
 const aad=(id,v)=>enc.encode(JSON.stringify(['tasun-dropbox-b2-v2','staging',id,v]));
 async function seal(id,v,token){
  if(typeof token!=='string'||!token||token.length>8192)throw Error('invalid grant');
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const encrypted=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(id,v),tagLength:128},key,enc.encode(token)));
  return {version:v,revoked:false,iv:b64(iv),ciphertext:b64(encrypted.slice(0,-16)),tag:b64(encrypted.slice(-16))};
 }
 return Object.freeze({
  async read(id){const r=await storage.read(id);if(!r||r.revoked)return null;const c=bytes(r.ciphertext),t=bytes(r.tag),data=new Uint8Array(c.length+t.length);data.set(c);data.set(t,c.length);return {version:r.version,refreshToken:dec.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(r.iv),additionalData:aad(id,r.version),tagLength:128},key,data))};},
  async version(id){return (await storage.read(id))?.version||0;},
  async grant(id,token,v){return storage.compareAndSwap(id,v,await seal(id,v+1,token));},
  async isVersion(id,v){const r=await storage.read(id);return !!r&&!r.revoked&&r.version===v;},
  async replaceIfVersion(id,v,token){const r=await storage.read(id);if(!r||r.revoked||r.version!==v)return false;return storage.compareAndSwap(id,v,await seal(id,v+1,token));},
  async revoke(id){for(let i=0;i<8;i++){const v=(await storage.read(id))?.version||0;if(await storage.compareAndSwap(id,v,{version:v+1,revoked:true}))return;}throw Error('revocation contention');}
 });
}

const origin='https://fix-material-dropbox-pkce-20.tasun-g3-pr104-preview.pages.dev';
const authority='https://tasun-worker-staging.wutasun.workers.dev/api/tasun/me';
const redirect=origin+'/dropbox-attachment-callback.html';
const app='9wyaszrqob5ha9d';
const scopes='files.metadata.read files.content.write sharing.read sharing.write';
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store','Access-Control-Allow-Origin':origin,'Vary':'Origin','Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type, X-Attachment-Args','X-Content-Type-Options':'nosniff'}});
class Failure extends Error{
 constructor(code,status){
  super(code);this.status=status;
  /** @type {unknown} */
  this.dropboxError=null;
 }
}
async function identity(request,env){
 const token=request.headers.get('Authorization')||'';
 if(!/^Bearer [^\s]+$/.test(token)||token.length>8192)throw new Failure('UNAUTH',401);
 if(!env.TASUN_STAGING_AUTH||typeof env.TASUN_STAGING_AUTH.fetch!=='function')throw new Failure('AUTH_UNAVAILABLE',503);
 let r;
 try{r=await env.TASUN_STAGING_AUTH.fetch(new Request(authority,{method:'GET',headers:{Authorization:token},redirect:'manual'}));}catch(e){
  const name=['TypeError','Error','DOMException','RangeError'].includes(e?.name)?e.name:'Other';
  const message=typeof e?.message==='string'?e.message:'';
  const category=/redirect/i.test(message)?'REDIRECT':/service binding|service.*not found|no such service/i.test(message)?'BINDING':/invalid.*url|invalid.*request|unsupported/i.test(message)?'REQUEST':/timeout|timed out/i.test(message)?'TIMEOUT':/network|connection/i.test(message)?'NETWORK':'OTHER';
  console.warn(JSON.stringify({event:'B2_AUTH_CALL_FAILED',stage:'service_fetch',name,category}));
  throw new Failure('AUTH_REQUEST_FAILED',503);
 }
 if(r.status>=300&&r.status<400)throw new Failure('AUTH_REQUEST_FAILED',503);
 if(r.status>=500){
  console.warn(JSON.stringify({event:'B2_AUTH_CALL_FAILED',stage:'upstream_response',status:r.status}));
  throw new Failure('AUTH_REQUEST_FAILED',503);
 }
 if(!r.ok)throw new Failure('UNAUTH',401);
 const me=await r.json();
 if(me.ok!==true||typeof me.user!=='string'||!me.user||!['admin','write'].includes(me.role)||!Number.isFinite(me.exp)||me.exp<=Date.now())throw new Failure('FORBIDDEN',403);
 if(me.role==='write'){
  const snapshot=await env.TASUN_STAGING_AUTH.fetch(new Request(new URL('/api/auth/public',authority),{method:'GET',headers:{Authorization:token},redirect:'manual'}));
  if(snapshot.status>=300&&snapshot.status<400)throw new Failure('PERMISSION_UNAVAILABLE',503);
  if(!snapshot.ok)throw new Failure('PERMISSION_UNAVAILABLE',503);
  const payload=await snapshot.json();
  if(payload.ok!==true||!materialAllowed(payload.data,me.user))throw new Failure('PAGE_FORBIDDEN',403);
 }
 return {user:me.user,role:me.role};
}
function materialAllowed(data,user){
 const users=data?.permMatrix?.users;
 if(!users||typeof users!=='object'||Array.isArray(users)||!Array.isArray(data.auth))return false;
 const own=(o,k)=>o!=null&&Object.prototype.hasOwnProperty.call(o,k);
 const rows=data.auth.filter(r=>r?.user===user);
 if(rows.length!==1||rows[0].role!=='write'||rows[0].enabled!==1)return false;
 const aliases=Array.isArray(data.legacyMatrixAliases)?data.legacyMatrixAliases.filter(a=>a?.name===user):[];
 if(aliases.length>1||(own(users,user)&&aliases.length))return false;
 const key=own(users,user)?user:aliases[0]?.key;
 if(typeof key!=='string'||!own(users,key))return false;
 const entry=users[key],flags=[];
 for(const page of ['汐東文件管理表.html','xidong-doc-manager']){
  const p=entry?.[page];
  if(own(p,'xidong_material_inspection_control'))flags.push(p.xidong_material_inspection_control);
 }
 return flags.length>0&&flags.every(v=>v===true||v===1);
}
async function exchange(params){
 const r=await fetch('https://api.dropboxapi.com/oauth2/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({...params,client_id:app}),redirect:'manual'});
 if(r.status>=300&&r.status<400)throw new Failure('DROPBOX_RESPONSE',502);
 if(!r.ok)throw new Failure('DROPBOX_REAUTHORIZE',409);
 const t=await r.json();
 if(typeof t.access_token!=='string'||!t.access_token||!Number.isFinite(t.expires_in)||t.expires_in<=0)throw new Failure('DROPBOX_RESPONSE',502);
 if(t.scope&&scopes.split(' ').some(s=>!t.scope.split(' ').includes(s)))throw new Failure('DROPBOX_SCOPE',403);
 return t;
}
function asciiJson(obj){return JSON.stringify(obj).replace(/[\u007f-\uffff]/g,c=>"\\u"+c.charCodeAt(0).toString(16).padStart(4,"0"));}
function safeLink(link,existingPublic=false){
 try{
  const u=new URL(link.url);
  const p=link.link_permissions||{};
  const visibility=p.resolved_visibility&&p.resolved_visibility[".tag"];
  const audience=p.effective_audience&&p.effective_audience[".tag"];
  if(u.protocol!=="https:"||u.hostname!=="www.dropbox.com"||u.username||u.password||u.port||!/^\/(?:scl\/fi|s)\/[^/]+\/[^/]+\/?$/.test(u.pathname))return "";
  const access=p.link_access_level&&p.link_access_level[".tag"];
  if(existingPublic&&visibility==="public"&&audience==="public"&&access==="viewer")return u.href;
  const restrictedVisibility=["team_only","shared_folder_only","no_one"];
  const restrictedAudience=["members","team","no_one"];
  if(visibility&&!restrictedVisibility.includes(visibility))return "";
  if(audience&&!restrictedAudience.includes(audience))return "";
  if(!visibility&&!audience)return "";
  if(access&&access!=="viewer")return "";
  return u.href;
 }catch(_e){return "";}
}

const materialRoot='/捷運汐止東湖線監造專案/施工查驗/材料';
const maxBytes=150000000,chunkBytes=8*1024*1024;
function segment(s){return typeof s==='string'&&s.length>0&&s.length<=255&&s===s.trim()&&s!=='.'&&s!=='..'&&!/[\/\\\x00-\x1f\x7f]/.test(s);}
function inRoot(path,file=false){
 if(typeof path!=='string'||path.length>4096||!path.startsWith('/')||!path.slice(1).split('/').every(segment))return false;
 const p=path.toLowerCase(),root=materialRoot.toLowerCase();
 return (p===root&&!file)||p.startsWith(root+'/');
}
function checkedPath(path,file=false){if(!inRoot(path,file))throw new Failure('PATH_FORBIDDEN',403);return path;}
function samePath(a,b){return typeof a==='string'&&typeof b==='string'&&a.toLowerCase()===b.toLowerCase();}
async function readBounded(req,limit){
 const len=req.headers.get('Content-Length');if(len!==null&&(!/^\d+$/.test(len)||Number(len)>limit))throw new Failure('SIZE_LIMIT',413);
 if(!req.body)return new Uint8Array(0);
 const reader=req.body.getReader(),chunks=[];let size=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit){await reader.cancel();throw new Failure('SIZE_LIMIT',413);}chunks.push(value);}}
 finally{reader.releaseLock();}
 const result=new Uint8Array(size);let off=0;for(const c of chunks){result.set(c,off);off+=c.byteLength;}return result;
}
async function bodyJson(req,binary){try{const s=binary?req.headers.get('X-Attachment-Args'):new TextDecoder().decode(await readBounded(req,16384));if(!s||s.length>16384)throw Error();return JSON.parse(s);}catch(e){if(e instanceof Failure)throw e;throw new Failure('BAD_INPUT',400);}}
function metadata(result,kind,expected){
 if(!result||result['.tag']&&result['.tag']!==kind||typeof result.id!=='string'||!result.id||!inRoot(result.path_display,kind==='file')||(expected&&!samePath(result.path_display,expected)))throw new Failure('PATH_FORBIDDEN',403);
 return {id:result.id,name:result.name,path_display:result.path_display,path_lower:result.path_display.toLowerCase()};
}
// Staging-only folder conflict diagnostics: never log raw provider bodies, paths, credentials or IDs.
function logFolderConflict(endpoint,problem){
 if(!['files/get_metadata','files/list_folder','files/list_folder/continue'].includes(endpoint))return;
 const allowed=['path','path_lookup','not_found','not_folder','not_file','restricted_content','malformed_path','locked','unsupported_content_type','reset','other','internal_error'];
 const tag=value=>allowed.includes(value)?value:'unknown';
 const top=tag(problem?.['.tag']);
 const detail=top==='path'||top==='path_lookup'?tag(problem?.[top]?.['.tag']):'unknown';
 console.warn(JSON.stringify({event:'B3_FOLDER_CONFLICT',endpoint,status:409,tag:top,detail}));
}
function dropboxClient(token,guard,diagnoseFolders=false){
 async function call(endpoint,arg,bytes){
  await guard();
  const headers={Authorization:'Bearer '+token,'Content-Type':bytes!==undefined?'application/octet-stream':'application/json'};
  if(bytes!==undefined)headers['Dropbox-API-Arg']=asciiJson(arg);
  const r=await fetch((bytes!==undefined?'https://content.dropboxapi.com/2/':'https://api.dropboxapi.com/2/')+endpoint,{method:'POST',headers,body:bytes!==undefined?bytes:JSON.stringify(arg),redirect:'manual'});
  if(!r.ok){const e=new Failure(r.status===409?'DROPBOX_CONFLICT':r.status===401?'DROPBOX_REAUTHORIZE':'DROPBOX_RESPONSE',r.status===409||r.status===401?409:502);if(r.status===409){try{e.dropboxError=(await r.json()).error;}catch(_){}if(diagnoseFolders)logFolderConflict(endpoint,e.dropboxError);}throw e;}
  if(endpoint==='files/upload_session/append_v2')return {};
  return r.json();
 }
 async function folder(path){checkedPath(path);const r=await call('files/get_metadata',{path,include_deleted:false});if(r['.tag']!=='folder')throw new Failure('FOLDER_REQUIRED',409);return metadata(r,'folder',path);}
 async function existingFile(path){checkedPath(path,true);const r=await call('files/get_metadata',{path,include_deleted:false});if(r['.tag']!=='file')throw new Failure('FILE_REQUIRED',409);return metadata(r,'file',path);}
 async function folders(path){
  const base=await folder(path);let data=await call('files/list_folder',{path:base.path_display,recursive:false,include_deleted:false}),out=[];
  for(let i=0;;i++){
   if(!Array.isArray(data.entries))throw new Failure('DROPBOX_RESPONSE',502);
   for(const e of data.entries){if(e['.tag']==='folder'&&inRoot(e.path_display)&&samePath(e.path_display.slice(0,e.path_display.lastIndexOf('/')),base.path_display))out.push({name:e.name,path:e.path_display,id:e.id});}
   if(!data.has_more)break;if(i>=9||typeof data.cursor!=='string')throw new Failure('FOLDER_LIMIT',409);
   data=await call('files/list_folder/continue',{cursor:data.cursor});
  }return out;
 }
 async function createFolder(path,name){if(!segment(name))throw new Failure('BAD_INPUT',400);const base=await folder(path);const dest=base.path_display+'/'+name;checkedPath(dest);const r=await call('files/create_folder_v2',{path:dest,autorename:false});return metadata(r.metadata,'folder',dest);}
 async function upload(path,name,bytes){if(!segment(name))throw new Failure('BAD_INPUT',400);const base=await folder(path);const dest=base.path_display+'/'+name;checkedPath(dest,true);const r=await call('files/upload',{path:dest,mode:{'.tag':'add'},autorename:true,mute:false,strict_conflict:false},bytes);return uploaded(r,base);}
 function uploaded(r,base){const m=metadata(r,'file');if(!samePath(m.path_display.slice(0,m.path_display.lastIndexOf('/')),base.path_display))throw new Failure('PATH_FORBIDDEN',403);return m;}
 async function start(path,name,bytes){if(!segment(name))throw new Failure('BAD_INPUT',400);await folder(path);return call('files/upload_session/start',{close:false},bytes);}
 async function append(id,offset,bytes){await call('files/upload_session/append_v2',{cursor:{session_id:id,offset},close:false},bytes);return {};}
 async function finish(path,name,id,offset,bytes){if(!segment(name))throw new Failure('BAD_INPUT',400);const base=await folder(path);const dest=base.path_display+'/'+name;checkedPath(dest,true);const r=await call('files/upload_session/finish',{cursor:{session_id:id,offset},commit:{path:dest,mode:{'.tag':'add'},autorename:true,mute:false,strict_conflict:false}},bytes);return uploaded(r,base);}
 async function share(file){

  if(!file||!file.id)throw Error("缺少已上傳檔案識別碼。");
  const tag=x=>{const t=typeof x==="string"?x:x&&x[".tag"];return typeof t==="string"&&/^[a-z_]{1,60}$/.test(t)?t:"missing";};
  let link, candidates=[], reason="none", settingsReason="";
  const path=file.path_display||file.id;
  try{link=await call("sharing/create_shared_link_with_settings",{path,settings:{audience:{".tag":"no_one"},access:{".tag":"viewer"}}});candidates.push(link);}
  catch(e){
   if(e.status!==409||!e.dropboxError)throw e;
   const problem=e.dropboxError||{};
   reason=tag(problem);
   if(reason==="settings_error")settingsReason=tag(problem.settings_error);
   const existing=problem.shared_link_already_exists;
   if(reason==="shared_link_already_exists"&&existing&&existing.metadata)candidates.push(existing.metadata);
   // Do not silently reinterpret arbitrary conflicts as an existing link.
   // A read-only list lookup is safe even when a creation policy rejected the request.
   let data=await call("sharing/list_shared_links",{path,direct_only:true});
   for(;;){
    if(Array.isArray(data.links))candidates.push(...data.links);
    if(!data.has_more||!data.cursor)break;
    data=await call("sharing/list_shared_links",{cursor:data.cursor});
   }
  }
  const matches=x=>x&&x[".tag"]!=="folder"&&(x.id?x.id===file.id:((file.path_lower&&x.path_lower===file.path_lower)||(typeof file.path_display==="string"&&x.path_lower===file.path_display.toLowerCase())));
  // A successful create is scoped to the requested file; list/409 candidates must identify it.
  const eligible=candidates.filter(x=>x===link||matches(x));
  const url=eligible.map(x=>safeLink(x)).find(Boolean)||eligible.filter(x=>x!==link&&reason==="shared_link_already_exists"&&matches(x)).map(x=>safeLink(x,true)).find(Boolean);
  if(!url){
   const details=candidates.slice(0,8).map(x=>{const p=(x&&x.link_permissions)||{};return "visibility="+tag(p.resolved_visibility)+", audience="+tag(p.effective_audience)+", access="+tag(p.link_access_level)+", fileMatch="+(x===link||matches(x)?"yes":"no");});
   throw new Failure("SHARE_POLICY",409);
  }
  return url;
 }

 return {folders,createFolder,upload,start,append,finish,existingFile,share};
}
const ticketEnc=new TextEncoder();
const ticketB64=b=>btoa(String.fromCharCode(...b)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const unb64=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
async function ticketKey(raw){const base=await crypto.subtle.importKey('raw',Uint8Array.from(raw,c=>c.charCodeAt(0)),'HKDF',false,['deriveKey']);return crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:ticketEnc.encode('Tasun-B3'),info:ticketEnc.encode('upload-session-v1')},base,{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);}
async function signTicket(key,value){const body=ticketB64(ticketEnc.encode(JSON.stringify(value)));return body+'.'+ticketB64(new Uint8Array(await crypto.subtle.sign('HMAC',key,ticketEnc.encode(body))));}
async function verifyTicket(key,ticket,id,version){try{if(typeof ticket!=='string'||ticket.length>12000)throw Error();const parts=ticket.split('.');if(parts.length!==2||!await crypto.subtle.verify('HMAC',key,unb64(parts[1]),ticketEnc.encode(parts[0])))throw Error();const v=JSON.parse(new TextDecoder().decode(unb64(parts[0])));if(v.user!==id||v.version!==version||v.exp<=Date.now()||!inRoot(v.path)||!segment(v.name)||!Number.isSafeInteger(v.offset)||!Number.isSafeInteger(v.size)||v.offset<0||v.offset>v.size||v.size>maxBytes||typeof v.sid!=='string'||!v.sid)throw Error();return v;}catch(_){throw new Failure('UPLOAD_TICKET',403);}}

export default {async fetch(request,env){
 if(env.ATTACHMENT_ENV!=='staging'||env.ATTACHMENT_ENABLED!=='1')return json({ok:false,error:'DISABLED'},503);
 if(request.headers.get('Origin')!==origin)return json({ok:false,error:'ORIGIN'},403);
 if(request.method==='OPTIONS')return json(null,200);
 if(request.method!=='POST')return json({ok:false,error:'METHOD'},405);
 try{
  const path=new URL(request.url).pathname;
  if(!path.startsWith('/b3/'))return json({ok:false,error:'B3_REQUIRED'},403);
  const op=path.slice(4);
  if(!['grant-version','exchange','refresh','revoke','folders','create-folder','existing-file','share','upload','upload-start','upload-append','upload-finish'].includes(op))return json({ok:false,error:'NOT_FOUND'},404);
  const principal=await identity(request,env),id=principal.user;
  if(op==='create-folder'&&principal.role!=='admin')throw new Failure('ADMIN_REQUIRED',403);
  const binary=['upload','upload-start','upload-append','upload-finish'].includes(op);
  const b=await bodyJson(request,binary);
  if(!b||typeof b!=='object'||Array.isArray(b))throw new Failure('BAD_INPUT',400);
  if(['folders','create-folder','existing-file','share','upload','upload-start'].includes(op))checkedPath(b.path,['existing-file','share'].includes(op));
  if(['upload','upload-start','create-folder'].includes(op)&&!segment(b.name))throw new Failure('BAD_INPUT',400);
  if(!env.ATTACHMENT_GRANTS||typeof env.ATTACHMENT_GRANTS.prepare!=='function')throw new Failure('VAULT_UNAVAILABLE',503);
  let raw;
  try{raw=atob(env.ATTACHMENT_VAULT_KEY||'');if(raw.length!==32)throw Error('invalid');}catch(_){throw new Failure('VAULT_KEY_INVALID',503);}
  let vault;
  try{vault=await createVault(env);}catch(_){throw new Failure('VAULT_UNAVAILABLE',503);}
  const recheck=async()=>{const p=await identity(request,env);if(p.user!==id||p.role!==principal.role)throw new Failure('UNAUTH',401);};
  if(op==='grant-version')return json({ok:true,version:await vault.version(id)});
  if(op==='revoke'){await recheck();await vault.revoke(id);return json({ok:true});}
  if(op==='exchange'){
   if(typeof b.code!=='string'||!b.code||b.code.length>4096||typeof b.verifier!=='string'||!/^[A-Za-z0-9._~-]{43,128}$/.test(b.verifier)||!Number.isSafeInteger(b.version)||b.version<0)throw new Failure('BAD_INPUT',400);
   if(await vault.version(id)!==b.version)throw new Failure('GRANT_CHANGED',409);
   const t=await exchange({grant_type:'authorization_code',code:b.code,code_verifier:b.verifier,redirect_uri:redirect});
   if(typeof t.refresh_token!=='string'||!t.refresh_token)throw new Failure('OFFLINE_CONSENT_REQUIRED',409);
   await recheck();
   if(!await vault.grant(id,t.refresh_token,b.version))throw new Failure('GRANT_CHANGED',409);
   return json({ok:true,authorized:true,protocol:'b3',expiresAt:Date.now()+t.expires_in*1000});
  }
  let record;
  try{record=await vault.read(id);}catch(_){throw new Failure('GRANT_READ_FAILED',503);}
  if(!record)throw new Failure('DROPBOX_REAUTHORIZE',409);
  const t=await exchange({grant_type:'refresh_token',refresh_token:record.refreshToken});
  await recheck();
  const valid=t.refresh_token&&t.refresh_token!==record.refreshToken?await vault.replaceIfVersion(id,record.version,t.refresh_token):await vault.isVersion(id,record.version);
  if(!valid)throw new Failure('GRANT_CHANGED',409);
  const version=t.refresh_token&&t.refresh_token!==record.refreshToken?record.version+1:record.version;
  if(op==='refresh')return json({ok:true,authorized:true,protocol:'b3',expiresAt:Date.now()+t.expires_in*1000});
  const guard=async()=>{await recheck();if(!await vault.isVersion(id,version))throw new Failure('GRANT_CHANGED',409);};
  const client=dropboxClient(t.access_token,guard,op==='folders');
  let result;
  if(op==='folders')result=await client.folders(b.path);
  else if(op==='create-folder')result=await client.createFolder(b.path,b.name);
  else if(op==='existing-file')result=await client.existingFile(b.path);
  else if(op==='share'){const file=await client.existingFile(b.path);if(typeof b.id!=='string'||b.id!==file.id)throw new Failure('FILE_CHANGED',409);result=await client.share(file);}
  else{
   const bytes=await readBounded(request,chunkBytes);
   if(op==='upload')result=await client.upload(b.path,b.name,bytes);
   else{
    const key=await ticketKey(raw);
    if(op==='upload-start'){
     const size=b.size;if(!Number.isSafeInteger(size)||size<=chunkBytes||size>maxBytes||bytes.length!==chunkBytes)throw new Failure('SIZE_LIMIT',413);
     const r=await client.start(b.path,b.name,bytes);if(typeof r.session_id!=='string'||!r.session_id)throw new Failure('DROPBOX_RESPONSE',502);
     result={ticket:await signTicket(key,{user:id,version,path:b.path,name:b.name,size,offset:bytes.length,sid:r.session_id,exp:Date.now()+1800000})};
    }else{
     const v=await verifyTicket(key,b.ticket,id,version),next=v.offset+bytes.length;
     if(!bytes.length||next>v.size||(op==='upload-finish'?next!==v.size:next>=v.size||bytes.length!==chunkBytes))throw new Failure('SIZE_LIMIT',413);
     if(op==='upload-append'){await client.append(v.sid,v.offset,bytes);result={ticket:await signTicket(key,{...v,offset:next})};}
     else result=await client.finish(v.path,v.name,v.sid,v.offset,bytes);
    }
   }
  }
  await guard();return json({ok:true,result});
 }catch(e){return json({ok:false,error:e instanceof Failure?e.message:'SERVICE_UNAVAILABLE'},e instanceof Failure?e.status:503);}
}};

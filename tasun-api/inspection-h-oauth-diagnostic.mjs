// Explicitly dormant read-only diagnostic; no schema initialization or mutation.
const entries=['汐東文件管理表.html','xidong-doc-manager','汐東收發文管理'];
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const own=(x,k)=>record(x)&&Object.hasOwn(x,k);
function explicitInspectionPageGrant(matrix,username){return explicitPageGrant(matrix,username,{button:'xidong_inspection_control'});}
function explicitPageGrant(matrix,username,{button}){
 const users=matrix?.users;
 if(!own(users,username)||typeof username!=='string'||!username||username!==username.trim())return false;
 // Do not infer a legacy alias or resolve conflicting identities in this new gate.
 if(Object.keys(users).filter(k=>k.trim().toLowerCase()===username.toLowerCase()).length!==1)return false;
 const actor=users[username];if(!record(actor))return false;
 const grants=entries.filter(k=>own(actor,k)&&own(actor[k],button)).map(k=>actor[k][button]);
 return grants.length>0&&grants.every(v=>v===true);
}

function inspectionAttachmentEnvironment(env={}){
 return {
  DB:env.DB,
  TASUN_MATERIAL_ATTACHMENT_ENABLED:env.TASUN_INSPECTION_ATTACHMENT_ENABLED,
  TASUN_MATERIAL_ATTACHMENT_POLICY:env.TASUN_INSPECTION_ATTACHMENT_POLICY,
  TASUN_MATERIAL_ATTACHMENT_ORIGIN:env.TASUN_INSPECTION_ATTACHMENT_ORIGIN,
  TASUN_MATERIAL_ATTACHMENT_ADMIN_ROOT:env.TASUN_INSPECTION_ATTACHMENT_ADMIN_ROOT,
  TASUN_MATERIAL_ATTACHMENT_WRITE_ROOT:env.TASUN_INSPECTION_ATTACHMENT_WRITE_ROOT,
  TASUN_MATERIAL_ATTACHMENT_MAX_BYTES:env.TASUN_INSPECTION_ATTACHMENT_MAX_BYTES,
  TASUN_MATERIAL_ATTACHMENT_MAX_REQUEST_BYTES:env.TASUN_INSPECTION_ATTACHMENT_MAX_REQUEST_BYTES,
  TASUN_MATERIAL_ATTACHMENT_EXTENSIONS:env.TASUN_INSPECTION_ATTACHMENT_EXTENSIONS,
  TASUN_MATERIAL_DROPBOX_APP_KEY:env.TASUN_MATERIAL_DROPBOX_APP_KEY,
  TASUN_MATERIAL_DROPBOX_APP_SECRET:env.TASUN_MATERIAL_DROPBOX_APP_SECRET,
  TASUN_MATERIAL_DROPBOX_REFRESH_TOKEN:env.TASUN_MATERIAL_DROPBOX_REFRESH_TOKEN
 };
}

import {createMaterialDropboxTokenProvider,safeMaterialOAuthError} from './inspection-h-oauth-provider.mjs';
import {createMaterialDropboxCandidate} from './h-candidate/material-dropbox-candidate.mjs';
const fail=(status,error,stage)=>({status,body:{ok:false,error,...(stage?{stage}:{})}});
const directoryErrors=new Set(['DROPBOX_AUTH_FAILED','DROPBOX_ACCESS_DENIED','DROPBOX_RATE_LIMITED','DROPBOX_SERVICE_UNAVAILABLE','DROPBOX_BAD_REQUEST','DROPBOX_SCOPE_MISSING','DROPBOX_TOKEN_EXPIRED','DROPBOX_FOLDER_NOT_FOUND','DROPBOX_PATH_NOT_FOLDER','DROPBOX_REQUEST_FAILED','DROPBOX_FETCH_RECEIVER_ERROR','DROPBOX_TRANSPORT_FAILED','DROPBOX_RESPONSE_INVALID','DROPBOX_REDIRECT_DENIED','FOLDER_UNVERIFIED','FOLDER_LIST_INCOMPLETE','FOLDER_FORBIDDEN','FOLDER_UNAVAILABLE']);
const signedAdmin=me=>me?.r==='admin'&&typeof me.u==='string'&&!!me.u&&Number.isFinite(me.exp)&&me.exp>Date.now()&&(me.source===undefined||me.source==='cookie');
// Incident-specific diagnostic gate. Worker login signs exp = issuance + 8 hours.
 // Do not accept a client-provided issuance timestamp or change ordinary sessions.
const DIAGNOSTIC_SESSION_NOT_BEFORE=Date.parse('2026-12-15T20:45:00+08:00');
const DIAGNOSTIC_SESSION_TTL_MS=8*60*60*1000;
function freshDiagnosticSession(me,now=Date.now()){
 const exp=me?.exp;
 const issuedAt=exp-DIAGNOSTIC_SESSION_TTL_MS;
 return Number.isSafeInteger(exp)&&exp>now&&issuedAt>=DIAGNOSTIC_SESSION_NOT_BEFORE&&issuedAt<=now;
}
const validSecret=v=>typeof v==='string'&&v.length>0&&v.length<=16384&&v===v.trim()&&!/[\x00-\x1f\x7f]/.test(v);
// Workers can represent a bodyless POST as a non-null, empty byte stream.
// Accept only an actual empty stream, never a payload or a caller-supplied path.
// Bound reads and time; do not buffer arbitrary request content.
async function hasEmptyDiagnosticBody(request){
 const length=request.headers.get('content-length');
 if(length!==null&&!/^0+$/.test(length))return false;
 if(request.bodyUsed)return false;
 if(request.body===null)return true;
 let reader,timer;
 try{
  reader=request.body.getReader();
  const deadline=new Promise(resolve=>{timer=setTimeout(()=>resolve(null),2000);});
  for(let i=0;i<32;i++){
   const chunk=await Promise.race([reader.read(),deadline]);
   if(chunk===null)return false;
   if(chunk.done)return true;
   if(!(chunk.value instanceof Uint8Array)||chunk.value.byteLength!==0)return false;
  }
  return false;
 }catch{return false;}
 finally{
  clearTimeout(timer);
  if(reader){
   // Do not await cancellation: a hostile or stalled stream cannot hold the route.
   try{void reader.cancel().catch(()=>{});}catch{}
   try{reader.releaseLock();}catch{}
  }
 }
}
// Construction diagnostics are Staging-only and have their own opt-in,
// page grant and roots. The existing material feature need not be disabled.
export async function handleInspectionOAuthDiagnostic(args){
 const {request,env}=args;
 if(new URL(request.url).origin!=='https://tasun-worker-staging.wutasun.workers.dev')return fail(503,'DIAGNOSTIC_DISABLED');
 const scoped=inspectionAttachmentEnvironment(env);
 scoped.TASUN_MATERIAL_OAUTH_DIAGNOSTIC_ENABLED=env.TASUN_INSPECTION_OAUTH_DIAGNOSTIC_ENABLED;
 return handleScopedOAuthDiagnostic({...args,env:scoped},explicitInspectionPageGrant,true);
}
async function handleScopedOAuthDiagnostic({request,env,requireSession,fetchImpl=(input,init)=>globalThis.fetch(input,init)},pageGrant,inspection){
 if(request.method!=='POST')return fail(405,'METHOD');
 if(env.TASUN_MATERIAL_OAUTH_DIAGNOSTIC_ENABLED!=='1'||env.TASUN_MATERIAL_ATTACHMENT_ENABLED!=='0'||env.TASUN_MATERIAL_ATTACHMENT_POLICY!=='explicit-page-grant-v1')return fail(503,'DIAGNOSTIC_DISABLED');
 const origin=env.TASUN_MATERIAL_ATTACHMENT_ORIGIN;
 try{const u=new URL(origin);if(u.protocol!=='https:'||u.origin!==origin||request.headers.get('Origin')!==origin)return fail(403,'FORBIDDEN');}catch{return fail(403,'FORBIDDEN');}
 // No user-supplied path, row, account or credential. Only the fixed server root.
 if(new URL(request.url).search||!await hasEmptyDiagnosticBody(request))return fail(400,'BAD_INPUT');
 try{
  const session=await requireSession(),me=session?.me;
  if(session?.ok!==true)return fail(401,'UNAUTH');
  if(!signedAdmin(me))return fail(403,'FORBIDDEN');
  if(!freshDiagnosticSession(me)||(inspection&&me.exp-DIAGNOSTIC_SESSION_TTL_MS<Date.now()-15*60*1000))return fail(403,'DIAGNOSTIC_FRESH_LOGIN_REQUIRED');
  const result=await env.DB.prepare('SELECT json FROM tasun_store WHERE id=?').bind('auth-table:permMatrix').all();
  if(!Array.isArray(result?.results)||result.results.length!==1||typeof result.results[0].json!=='string'||!pageGrant(JSON.parse(result.results[0].json),me.u))return fail(403,'FORBIDDEN');
  const key=env.TASUN_MATERIAL_DROPBOX_APP_KEY,appSecret=env.TASUN_MATERIAL_DROPBOX_APP_SECRET,refresh=env.TASUN_MATERIAL_DROPBOX_REFRESH_TOKEN;
  if(![key,appSecret,refresh].every(validSecret))return fail(400,'DROPBOX_OAUTH_UNCONFIGURED','configuration');
  const getToken=createMaterialDropboxTokenProvider({enabled:true,key,appSecret,refresh},{fetchImpl});
  let service;
  try{service=createMaterialDropboxCandidate({roleRoots:{admin:env.TASUN_MATERIAL_ATTACHMENT_ADMIN_ROOT,write:env.TASUN_MATERIAL_ATTACHMENT_WRITE_ROOT},allowedExtensions:['pdf'],maxBytes:1,getToken});}
  catch{return fail(400,'DIAGNOSTIC_ROOT_CONFIGURATION_INVALID','configuration');}
  const credential=await getToken();
  if(credential?.ok!==true)return fail(400,safeMaterialOAuthError(credential?.error),'token_exchange');
  // Defense in depth: the directory service may contact ONLY these two exact RPCs.
  // No raw paths, names, metadata, tokens, or provider response bodies are returned.
  const readOnlyFetch=async (input,init)=>{
   if(!['https://api.dropboxapi.com/2/files/get_metadata','https://api.dropboxapi.com/2/files/list_folder'].includes(input)||init?.method!=='POST'||init.redirect!=='manual')throw Error('DIAGNOSTIC_TRANSPORT_DENIED');
   const controller=new AbortController();
   const timer=setTimeout(()=>controller.abort(),10000);
   try{
    const r=await fetchImpl(input,{...init,signal:controller.signal});
    // Read the body while the deadline is still active.
    const raw=await r.text();
    return {ok:r.ok,status:r.status,json:async()=>JSON.parse(raw)};
   }finally{clearTimeout(timer);}
  };
  const listing=await service.listFolders({role:'admin',fetchImpl:readOnlyFetch});
  if(listing?.ok!==true)return fail(400,directoryErrors.has(listing?.error)?listing.error:safeMaterialOAuthError(listing?.error),'directory_read');
  if(inspection&&env.TASUN_MATERIAL_ATTACHMENT_WRITE_ROOT.toLowerCase()!==env.TASUN_MATERIAL_ATTACHMENT_ADMIN_ROOT.toLowerCase()){
   const writeListing=await service.listFolders({role:'write',fetchImpl:readOnlyFetch});
   if(writeListing?.ok!==true)return fail(400,directoryErrors.has(writeListing?.error)?writeListing.error:safeMaterialOAuthError(writeListing?.error),'write_root_read');
  }
  return {status:200,body:{ok:true,configuration:'PASS',tokenExchange:'PASS',directoryRead:'PASS',readOnly:true,...(inspection?{sharingPolicy:'NOT_CHECKED'}:{})}};
 }catch{return fail(503,'DIAGNOSTIC_UNAVAILABLE');}
}

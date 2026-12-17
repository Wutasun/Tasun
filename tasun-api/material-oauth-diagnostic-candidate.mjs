// Explicitly dormant read-only diagnostic; no schema initialization or mutation.
import {explicitMaterialPageGrant,explicitInspectionPageGrant,inspectionAttachmentEnvironment} from './material-attachment-bindings-candidate.mjs';
import {createMaterialDropboxTokenProvider,safeMaterialOAuthError} from './material-dropbox-oauth-candidate.mjs';
import {createMaterialDropboxCandidate,disjointDropboxRoots} from './material-dropbox-candidate.mjs';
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
export async function handleMaterialOAuthDiagnostic(args){
 return handleScopedOAuthDiagnostic(args,explicitMaterialPageGrant);
}
// Dormant production-only candidate. No default administrator, path or opt-in.
// Never share the material diagnostic flag or disable the material feature.
export async function handleInspectionOAuthDiagnostic(args){
 const {request,env}=args;
 if(request.method!=='POST')return fail(405,'METHOD');
 if(new URL(request.url).origin!=='https://tasun-worker.wutasun.workers.dev'||env.STAGING_PREVIEW_CORS_PROJECT_DOMAIN||
    env.TASUN_INSPECTION_OAUTH_DIAGNOSTIC_ENABLED!=='1'||env.TASUN_INSPECTION_ATTACHMENT_ENABLED!=='0'||
    env.TASUN_INSPECTION_ATTACHMENT_POLICY!=='explicit-page-grant-v1')return fail(503,'DIAGNOSTIC_DISABLED');
 const admin=env.TASUN_INSPECTION_OAUTH_DIAGNOSTIC_ADMIN;
 if(typeof admin!=='string'||!admin||admin!==admin.trim()||admin.length>256)return fail(503,'DIAGNOSTIC_DISABLED');
 const scoped=inspectionAttachmentEnvironment(env);
 scoped.TASUN_MATERIAL_OAUTH_DIAGNOSTIC_ENABLED=env.TASUN_INSPECTION_OAUTH_DIAGNOSTIC_ENABLED;
 const roots=[env.TASUN_MATERIAL_ATTACHMENT_ADMIN_ROOT,env.TASUN_MATERIAL_ATTACHMENT_WRITE_ROOT];
 const construction=[scoped.TASUN_MATERIAL_ATTACHMENT_ADMIN_ROOT,scoped.TASUN_MATERIAL_ATTACHMENT_WRITE_ROOT];
 return handleScopedOAuthDiagnostic({...args,env:scoped},explicitInspectionPageGrant,{admin,roots,construction});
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
  if(!signedAdmin(me)||(inspection&&me.u!==inspection.admin))return fail(403,'FORBIDDEN');
  if(!freshDiagnosticSession(me)||(inspection&&me.exp-DIAGNOSTIC_SESSION_TTL_MS<Date.now()-15*60*1000))return fail(403,'DIAGNOSTIC_FRESH_LOGIN_REQUIRED');
  const result=await env.DB.prepare('SELECT json FROM tasun_store WHERE id=?').bind('auth-table:permMatrix').all();
  if(!Array.isArray(result?.results)||result.results.length!==1||typeof result.results[0].json!=='string'||!pageGrant(JSON.parse(result.results[0].json),me.u))return fail(403,'FORBIDDEN');
  if(inspection&&!inspection.construction.every(c=>inspection.roots.every(m=>disjointDropboxRoots(c,m))))return fail(400,'DIAGNOSTIC_ROOT_CONFIGURATION_INVALID','configuration');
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

// Dormant, environment-neutral candidate. No defaults for production policy,
// origins, folder roots, file limits or credentials. Never enable by deployment alone.
import {createMaterialDropboxCandidate,disjointDropboxRoots} from './material-dropbox-candidate.mjs';
import {createMaterialDropboxTokenProvider} from './material-dropbox-oauth-candidate.mjs';
const materialScope=Object.freeze({resource:'sxdh-material-inspection-control',button:'xidong_material_inspection_control'});
const inspectionScope=Object.freeze({resource:'sxdh-inspection-control',button:'xidong_inspection_control'});
const entries=['汐東文件管理表.html','xidong-doc-manager','汐東收發文管理'];
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const own=(x,k)=>record(x)&&Object.hasOwn(x,k);
const secret=x=>typeof x==='string'&&x.length>0&&x.length<=16384&&x===x.trim()&&!/[\x00-\x1f\x7f]/.test(x);
export function explicitMaterialPageGrant(matrix,username){return explicitPageGrant(matrix,username,materialScope);}
export function explicitInspectionPageGrant(matrix,username){return explicitPageGrant(matrix,username,inspectionScope);}
function explicitPageGrant(matrix,username,{button}){
 const users=matrix?.users;
 if(!own(users,username)||typeof username!=='string'||!username||username!==username.trim())return false;
 // Do not infer a legacy alias or resolve conflicting identities in this new gate.
 if(Object.keys(users).filter(k=>k.trim().toLowerCase()===username.toLowerCase()).length!==1)return false;
 const actor=users[username];if(!record(actor))return false;
 const grants=entries.filter(k=>own(actor,k)&&own(actor[k],button)).map(k=>actor[k][button]);
 return grants.length>0&&grants.every(v=>v===true);
}
function signedEditor(me){
 return !!me&&typeof me.u==='string'&&!!me.u&&['admin','write'].includes(me.r)&&Number.isFinite(me.exp)&&me.exp>Date.now()&&(me.source===undefined||me.source==='cookie');
}
function limit(v){
 return typeof v==='string'&&/^[1-9][0-9]*$/.test(v)&&Number.isSafeInteger(Number(v))?Number(v):0;
}
export function createMaterialAttachmentAuthority(args={}){return createScopedAuthority(args,materialScope);}
function createScopedAuthority({request,env,requireFreshSession}={},scope){
 const {resource}=scope;
 // Separate reviewed policy opt-in: enabling the feature flag alone is insufficient.
 if(env?.TASUN_MATERIAL_ATTACHMENT_ENABLED!=='1'||env.TASUN_MATERIAL_ATTACHMENT_POLICY!=='explicit-page-grant-v1'||typeof requireFreshSession!=='function'||!env.DB)return null;
 const origin=env.TASUN_MATERIAL_ATTACHMENT_ORIGIN;
 try{const u=new URL(origin);if(u.protocol!=='https:'||u.origin!==origin||request.headers.get('Origin')!==origin)return null;}catch{return null;}
 // Capture only authority evidence, never a password, token or secret. The
 // batch writer checks this exact matrix and live account state transactionally.
 const captureWriteAuthority=async me=>{
  if(!signedEditor(me))return null;
  try{
   const session=await requireFreshSession(),fresh=session?.me;
   if(session?.ok!==true||!signedEditor(fresh)||fresh.u!==me.u||fresh.r!==me.r)return null;
   const result=await env.DB.prepare('SELECT json FROM tasun_store WHERE id=?').bind('auth-table:permMatrix').all();
   if(!Array.isArray(result?.results)||result.results.length!==1||typeof result.results[0].json!=='string')return null;
   const matrixJson=result.results[0].json;
   if(!explicitPageGrant(JSON.parse(matrixJson),me.u,scope))return null;
   return Object.freeze({username:me.u,role:me.r,expiresAt:Math.min(me.exp,fresh.exp),matrixJson});
  }catch{return null;}
 };
 const authorizeMaterial=async me=>!!await captureWriteAuthority(me);
 const authorizeRow=async(me,uid)=>{
  if(typeof uid!=='string'||!uid||uid!==uid.trim()||uid.length>256||!await authorizeMaterial(me))return false;
  try{
   const r=await env.DB.prepare('SELECT COUNT(*) AS n FROM tasun_rows WHERE resourceKey=? AND uid=? AND deleted=0').bind(resource,uid).first();
   return r?.n===1;
  }catch{return false;}
 };
 return {authorizeMaterial,authorizeRow,captureWriteAuthority};
}

export function createMaterialAttachmentBindings(args={}){return createScopedBindings(args,materialScope);}
function createScopedBindings(args,scope){
 const authority=createScopedAuthority(args,scope);
 if(!authority)return null;
 const {env}=args;
 const maxBytes=limit(env.TASUN_MATERIAL_ATTACHMENT_MAX_BYTES),maxRequestBytes=limit(env.TASUN_MATERIAL_ATTACHMENT_MAX_REQUEST_BYTES);
 // Technical memory ceiling, not an approved production file policy.
 if(!maxBytes||maxBytes>50*1024*1024||!maxRequestBytes||maxRequestBytes>16*1024*1024||maxRequestBytes<4*Math.ceil(Math.min(maxBytes,5*1024*1024)/3)+8192)return null;
 const key=env.TASUN_MATERIAL_DROPBOX_APP_KEY,appSecret=env.TASUN_MATERIAL_DROPBOX_APP_SECRET,refresh=env.TASUN_MATERIAL_DROPBOX_REFRESH_TOKEN;
 if(![key,appSecret,refresh].every(secret))return null;
 const allowedExtensions=env.TASUN_MATERIAL_ATTACHMENT_EXTENSIONS==='*'?'*':typeof env.TASUN_MATERIAL_ATTACHMENT_EXTENSIONS==='string'?env.TASUN_MATERIAL_ATTACHMENT_EXTENSIONS.split(','):[];
 let service;
 try{
  service=createMaterialDropboxCandidate({roleRoots:{admin:env.TASUN_MATERIAL_ATTACHMENT_ADMIN_ROOT,write:env.TASUN_MATERIAL_ATTACHMENT_WRITE_ROOT},allowedExtensions,maxBytes,getToken:createMaterialDropboxTokenProvider({enabled:true,key,appSecret,refresh})});
 }catch{return null;}
 return {...authority,createService:()=>service,maxRequestBytes,maxBinaryBytes:maxBytes};
}

// Server-only projection. Never accept scope, roots, limits or credentials from
// a request. Construction has independent flags and roots; only OAuth secrets
// are intentionally shared with the existing provider app. No implicit fallback.
export function inspectionAttachmentEnvironment(env={}){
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
export function createInspectionAttachmentAuthority(args={}){
 return createScopedAuthority({...args,env:inspectionAttachmentEnvironment(args.env)},inspectionScope);
}
export function createInspectionAttachmentBindings(args={}){
 const env=args.env||{};
 // Both pages share the provider app. Reject missing, malformed, equal or
 // ancestor/descendant roots across every role pair before granting a service.
 // Do not change the ordinary row authority or the material service.
 const construction=[env.TASUN_INSPECTION_ATTACHMENT_ADMIN_ROOT,env.TASUN_INSPECTION_ATTACHMENT_WRITE_ROOT];
 const material=[env.TASUN_MATERIAL_ATTACHMENT_ADMIN_ROOT,env.TASUN_MATERIAL_ATTACHMENT_WRITE_ROOT];
 if(!construction.every(c=>material.every(m=>disjointDropboxRoots(c,m))))return null;
 return createScopedBindings({...args,env:inspectionAttachmentEnvironment(env)},inspectionScope);
}

// Dormant official-documents service. No production defaults or deployment.
import {createMaterialDropboxCandidate,disjointDropboxRoots} from './material-dropbox-candidate.mjs';
import {createMaterialDropboxTokenProvider} from './material-dropbox-oauth-candidate.mjs';
import {validateOfficialDocumentAttachmentBase,resolveOfficialDocumentDirection} from './official-document-attachment-target-candidate.mjs';
const scopes=Object.freeze({
 detail:{pages:['汐東收發文明細表.html','xidong-official-doc-detail','official-doc-detail'],key:'official_doc_detail_edit',entry:'official_doc_detail'},
 register:{pages:['汐東收發文登錄表.html','xidong-official-doc-register','official-doc-register'],key:'official_doc_register_save',entry:'official_doc_register'}
});
const own=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.hasOwn(o,k);
const grant=(actor,pages,key)=>{const values=pages.filter(p=>own(actor,p)&&own(actor[p],key)).map(p=>actor[p][key]);return values.length>0&&values.every(v=>v===true);};
export function explicitOfficialDocumentGrant(matrix,user,page){
 if(!Object.hasOwn(scopes,page)||typeof user!=='string'||!user||user.trim()!==user)return false;
 const users=matrix?.users;
 if(!own(users,user)||Object.keys(users).filter(k=>k.trim().toLowerCase()===user.toLowerCase()).length!==1)return false;
 const actor=users[user],scope=scopes[page];
 return grant(actor,scope.pages,'page_access')&&grant(actor,scope.pages,scope.key)&&grant(actor,['汐東文件管理表.html','xidong-doc-manager','汐東收發文管理'],scope.entry);
}
const signed=m=>m&&typeof m.u==='string'&&m.u&&['admin','write'].includes(m.r)&&(m.source===undefined||m.source==='cookie')&&Number.isFinite(m.exp)&&m.exp>Date.now();
const limit=v=>typeof v==='string'&&/^[1-9][0-9]*$/.test(v)&&Number.isSafeInteger(Number(v))?Number(v):0;
export function createOfficialDocumentAttachmentBindings({request,env,requireFreshSession}={}){
 if(env?.TASUN_OFFICIAL_ATTACHMENT_ENABLED!=='1'||env.TASUN_OFFICIAL_ATTACHMENT_POLICY!=='explicit-page-grant-v1'||env.TASUN_OFFICIAL_ATTACHMENT_WRITE_HOLD==='1'||!env.DB||typeof requireFreshSession!=='function')return null;
 const origin=env.TASUN_OFFICIAL_ATTACHMENT_ORIGIN;
 try{const u=new URL(origin);if(u.protocol!=='https:'||u.origin!==origin||request.headers.get('Origin')!==origin)return null;}catch{return null;}
 const roots={
  '收文':{admin:env.TASUN_OFFICIAL_ATTACHMENT_RECEIVE_ADMIN_ROOT,write:env.TASUN_OFFICIAL_ATTACHMENT_RECEIVE_WRITE_ROOT},
  '發文':{admin:env.TASUN_OFFICIAL_ATTACHMENT_SEND_ADMIN_ROOT,write:env.TASUN_OFFICIAL_ATTACHMENT_SEND_WRITE_ROOT}
 };
 const other=[env.TASUN_MATERIAL_ATTACHMENT_ADMIN_ROOT,env.TASUN_MATERIAL_ATTACHMENT_WRITE_ROOT,env.TASUN_INSPECTION_ATTACHMENT_ADMIN_ROOT,env.TASUN_INSPECTION_ATTACHMENT_WRITE_ROOT];
 if(!Object.values(roots).flatMap(Object.values).every(a=>other.every(b=>disjointDropboxRoots(a,b))))return null;
 if(!Object.values(roots['收文']).every(a=>Object.values(roots['發文']).every(b=>disjointDropboxRoots(a,b))))return null;
 const maxBytes=limit(env.TASUN_OFFICIAL_ATTACHMENT_MAX_BYTES),maxRequestBytes=limit(env.TASUN_OFFICIAL_ATTACHMENT_MAX_REQUEST_BYTES);
 if(!maxBytes||maxBytes>50*1024*1024||!maxRequestBytes||maxRequestBytes>16*1024*1024||maxRequestBytes<4*Math.ceil(Math.min(maxBytes,5*1024*1024)/3)+8192)return null;
 const key=env.TASUN_MATERIAL_DROPBOX_APP_KEY,appSecret=env.TASUN_MATERIAL_DROPBOX_APP_SECRET,refresh=env.TASUN_MATERIAL_DROPBOX_REFRESH_TOKEN;
 if(![key,appSecret,refresh].every(v=>typeof v==='string'&&v.length>0&&v.length<=16384&&v===v.trim()&&!/[\x00-\x1f\x7f]/.test(v)))return null;
 let services;
 try{
  const getToken=createMaterialDropboxTokenProvider({enabled:true,key,appSecret,refresh});
  services=new Map(Object.entries(roots).map(([direction,roleRoots])=>[direction,createMaterialDropboxCandidate({roleRoots,allowedExtensions:typeof env.TASUN_OFFICIAL_ATTACHMENT_EXTENSIONS==='string'?env.TASUN_OFFICIAL_ATTACHMENT_EXTENSIONS.split(','):[],maxBytes,getToken,allowExistingRestrictedLinkCreation:true})]));
 }catch{return null;}
 // The route supplies direction only from authorize(), never from request body.
 const service=Object.freeze(Object.fromEntries(['listFolders','createFolder','inspectDirectoryFile','adoptExistingDirectoryFile','checkFolderDeletion','uploadDirectoryFile','verifyDirectoryLink'].map(op=>[op,({direction,...args})=>{
  const provider=services.get(direction);
  if(!provider)return {ok:false,error:'FOLDER_FORBIDDEN'};
  return provider[op](args);
 }])));
 async function authorize(me,page,base){
  if(!signed(me))return null;
  try{
   const session=await requireFreshSession(),fresh=session?.me;
   if(session?.ok!==true||!signed(fresh)||fresh.u!==me.u||fresh.r!==me.r)return null;
   const matrix=await env.DB.prepare('SELECT json FROM tasun_store WHERE id=?').bind('auth-table:permMatrix').all();
   if(matrix?.results?.length!==1||typeof matrix.results[0].json!=='string'||!explicitOfficialDocumentGrant(JSON.parse(matrix.results[0].json),me.u,page))return null;
   const uid=base?.target?.rowUid;
   if(typeof uid!=='string'||!uid||uid.length>256)return null;
   const result=await env.DB.prepare('SELECT resourceKey,uid,data,rev,updatedAt,deleted FROM tasun_rows WHERE resourceKey=? AND uid=? AND deleted=0').bind('official-documents',uid).all();
   if(result?.results?.length!==1)return null;
   const raw=result.results[0];
   if(raw.resourceKey!=='official-documents'||raw.uid!==uid||raw.deleted!==0||typeof raw.data!=='string')return null;
   const data=JSON.parse(raw.data);
   if(!data||typeof data!=='object'||Array.isArray(data))return null;
   const row={...data,uid:raw.uid,rev:raw.rev,updatedAt:raw.updatedAt,deleted:false};
   validateOfficialDocumentAttachmentBase(row,base);
   const direction=resolveOfficialDocumentDirection(row,base.target);
   if(base.target.direction!==direction)return null;
   return {raw,row,direction,authority:{username:me.u,role:me.r,expiresAt:Math.min(me.exp,fresh.exp),matrixJson:matrix.results[0].json,page}};
  }catch{return null;}
 }
 return {authorize,service,maxBytes,maxRequestBytes};
}

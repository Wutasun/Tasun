// Scheme D: isolated adapter around the exact PR #206 generic authority/provider.
// Scheme D two-actor verification: only two reviewed Write QA identities and the same synthetic row.
// The second actor is explicitly enabled by the Stage D-only configuration; legacy QA scope is unchanged.
import {createMaterialAttachmentBindings} from './material-attachment-bindings-candidate.mjs';
import {validateMaterialAttachmentBase,validateMaterialAttachmentMerge} from './material-attachment-merge-candidate.mjs';
const host='tasun-worker-staging.wutasun.workers.dev';
const origin='https://tasun-material-login-qa.tasun-g3-pr104-preview.pages.dev';
const resource='sxdh-material-inspection-control';
const uid='ic-mxhqylby-ev2w7g1d',actor='g3_crosspc_qa_write_261109',secondActor='g3_crosspsc_qa_write_261109';
const deny=(code,status)=>{throw Object.assign(new Error(code),{code,status});};
export function isStageDOrigin(request,env){
 return env?.TASUN_STAGE_D_ENABLED==='1'&&env.STAGING_PREVIEW_CORS_PROJECT_DOMAIN==='tasun-g3-pr104-preview.pages.dev'&&new URL(request.url).origin==='https://'+host&&request.headers.get('Origin')===origin;
}
function hydrate(raw){
 if(!raw||raw.resourceKey!==resource||raw.uid!==uid||raw.deleted!==0||typeof raw.data!=='string')return null;
 try{
  const d=JSON.parse(raw.data);
  if(d.uid!==uid||d.pk!==uid||String(d['項次'])!=='7'||d['抽查紀錄表編號']!=='QA-20261210-01'||d['抽查項目']!=='test'||d.pendingDelete||d.deletedAt)return null;
  return {...d,uid,resourceKey:resource,updatedAt:Number(raw.updatedAt),rev:Number(raw.rev),deleted:false};
 }catch{return null;}
}
export function createStageDBindings({request,env,requireFreshSession}={}){
 if(!isStageDOrigin(request,env)||env.TASUN_MATERIAL_QA_USERS!==actor||env.TASUN_MATERIAL_QA_ROW_UIDS!==uid||env.TASUN_MATERIAL_ATTACHMENT_ENABLED!=='1'||env.TASUN_C_QA_ENABLED!=='1'||env.TASUN_D2_OAUTH_ENABLED!=='1'||env.TASUN_ALLOW_BROWSER_SESSION_BRIDGE!=='0')return null;
 if(env.TASUN_STAGE_D_SECOND_QA_USER!==undefined&&env.TASUN_STAGE_D_SECOND_QA_USER!==secondActor)return null;
 const actors=new Set([actor]);
 if(env.TASUN_STAGE_D_SECOND_QA_USER===secondActor)actors.add(secondActor);
 // Existing Staging OAuth secrets are mapped in memory only. No secret creation,
 // copy to a different environment, logging, or change of OAuth authorization.
 const scopedEnv={DB:env.DB,TASUN_MATERIAL_ATTACHMENT_ENABLED:'1',TASUN_MATERIAL_ATTACHMENT_POLICY:'explicit-page-grant-v1',TASUN_MATERIAL_ATTACHMENT_ORIGIN:origin,
 TASUN_MATERIAL_ATTACHMENT_ADMIN_ROOT:'/Tasun-C-QA/材料',TASUN_MATERIAL_ATTACHMENT_WRITE_ROOT:'/Tasun-C-QA/材料',TASUN_MATERIAL_ATTACHMENT_EXTENSIONS:'txt',
 TASUN_MATERIAL_ATTACHMENT_MAX_BYTES:'65536',TASUN_MATERIAL_ATTACHMENT_MAX_REQUEST_BYTES:'100000',
 TASUN_MATERIAL_DROPBOX_APP_KEY:env.TASUN_STAGING_DROPBOX_APP_KEY,TASUN_MATERIAL_DROPBOX_APP_SECRET:env.TASUN_STAGING_DROPBOX_APP_SECRET,TASUN_MATERIAL_DROPBOX_REFRESH_TOKEN:env.TASUN_STAGING_DROPBOX_REFRESH_TOKEN};
 const core=createMaterialAttachmentBindings({request,env:scopedEnv,requireFreshSession});
 if(!core)return null;
 const scoped=me=>actors.has(me?.u)&&me.r==='write';
 const load=async()=>{
  const r=await env.DB.prepare('SELECT resourceKey,uid,data,updatedAt,rev,deleted FROM tasun_rows WHERE resourceKey=? AND uid=?').bind(resource,uid).all();
  return Array.isArray(r?.results)&&r.results.length===1&&hydrate(r.results[0])?r.results[0]:null;
 };
 const authorizeMaterial=async me=>scoped(me)&&await core.authorizeMaterial(me)&&!!await load();
 return {authorizeMaterial,authorizeRow:async(me,id)=>id===uid&&await authorizeMaterial(me)&&await core.authorizeRow(me,id),
  captureWriteAuthority:async me=>await authorizeMaterial(me)?core.captureWriteAuthority(me):null,
  createService:me=>{if(!scoped(me))deny('ATTACHMENT_FORBIDDEN',403);return core.createService(me);},maxRequestBytes:core.maxRequestBytes,load};
}
export async function prepareStageDAttachmentRows({bindings,me,incomingRows,base}={}){
 if(!bindings||!await bindings.authorizeMaterial(me))deny('ATTACHMENT_QA_SCOPE_UNCONFIRMED',403);
 // No generic material writes, sequence reservations, creations/deletions, or
 // unrelated row repairs from this preview. Only the actual candidate attachment
 // version validator, link verification and transaction are exercised.
 if(!Array.isArray(incomingRows)||incomingRows.length!==1||incomingRows[0]?.uid!==uid||!base)deny('ATTACHMENT_QA_SCOPE_DENIED',403);
 const raw=await bindings.load(),old=hydrate(raw);
 if(!old)deny('ATTACHMENT_QA_SCOPE_UNCONFIRMED',403);
 const source=incomingRows[0],storedByUid=new Map([[uid,old]]);
 validateMaterialAttachmentBase({incomingRows,storedByUid,base});
 const next={...old,'附件':source['附件'],updatedAt:source.updatedAt,rev:source.rev};
 await validateMaterialAttachmentMerge({enabled:true,candidates:[next],storedByUid,authorize:()=>bindings.authorizeMaterial(me),verify:url=>bindings.createService(me).verifyStoredLink({role:me.r,url})});
 const data=JSON.stringify({...JSON.parse(raw.data),'附件':next['附件']});
 return {snapshot:new Map([[uid,raw]]),rows:[{resourceKey:resource,uid,data,updatedAt:next.updatedAt,rev:next.rev,deleted:0}]};
}

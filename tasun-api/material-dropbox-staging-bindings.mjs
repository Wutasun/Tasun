// Staging-only adapter. No Production configuration or credentials are supplied here.
import {createMaterialDropboxCandidate} from './material-dropbox-candidate.mjs';
import {createStagingDropboxTokenProvider} from './d2-dropbox-oauth-qa.mjs';
const workerHost='tasun-worker-staging.wutasun.workers.dev';
const pagesDomain='tasun-g3-pr104-preview.pages.dev';
const root='/Tasun-C-QA', material=root+'/材料';
// Isolated QA only: bounded binary attachments, not an expansion of actor/row/root scope.
const maxFileBytes=50*1024*1024; // 50 MiB, aligned with Windows file size display
const maxUploadRequestBytes=4*Math.ceil((5*1024*1024)/3)+16384; // legacy small JSON only
const csv=value=>new Set(typeof value==='string'?value.split(',').map(x=>x.trim()).filter(Boolean):[]);
export function createMaterialQaBindings(request,env,{fetchImpl}={}){
 if(env?.TASUN_MATERIAL_ATTACHMENT_ENABLED!=='1'||env.TASUN_C_QA_ENABLED!=='1'||env.TASUN_D2_OAUTH_ENABLED!=='1'||env.STAGING_PREVIEW_CORS_PROJECT_DOMAIN!==pagesDomain)return null;
 const origin=request.headers.get('Origin')||'';
 try{
  const target=new URL(request.url),source=new URL(origin),label=source.hostname.slice(0,-pagesDomain.length-1);
  if(target.protocol!=='https:'||target.hostname!==workerHost||target.port||source.protocol!=='https:'||source.origin!==origin||source.port||origin!==env.TASUN_MATERIAL_ATTACHMENT_ORIGIN||!(source.hostname===pagesDomain||(source.hostname.endsWith('.'+pagesDomain)&&label&&!label.includes('.'))))return null;
 }catch{return null;}
 // Explicit existing QA account and row scope; never derive either from request body.
 const users=csv(env.TASUN_MATERIAL_QA_USERS),rows=csv(env.TASUN_MATERIAL_QA_ROW_UIDS);
 if(!users.size||!rows.size)return null;
 const authorize=me=>!!(me&&users.has(me.u)&&['admin','write'].includes(me.r)&&Number.isFinite(me.exp)&&me.exp>Date.now()&&(me.source===undefined||me.source==='cookie'));
 const getToken=createStagingDropboxTokenProvider(env,fetchImpl?{fetchImpl}:{});
 const service=createMaterialDropboxCandidate({roleRoots:{admin:root,write:material},allowedExtensions:'*',maxBytes:maxFileBytes,getToken});
 const createService=me=>{
  if(!authorize(me))throw Error('QA_FORBIDDEN');
  return Object.fromEntries(['listFolders','createFolder','inspectDirectoryFile','uploadDirectoryFile','verifyDirectoryLink','verifyStoredLink'].map(op=>[op,args=>service[op]({...args,role:me.r,...(fetchImpl?{fetchImpl}:{})})]));
 };
 // The deployment identity check moves to the existing D1 binding, rather than
 // broadening the CI API token. No Dropbox operation or material write may proceed
 // until the exact previously reviewed QA account and row are confirmed.
 const qaUid=rows.size===1?[...rows][0]:'';
 const qaUser=users.size===1?[...users][0]:'';
 const matchesStoredRow=row=>!!qaUid&&matchesMaterialQaRow(row,qaUid);
 const verifyRuntimeScope=async me=>{
  if(!authorize(me)||me.r!=='write'||me.u!==qaUser||!qaUid)return false;
  try{
   const actors=await env.DB.prepare("SELECT COUNT(*) AS n FROM tasun_users u JOIN tasun_auth a ON a.username=u.username WHERE u.username=? AND u.enabled=1 AND lower(a.role)='write'").bind(qaUser).first();
   if(actors?.n!==1)return false;
   const result=await env.DB.prepare('SELECT resourceKey,uid,data,deleted FROM tasun_rows WHERE resourceKey=? AND uid=?').bind('sxdh-material-inspection-control',qaUid).all();
   return Array.isArray(result?.results)&&result.results.length===1&&matchesStoredRow(result.results[0])&&authorize(me);
  }catch{return false;}
 };
 return {authorize,createService,verifyRuntimeScope,matchesStoredRow,maxRequestBytes:maxUploadRequestBytes,maxBinaryBytes:maxFileBytes,allowsRows:items=>Array.isArray(items)&&items.every(row=>row&&rows.has(String(row.uid)))};
}
function matchesMaterialQaRow(row,uid){
 if(!row||row.resourceKey!=='sxdh-material-inspection-control'||row.uid!==uid||row.deleted!==0||typeof row.data!=='string')return false;
 try{
  const data=JSON.parse(row.data);
  return !!data&&data.uid===uid&&data.pk===uid&&String(data['項次'])==='7'&&data['抽查紀錄表編號']==='QA-20261210-01'&&data['抽查項目']==='test'&&!data.pendingDelete&&!data.deletedAt;
 }catch{return false;}
}

// Capability is request-scoped, checks the signed actor and the actual D1 row scope.
// No Dropbox call, credentials, row contents or account roster is returned.
export async function materialQaCapability({qa,me,uid,loadRows}={}){
 if(!qa||!qa.authorize(me)||typeof uid!=='string'||!uid||!qa.allowsRows([{uid}])||typeof loadRows!=='function')return {ok:false,error:'ATTACHMENT_QA_SCOPE_DENIED'};
 try{
  const rows=await loadRows();
  if(!Array.isArray(rows)||rows.filter(row=>String(row.uid)===uid&&!row.deleted).length!==1)return {ok:false,error:'ATTACHMENT_QA_SCOPE_DENIED'};
  return {ok:true,enabled:true,user:me.u,uid};
 }catch{return {ok:false,error:'ATTACHMENT_QA_SCOPE_UNCONFIRMED'};}
}

// In mixed Staging collections only replace the attachment of an existing explicit QA UID.
// Build from the authoritative raw D1 row, never from other submitted fields.
// No item-number reservation, repair, row creation, deletion or unrelated-row writes.
export async function prepareMaterialQaAttachmentRows({qa,me,incomingRows,rawRows,now=Date.now()}={}){
 const deny=(code,status)=>{const error=new Error(code);error.code=code;error.status=status;throw error;};
 if(!qa||!qa.authorize(me)||!Array.isArray(incomingRows)||!Array.isArray(rawRows))deny('ATTACHMENT_QA_SCOPE_DENIED',403);
 const snapshot=new Map(),rows=[],seen=new Set();
 const stored=new Map(rawRows.map(row=>[String(row.uid),row]));
 const service=qa.createService(me);
 for(const source of incomingRows){
  const uid=String(source?.uid||'');
  if(!qa.allowsRows([{uid}]))continue;
  if(seen.has(uid))deny('ATTACHMENT_SNAPSHOT_INVALID',503);
  seen.add(uid);
  const prior=stored.get(uid);
  if(!prior||prior.deleted||source.deleted|| (typeof qa.matchesStoredRow==='function'&&!qa.matchesStoredRow(prior)))deny('ATTACHMENT_QA_SCOPE_DENIED',403);
  if(prior.resourceKey!=='sxdh-material-inspection-control'||typeof prior.data!=='string')deny('ATTACHMENT_SNAPSHOT_INVALID',503);
  let data;try{data=JSON.parse(prior.data);}catch{deny('ATTACHMENT_SNAPSHOT_INVALID',503);}
  if(!data||typeof data!=='object'||Array.isArray(data)||String(data.uid??uid)!==uid)deny('ATTACHMENT_SNAPSHOT_INVALID',503);
  if(!Object.hasOwn(source,'附件'))continue;
  const value=source['附件'],old=data['附件']??'';
  if(value===old)continue;
  if(typeof value!=='string'||!Number.isFinite(source.updatedAt)||!Number.isFinite(source.rev))deny('ATTACHMENT_UNVERIFIED',400);
  const oldAt=Number(prior.updatedAt||0),oldRev=Number(prior.rev||0);
  if(!(source.updatedAt>oldAt||(source.updatedAt===oldAt&&source.rev>oldRev)))deny('ATTACHMENT_CONCURRENT_WRITE',409);
  if(value){
   let result;try{result=await service.verifyStoredLink({url:value});}catch{deny('ATTACHMENT_UNVERIFIED',400);}
   if(!result||result.ok!==true||result.url!==value||result.audience!=='no_one')deny('ATTACHMENT_UNVERIFIED',400);
  }
  if(!qa.authorize(me))deny('ATTACHMENT_QA_SCOPE_DENIED',403);
  const at=Math.max(now,oldAt+1,source.updatedAt);
  const rev=Math.max(at,oldRev+1,source.rev);
  if(!Number.isSafeInteger(at)||!Number.isSafeInteger(rev))deny('ATTACHMENT_SNAPSHOT_INVALID',503);
  snapshot.set(uid,prior);
  rows.push({resourceKey:prior.resourceKey,uid,data:JSON.stringify({...data,'附件':value}),updatedAt:at,rev,deleted:0});
 }
 return {snapshot,rows};
}

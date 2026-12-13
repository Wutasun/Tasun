// Staging-only adapter. No Production configuration or credentials are supplied here.
import {createMaterialDropboxCandidate} from './material-dropbox-candidate.mjs';
import {createStagingDropboxTokenProvider} from './d2-dropbox-oauth-qa.mjs';
const workerHost='tasun-worker-staging.wutasun.workers.dev';
const pagesDomain='tasun-g3-pr104-preview.pages.dev';
const root='/Tasun-C-QA', material=root+'/材料';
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
 const service=createMaterialDropboxCandidate({roleRoots:{admin:root,write:material},allowedExtensions:['txt'],maxBytes:65536,getToken});
 const createService=me=>{
  if(!authorize(me))throw Error('QA_FORBIDDEN');
  return Object.fromEntries(['listFolders','uploadDirectoryFile','verifyDirectoryLink','verifyStoredLink'].map(op=>[op,args=>service[op]({...args,role:me.r,...(fetchImpl?{fetchImpl}:{})})]));
 };
 return {authorize,createService,maxRequestBytes:100000,allowsRows:items=>Array.isArray(items)&&items.every(row=>row&&rows.has(String(row.uid)))};
}

// Capability is request-scoped, checks the signed actor and the actual D1 row scope.
// No Dropbox call, credentials, row contents or account roster is returned.
export async function materialQaCapability({qa,me,uid,loadRows}={}){
 if(!qa||!qa.authorize(me)||typeof uid!=='string'||!uid||!qa.allowsRows([{uid}])||typeof loadRows!=='function')return {ok:false,error:'ATTACHMENT_QA_SCOPE_DENIED'};
 try{
  const rows=await loadRows();
  if(!qa.allowsRows(rows)||!rows.some(row=>String(row.uid)===uid&&!row.deleted))return {ok:false,error:'ATTACHMENT_QA_SCOPE_DENIED'};
  return {ok:true,enabled:true,user:me.u,uid};
 }catch{return {ok:false,error:'ATTACHMENT_QA_SCOPE_UNCONFIRMED'};}
}

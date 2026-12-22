// Independent, dormant production-only read diagnostic. No business mutation or credential output.
import {createMaterialDropboxTokenProvider,safeMaterialOAuthError} from './material-dropbox-oauth-candidate.mjs';
import {disjointDropboxRoots} from './material-dropbox-candidate.mjs';
const SITE='https://wutasun.github.io',HOST='https://tasun-worker.wutasun.workers.dev';
const PATH='/api/tasun/official-documents/oauth-diagnostic';
const prefix='/捷運汐止東湖線監造專案/文/';
const ROOTS=Object.freeze([
 ['receiveAdmin','TASUN_OFFICIAL_ATTACHMENT_RECEIVE_ADMIN_ROOT',prefix+'收文'],
 ['receiveWrite','TASUN_OFFICIAL_ATTACHMENT_RECEIVE_WRITE_ROOT',prefix+'收文/write'],
 ['sendAdmin','TASUN_OFFICIAL_ATTACHMENT_SEND_ADMIN_ROOT',prefix+'發文'],
 ['sendWrite','TASUN_OFFICIAL_ATTACHMENT_SEND_WRITE_ROOT',prefix+'發文/write']
].map(Object.freeze));
const OTHER=['TASUN_MATERIAL_ATTACHMENT_ADMIN_ROOT','TASUN_MATERIAL_ATTACHMENT_WRITE_ROOT','TASUN_INSPECTION_ATTACHMENT_ADMIN_ROOT','TASUN_INSPECTION_ATTACHMENT_WRITE_ROOT'];
const SCOPE=[{pages:['汐東收發文明細表.html','xidong-official-doc-detail','official-doc-detail'],key:'official_doc_detail_edit',entry:'official_doc_detail'},{pages:['汐東收發文登錄表.html','xidong-official-doc-register','official-doc-register'],key:'official_doc_register_save',entry:'official_doc_register'}];
const own=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.hasOwn(o,k);
const granted=(actor,pages,key)=>{const values=pages.filter(p=>own(actor,p)&&own(actor[p],key)).map(p=>actor[p][key]);return values.length>0&&values.every(v=>v===true);};
// Mirror the attachment candidate's explicit grant contract without depending on its unmerged module.
export function explicitOfficialDiagnosticGrant(matrix,user){
 const users=matrix?.users;
 if(typeof user!=='string'||!user||user.trim()!==user||!own(users,user)||Object.keys(users).filter(k=>k.trim().toLowerCase()===user.toLowerCase()).length!==1)return false;
 return SCOPE.every(s=>granted(users[user],s.pages,'page_access')&&granted(users[user],s.pages,s.key)&&granted(users[user],['汐東文件管理表.html','xidong-doc-manager','汐東收發文管理'],s.entry));
}
const fail=(status,error,stage)=>({status,body:{ok:false,error,...(stage?{stage}:{})}});
const ttl=8*60*60*1000,windowMax=60*60*1000;
function parseTime(v){if(typeof v!=='string'||!/^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)Z$/.test(v))return NaN;const n=Date.parse(v);return Number.isFinite(n)&&new Date(n).toISOString()===v.replace('Z','.000Z')?n:NaN;}
async function emptyBody(request){
 const len=request.headers.get('content-length');
 if(len!==null&&!/^0+$/.test(len)||request.bodyUsed)return false;
 if(request.body===null)return true;
 let reader,timer;
 try{
  reader=request.body.getReader();
  const deadline=new Promise(resolve=>{timer=setTimeout(()=>resolve(null),2000);});
  for(let i=0;i<32;i++){const chunk=await Promise.race([reader.read(),deadline]);if(chunk===null)return false;if(chunk.done)return true;if(!(chunk.value instanceof Uint8Array)||chunk.value.byteLength!==0)return false;}
  return false;
 }catch{return false;}
 finally{clearTimeout(timer);if(reader){try{void reader.cancel().catch(()=>{});}catch{}try{reader.releaseLock();}catch{}}}
}
const secret=v=>typeof v==='string'&&v.length>0&&v.length<=16384&&v===v.trim()&&!/[\x00-\x1f\x7f]/.test(v);
const signed=(m,admin,start,now)=>m?.u===admin&&m.r==='admin'&&(m.source===undefined||m.source==='cookie')&&Number.isSafeInteger(m.exp)&&m.exp>now&&m.exp-ttl>=start&&m.exp-ttl<=now&&now-(m.exp-ttl)<=15*60*1000;
export async function handleOfficialDocumentOAuthDiagnostic({request,env,requireSession,fetchImpl=(...args)=>globalThis.fetch(...args),now=Date.now}){
 if(request.method!=='POST')return fail(405,'METHOD');
 const url=new URL(request.url);
 if(url.origin!==HOST||url.pathname!==PATH||env.STAGING_PREVIEW_CORS_PROJECT_DOMAIN||env.TASUN_OFFICIAL_OAUTH_DIAGNOSTIC_ENABLED!=='1'||
    ![undefined,'0'].includes(env.TASUN_OFFICIAL_ATTACHMENT_ENABLED)||env.TASUN_OFFICIAL_ATTACHMENT_POLICY!=='explicit-page-grant-v1')return fail(503,'DIAGNOSTIC_DISABLED');
 const start=parseTime(env.TASUN_OFFICIAL_OAUTH_DIAGNOSTIC_NOT_BEFORE),end=parseTime(env.TASUN_OFFICIAL_OAUTH_DIAGNOSTIC_EXPIRES_ON),admin=env.TASUN_OFFICIAL_OAUTH_DIAGNOSTIC_ADMIN;
 const active=()=>Number.isFinite(start)&&Number.isFinite(end)&&end>start&&end-start<=windowMax&&now()>=start&&now()<end;
 if(!active()||typeof admin!=='string'||!admin||admin!==admin.trim()||admin.length>256||typeof requireSession!=='function')return fail(503,'DIAGNOSTIC_DISABLED');
 if(request.headers.get('Origin')!==SITE||env.TASUN_OFFICIAL_ATTACHMENT_ORIGIN!==SITE)return fail(403,'FORBIDDEN');
 if(url.search||!await emptyBody(request))return fail(400,'BAD_INPUT');
 try{
  const auth=await requireSession(),me=auth?.me;
  if(auth?.ok!==true)return fail(401,'UNAUTH');
  if(!signed(me,admin,start,now()))return fail(403,'DIAGNOSTIC_ADMIN_OR_FRESH_LOGIN_REQUIRED');
  const matrix=await env.DB.prepare('SELECT json FROM tasun_store WHERE id=?').bind('auth-table:permMatrix').all();
  if(matrix?.results?.length!==1||typeof matrix.results[0].json!=='string'||!explicitOfficialDiagnosticGrant(JSON.parse(matrix.results[0].json),admin))return fail(403,'FORBIDDEN');
  if(!ROOTS.every(([,key,path])=>env[key]===path&&OTHER.every(k=>disjointDropboxRoots(path,env[k])))||
     !ROOTS.slice(0,2).every(([, ,a])=>ROOTS.slice(2).every(([, ,b])=>disjointDropboxRoots(a,b))))return fail(400,'DIAGNOSTIC_ROOT_CONFIGURATION_INVALID','configuration');
  const key=env.TASUN_MATERIAL_DROPBOX_APP_KEY,appSecret=env.TASUN_MATERIAL_DROPBOX_APP_SECRET,refresh=env.TASUN_MATERIAL_DROPBOX_REFRESH_TOKEN;
  if(![key,appSecret,refresh].every(secret))return fail(400,'DROPBOX_OAUTH_UNCONFIGURED','configuration');
  // Existing request-scoped token provider, restricted to the exact OAuth endpoint.
  const getToken=createMaterialDropboxTokenProvider({enabled:true,key,appSecret,refresh},{now,fetchImpl:(input,init)=>{
   if(!active()||input!=='https://api.dropboxapi.com/oauth2/token'||init.method!=='POST'||init.redirect!=='manual')throw Error('DIAGNOSTIC_TRANSPORT_DENIED');
   return fetchImpl(input,init);
  }});
  const credential=await getToken();
  if(!credential?.ok)return fail(400,safeMaterialOAuthError(credential?.error),'token_exchange');
  // Only exact metadata and a bounded first-page list. No continuation, file contents, writes or sharing calls.
  const rpc=async (route,path)=>{
   if(!active()||!ROOTS.some(r=>r[2]===path)||!['files/get_metadata','files/list_folder'].includes(route))throw Error('DIAGNOSTIC_TRANSPORT_DENIED');
   const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000);
   try{
    const r=await fetchImpl('https://api.dropboxapi.com/2/'+route,{method:'POST',redirect:'manual',headers:{Authorization:'Bearer '+credential.token,'Content-Type':'application/json'},body:JSON.stringify(route==='files/get_metadata'?{path}:{path,recursive:false,include_deleted:false,limit:1}),signal:controller.signal});
    if(r.status>=300&&r.status<400||!r.ok||!active())return null;
    return await r.json();
   }finally{clearTimeout(timer);}
  };
  const ids=new Set(),directories={};
  for(const [label,,path] of ROOTS){
   const m=await rpc('files/get_metadata',path);
   if(m?.['.tag']!=='folder'||typeof m.path_lower!=='string'||m.path_lower!==path.toLowerCase()||typeof m.id!=='string'||!/^id:[A-Za-z0-9_-]+$/.test(m.id)||ids.has(m.id))return fail(400,'DIRECTORY_METADATA_UNVERIFIED',label);
   ids.add(m.id);
   const listing=await rpc('files/list_folder',path);
   if(!Array.isArray(listing?.entries)||typeof listing.has_more!=='boolean')return fail(400,'DIRECTORY_READ_UNVERIFIED',label);
   directories[label]='PASS';
  }
  // Revalidate signed authority and explicit grants before returning a result.
  const finalAuth=await requireSession();
  if(!active()||finalAuth?.ok!==true||!signed(finalAuth.me,admin,start,now()))return fail(403,'DIAGNOSTIC_AUTHORITY_CHANGED');
  const finalMatrix=await env.DB.prepare('SELECT json FROM tasun_store WHERE id=?').bind('auth-table:permMatrix').all();
  if(finalMatrix?.results?.length!==1||typeof finalMatrix.results[0].json!=='string'||!explicitOfficialDiagnosticGrant(JSON.parse(finalMatrix.results[0].json),admin)||!active())return fail(403,'DIAGNOSTIC_AUTHORITY_CHANGED');
  return {status:200,body:{ok:true,configuration:'PASS',tokenExchange:'PASS',directoryRead:'PASS',directories,distinctFolderIds:'PASS',readOnly:true,listing:'FIRST_PAGE_ONLY',sharingPolicy:'NOT_CHECKED',writePermission:'NOT_CHECKED'}};
 }catch{return fail(503,'DIAGNOSTIC_UNAVAILABLE');}
}

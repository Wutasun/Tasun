// A-19-7 independent candidate; exact static projector, default disabled.
import {explicitOfficialDocumentGrant} from './official-document-attachment-bindings-candidate.mjs';
export const SOURCE_SHA='945bdab52ccc1615e0852ebcf5134eda25c875b0',SOURCE_BLOB='e0a2cfcca93e2aae66effb27038d39fac1fa1e01';
export const PATH='/api/tasun/official-documents/projection-readonly-a197';
const HOST='https://tasun-worker-staging.wutasun.workers.dev',PROJECT='tasun-g3-pr104-preview.pages.dev',ORIGIN='https://tasun-auth-roster-preview.'+PROJECT,DOC='official-documents';
const MATRIX='SELECT json FROM tasun_store WHERE id=?';
const SNAPSHOT='SELECT resourceKey, uid, data, updatedAt, rev, deleted FROM tasun_rows WHERE resourceKey=? ORDER BY updatedAt DESC, uid ASC LIMIT 9';
const phases=['raw','remote','prepared','unique','candidate'];
const schema=['uid','pk','rev','updatedAt','createdAt','deleted','resourceKey','dbName','tableId','項次','主旨','文號','備註','文件處理歷程','展延歷程','監造回覆明細清單','階段UID','階段類型','階段序號','stageUid','展延次數','展延紀錄UID','回覆明細UID','是否展延','是否展延__manual','現行處理文號','現行處理文號__manual','現行處理文號__manual_url','距今日天數(監造)','距今日天數 (監造)','距今日數(展延)','展延距今日天數','展延距今天數','統包需回覆距今天數','處理期限距今天數(監造)','是否逾期','監造審查天數','附件','附件連結','文件連結','到期日期(監造)','處理期限(日)(監造)','來/發文日期','收文日期(監造)','文件編號 (來文)','文件名稱 (來文)','__tasunDuplicateResolutionV1'];
const allowed=new Set(schema.flatMap(k=>[k,k+'URL',k+'_url',k+'__url']));
const copy=x=>JSON.parse(JSON.stringify(x)),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const text=x=>typeof x==='string'&&x.length>0&&x===x.trim();
const version=x=>Number.isSafeInteger(x)&&x>0;
const missing=Symbol('missing'),type=x=>x===missing?'missing':x===null?'null':Array.isArray(x)?'array':x===''?'empty-string':typeof x;
const types=new Set(['missing','null','array','empty-string','string','number','boolean','object']);
const fail=(status,error)=>({status,body:{ok:false,error},headers:{'Cache-Control':'no-store'}});
const time=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(Date.parse(v)).toISOString()===v.replace('Z','.000Z')?Date.parse(v):NaN;
async function emptyBody(request){
 if(request.bodyUsed||!['0',null].includes(request.headers.get('content-length')))return false;
 if(request.body===null)return true;
 let reader,timer;
 try{reader=request.body.getReader();const x=await Promise.race([reader.read(),new Promise(resolve=>{timer=setTimeout(()=>resolve(null),1000);})]);return x!==null&&x.done===true&&x.value===undefined;}
 catch{return false;}finally{clearTimeout(timer);if(reader){try{void reader.cancel().catch(()=>{});}catch{}try{reader.releaseLock();}catch{}}}
}
function rowMap(rows){
 if(!Array.isArray(rows)||rows.length>8)throw Error('ROW_SCOPE');
 const map=new Map();
 for(const row of rows){if(!object(row)||!text(row.uid)||map.has(row.uid))throw Error('IDENTITY');map.set(row.uid,row);}
 return map;
}
export function profileProjection(before,after){
 const left=rowMap(before),right=rowMap(after),groups=new Map();let nodes=0,unmatchedRows=0,changedRows=0,differences=0,unlistedDifferences=0;
 function walk(a,b,path,depth){
  if(++nodes>100000||depth>18)throw Error('PROFILE_LIMIT');
  if(a===b)return false;
  if(object(a)&&object(b)){let changed=false;for(const k of new Set([...Object.keys(a),...Object.keys(b)]))if(walk(Object.hasOwn(a,k)?a[k]:missing,Object.hasOwn(b,k)?b[k]:missing,path.concat(allowed.has(k)?k:'[unlisted-field]'),depth+1))changed=true;return changed;}
  if(Array.isArray(a)&&Array.isArray(b)){let changed=false;for(let i=0;i<Math.max(a.length,b.length);i++)if(walk(i<a.length?a[i]:missing,i<b.length?b[i]:missing,path.concat('*'),depth+1))changed=true;return changed;}
  const at=type(a),bt=type(b);if(!types.has(at)||!types.has(bt))throw Error('PROFILE_TYPE');
  const field=path.join('/')||'[row]',key=JSON.stringify([field,at,bt]),group=groups.get(key)||{field,beforeType:at,afterType:bt,count:0};
  group.count++;groups.set(key,group);differences++;if(field.includes('[unlisted-field]'))unlistedDifferences++;return true;
 }
 for(const [uid,row] of left){if(!right.has(uid)){unmatchedRows++;continue;}if(walk(row,right.get(uid),[],0))changedRows++;right.delete(uid);}
 unmatchedRows+=right.size;
 if(groups.size>120)throw Error('PROFILE_LIMIT');
 return {rowsBefore:before.length,rowsAfter:after.length,changedRows,unmatchedRows,differences,unlistedDifferences,fields:[...groups.values()].sort((a,b)=>a.field.localeCompare(b.field)||a.beforeType.localeCompare(b.beforeType)||a.afterType.localeCompare(b.afterType))};
}
// Only the observed cold-start signature is in scope. No data values escape.
function report(raw,p){
 if(!object(p)||!same(raw,p.raw)||p.rejection!=='candidate-mismatch'||p.projectionCount!==4||p.plannedMergeCount!==0||p.strictCandidateEqual!==false)throw Error('SIGNATURE_NOT_REPRODUCED');
 for(const stage of phases)if(rowMap(p[stage]).size!==8)throw Error('REPLAY_SCOPE');
 return {projectionCount:4,plannedMergeCount:0,strictCandidateEqual:false,rejection:'candidate-mismatch',stages:[...phases.slice(1).map((stage,i)=>({stage,...profileProjection(p[phases[i]],p[stage])})),{stage:'raw-to-final-candidate',...profileProjection(raw,p.candidate)}]};
}
export async function handleA197Candidate({request,env,requireSession,hydrateRow,dedupeHydratedRows,adapter,now=Date.now}={}){
 try{
  const url=new URL(request.url);
  if(url.origin!==HOST||env?.STAGING_PREVIEW_CORS_PROJECT_DOMAIN!==PROJECT||env.TASUN_A197_PROJECTION_ENABLED!=='1')return fail(503,'DIAGNOSTIC_DISABLED');
  const start=time(env.TASUN_A197_PROJECTION_NOT_BEFORE),end=time(env.TASUN_A197_PROJECTION_EXPIRES_ON),admin=env.TASUN_A197_PROJECTION_ADMIN;
  const active=()=>Number.isFinite(start)&&Number.isFinite(end)&&end>start&&end-start<=3600000&&now()>=start&&now()<end;
  if(!active()||!text(admin)||admin.length>256||!env.DB)return fail(503,'DIAGNOSTIC_DISABLED');
  if(url.pathname!==PATH||request.method!=='POST')return fail(405,'METHOD');
  if(request.headers.get('Origin')!==ORIGIN)return fail(403,'FORBIDDEN');
  if(url.search||!await emptyBody(request))return fail(400,'BAD_INPUT');
  // Runtime adapter is statically extracted from the fixed frontend; pin checks remain mandatory.
  if(adapter?.sourceSha!==SOURCE_SHA||adapter?.sourceBlob!==SOURCE_BLOB||typeof adapter.replay!=='function'||typeof hydrateRow!=='function'||typeof dedupeHydratedRows!=='function'||typeof requireSession!=='function')return fail(503,'PROJECTOR_UNAVAILABLE');
  async function authorize(){
   if(!active())return false;
   const auth=await requireSession(),me=auth?.me;
   if(auth?.ok!==true||me?.u!==admin||me.r!=='admin'||!Number.isSafeInteger(me.exp)||me.exp<=now()||![undefined,'cookie'].includes(me.source))return false;
   const result=await env.DB.prepare(MATRIX).bind('auth-table:permMatrix').all();
   if(result?.success===false||result?.results?.length!==1||typeof result.results[0].json!=='string')return false;
   const matrix=JSON.parse(result.results[0].json);
   return active()&&explicitOfficialDocumentGrant(matrix,admin,'detail')&&explicitOfficialDocumentGrant(matrix,admin,'register');
  }
  async function snapshot(){
   if(!active())throw Error('WINDOW_CLOSED');
   const result=await env.DB.prepare(SNAPSHOT).bind(DOC).all();
   if(result?.success===false||!Array.isArray(result?.results)||result.results.length!==8)throw Error('SNAPSHOT_SCOPE');
   const rows=result.results,ids=new Set();let bytes=0;
   for(const row of rows){
    if(!object(row)||row.resourceKey!==DOC||!text(row.uid)||ids.has(row.uid)||!version(row.rev)||!version(row.updatedAt)||row.deleted!==0||typeof row.data!=='string')throw Error('SNAPSHOT_SCOPE');
    ids.add(row.uid);bytes+=new TextEncoder().encode(row.data).length;if(bytes>2*1024*1024)throw Error('SNAPSHOT_LIMIT');
    const parsed=JSON.parse(row.data);
    if(!object(parsed)||['uid','pk','resourceKey'].some(k=>Object.hasOwn(parsed,k)&&parsed[k]!==(k==='resourceKey'?DOC:row.uid))||['rev','updatedAt'].some(k=>Object.hasOwn(parsed,k)&&parsed[k]!==row[k])||(Object.hasOwn(parsed,'deleted')&&parsed.deleted!==false&&parsed.deleted!==0))throw Error('SNAPSHOT_IDENTITY');
   }return copy(rows);
  }
  if(!await authorize())return fail(403,'AUTHORITY_UNCONFIRMED');
  const first=await snapshot(),second=await snapshot();
  if(!same(first,second))return fail(409,'SNAPSHOT_CHANGED');
  if(!await authorize())return fail(403,'AUTHORITY_CHANGED');
  const raw=dedupeHydratedRows(copy(first).map(hydrateRow)),rm=rowMap(raw),original=new Map(first.map(r=>[r.uid,r]));
  if(rm.size!==8||raw.some(r=>r.resourceKey!==DOC||r.deleted!==false||r.rev!==original.get(r.uid)?.rev||r.updatedAt!==original.get(r.uid)?.updatedAt))return fail(409,'HYDRATION_IDENTITY');
  const baseline=copy(raw),projection=await adapter.replay(copy(baseline),now()),output=report(baseline,projection);
  if(!same(raw,baseline)||!active()||!await authorize())return fail(403,'AUTHORITY_CHANGED');
  return {status:200,headers:{'Cache-Control':'no-store'},body:{ok:true,readOnly:true,scope:'A197_OFFICIAL_DOCUMENTS_ONLY',snapshotsEqual:true,sourceSha:SOURCE_SHA,sourceBlob:SOURCE_BLOB,...output}};
 }catch{return fail(503,'DIAGNOSTIC_UNAVAILABLE');}
}

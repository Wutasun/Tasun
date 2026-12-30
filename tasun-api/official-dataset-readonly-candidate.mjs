// A-7-23: dormant, isolated Staging dataset diagnostic.
// No schema/bootstrap, external calls, row mutations or raw-record output.
import {explicitOfficialDocumentGrant} from './official-document-attachment-bindings-candidate.mjs';
const HOST='https://tasun-worker-staging.wutasun.workers.dev';
const PROJECT='tasun-g3-pr104-preview.pages.dev';
const ORIGIN='https://tasun-auth-roster-preview.'+PROJECT;
const PATH='/api/tasun/official-documents/dataset-readonly';
const DOC='official-documents',OPT='official-documents-dropdown-options';
const MAX_ROWS=5000,MAX_BYTES=8*1024*1024;
const MATRIX='SELECT json FROM tasun_store WHERE id=?';
const SNAPSHOT='SELECT resourceKey, uid, data, updatedAt, rev, deleted FROM tasun_rows WHERE resourceKey IN (?, ?) ORDER BY resourceKey ASC, updatedAt DESC, uid ASC LIMIT 10001';
const fail=(status,error)=>({status,body:{ok:false,error}});
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const text=v=>typeof v==='string'&&v.length>0&&v===v.trim();
const version=v=>Number.isSafeInteger(v)&&v>0;
const bit=v=>v===true||v===1||v===false||v===0;
const stageBit=v=>bit(v)||typeof v==='string'&&v.trim().toLowerCase()==='false';
const time=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(Date.parse(v)).toISOString()===v.replace('Z','.000Z')?Date.parse(v):NaN;
function inspect(raw,hydrateRow,dedupeHydratedRows){
 const counts={documents:0,activeDocuments:0,deletedDocuments:0,optionRows:0,activeOptionRows:0,optionRecords:0,deletedOptionRecords:0,stages:0,deletedStages:0,legacyFalseStages:0,projectedDocuments:0,projectedOptionRows:0};
 const anomalies={invalidRows:0,duplicateUid:0,identityMismatch:0,invalidVersion:0,invalidDeleted:0,invalidItem:0,duplicateItem:0,invalidStage:0,duplicateStageUid:0,invalidStageVersion:0,invalidOption:0,projectionLoss:0};
 const uids=new Set(),items=new Set(),stages=new Set();
 for(const row of raw){
  if(!object(row)||![DOC,OPT].includes(row.resourceKey)||!text(row.uid)||typeof row.data!=='string'){anomalies.invalidRows++;continue;}
  const id=JSON.stringify([row.resourceKey,row.uid]);
  if(uids.has(id))anomalies.duplicateUid++;uids.add(id);
  if(!version(row.rev)||!version(row.updatedAt))anomalies.invalidVersion++;
  if(row.deleted!==0&&row.deleted!==1)anomalies.invalidDeleted++;
  let data;try{data=JSON.parse(row.data);}catch{anomalies.invalidRows++;continue;}
  if(!object(data)){anomalies.invalidRows++;continue;}
  if(['uid','pk','resourceKey'].some(k=>Object.hasOwn(data,k)&&data[k]!== (k==='resourceKey'?row.resourceKey:row.uid)))anomalies.identityMismatch++;
  if(['rev','updatedAt'].some(k=>Object.hasOwn(data,k)&&data[k]!==row[k]))anomalies.invalidVersion++;
  if(Object.hasOwn(data,'deleted')&&(!bit(data.deleted)||Number(data.deleted)!==row.deleted))anomalies.invalidDeleted++;
  if(row.resourceKey===DOC){
   counts.documents++;if(row.deleted===1)counts.deletedDocuments++;else{
    counts.activeDocuments++;
    const item=data['項次'],n=typeof item==='string'&&/^[1-9]\d*$/.test(item)?Number(item):item;
    if(!version(n))anomalies.invalidItem++;else{if(items.has(n))anomalies.duplicateItem++;items.add(n);}
   }
   let history=data['文件處理歷程'];
   if(typeof history==='string')try{history=JSON.parse(history);}catch{history=null;}
   if(!Array.isArray(history)){anomalies.invalidStage++;continue;}
   for(const stage of history){
    counts.stages++;
    if(!object(stage)||!text(stage['階段UID']||stage.uid||stage.stageUid)){anomalies.invalidStage++;continue;}
    const sid=stage['階段UID']||stage.uid||stage.stageUid;
    if(stages.has(sid))anomalies.duplicateStageUid++;stages.add(sid);
    if(!version(stage.rev)||!version(stage.updatedAt))anomalies.invalidStageVersion++;
    if(!stageBit(stage.deleted))anomalies.invalidStage++;
    else if(typeof stage.deleted==='string')counts.legacyFalseStages++;
    else if(stage.deleted===true||stage.deleted===1)counts.deletedStages++;
   }
  }else{
   counts.optionRows++;
   if(row.deleted===1)continue;
   counts.activeOptionRows++;
   if(row.uid!=='official-documents-options-r715'||data.schema!=='r715-option-tombstone-v1'||!object(data.fields)){anomalies.invalidOption++;continue;}
   for(const bucket of Object.values(data.fields)){
    if(!object(bucket)){anomalies.invalidOption++;continue;}
    for(const rec of Object.values(bucket)){
     counts.optionRecords++;
     if(!object(rec)||!text(rec.value)||!version(rec.rev)||!version(rec.updatedAt)||typeof rec.deleted!=='boolean'){anomalies.invalidOption++;continue;}
     if(rec.deleted)counts.deletedOptionRecords++;
    }
   }
  }
 }
 // Actual Worker read projection, partitioned by resource as in /read.
 // Compare raw identity before hydrateRow can overwrite it from embedded JSON.
 for(const key of [DOC,OPT]){
  const selected=raw.filter(row=>row?.resourceKey===key);
  const projected=dedupeHydratedRows(selected.map(hydrateRow));
  if(key===DOC)counts.projectedDocuments=projected.length;else counts.projectedOptionRows=projected.length;
  const byUid=new Map(selected.map(row=>[row.uid,row]));
  if(projected.length!==selected.length)anomalies.projectionLoss+=Math.abs(projected.length-selected.length);
  const seen=new Set();
  for(const row of projected){
   const original=byUid.get(row.uid);
   if(!original||seen.has(row.uid)||row.resourceKey!==key||row.rev!==original.rev||row.updatedAt!==original.updatedAt||Number(row.deleted)!==original.deleted)anomalies.identityMismatch++;
   seen.add(row.uid);
  }
 }
 return {counts,anomalies};
}
// A-7-35: a transport may represent zero bytes as a non-null stream.
// Read at most one chunk, with a fixed deadline; never accept payload bytes.
async function emptyDiagnosticBody(request){
 if(request.bodyUsed||!['0',null].includes(request.headers.get('content-length')))return false;
 if(request.body===null)return true;
 let reader,timer;
 try{
  reader=request.body.getReader();
  const result=await Promise.race([
   reader.read(),
   new Promise(resolve=>{timer=setTimeout(()=>resolve(null),1000);})
  ]);
  return result!==null&&result.done===true&&result.value===undefined;
 }catch{return false;}
 finally{
  clearTimeout(timer);
  if(reader){
   try{void reader.cancel().catch(()=>{});}catch{}
   try{reader.releaseLock();}catch{}
  }
 }
}
export async function handleOfficialDatasetReadonly({request,env,requireSession,hydrateRow,dedupeHydratedRows,now=Date.now}){
 try{
  const url=new URL(request.url);
  if(url.origin!==HOST||env.STAGING_PREVIEW_CORS_PROJECT_DOMAIN!==PROJECT||env.TASUN_OFFICIAL_DATASET_DIAGNOSTIC_ENABLED!=='1')return fail(503,'DIAGNOSTIC_DISABLED');
  const start=time(env.TASUN_OFFICIAL_DATASET_DIAGNOSTIC_NOT_BEFORE),end=time(env.TASUN_OFFICIAL_DATASET_DIAGNOSTIC_EXPIRES_ON),admin=env.TASUN_OFFICIAL_DATASET_DIAGNOSTIC_ADMIN;
  const active=()=>Number.isFinite(start)&&Number.isFinite(end)&&end>start&&end-start<=3600000&&now()>=start&&now()<end;
  if(!active()||!text(admin)||admin.length>256||!env.DB)return fail(503,'DIAGNOSTIC_DISABLED');
  if(url.pathname!==PATH||request.method!=='POST')return fail(405,'METHOD');
  if(request.headers.get('Origin')!==ORIGIN)return fail(403,'FORBIDDEN');
  if(url.search||!await emptyDiagnosticBody(request))return fail(400,'BAD_INPUT');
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
   const result=await env.DB.prepare(SNAPSHOT).bind(DOC,OPT).all();
   if(result?.success===false||!Array.isArray(result?.results))throw Error('READ_FAILED');
   const rows=result.results;
   if(rows.length>2*MAX_ROWS||rows.some(r=>!object(r)||typeof r.data!=='string')||[DOC,OPT].some(key=>rows.filter(r=>r.resourceKey===key).length>MAX_ROWS))throw Error('LIMIT_OR_INVALID');
   let bytes=0;const encoder=new TextEncoder();
   for(const row of rows){bytes+=encoder.encode(row.data).length;if(bytes>MAX_BYTES)throw Error('LIMIT_OR_INVALID');}
   return rows;
  }
  if(!await authorize())return fail(403,'AUTHORITY_UNCONFIRMED');
  const first=await snapshot(),second=await snapshot();
  if(!await authorize())return fail(403,'AUTHORITY_CHANGED');
  // Full raw content equality stays internal; no raw values or hashes returned.
  if(JSON.stringify(first)!==JSON.stringify(second))return fail(409,'SNAPSHOT_CHANGED');
  const summary=inspect(first,hydrateRow,dedupeHydratedRows);
  if(!active())return fail(503,'DIAGNOSTIC_DISABLED');
  const ok=Object.values(summary.anomalies).every(n=>n===0);
  return {status:ok?200:409,body:{ok,readOnly:true,scope:'STAGING_CLOUD_SNAPSHOT_ONLY',snapshotsEqual:true,emptyDocuments:summary.counts.documents===0,...summary}};
 }catch{return fail(503,'DIAGNOSTIC_UNAVAILABLE');}
}

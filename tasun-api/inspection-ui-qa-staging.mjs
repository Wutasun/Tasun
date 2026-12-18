// Plan B: exact candidate UI, isolated preview, one new synthetic row/file only. No production deployment.
import candidate from './inspection-qa-candidate/worker_tasun.js';
import {explicitInspectionPageGrant,createInspectionAttachmentBindings} from './inspection-qa-candidate/material-attachment-bindings-candidate.mjs';
export const QA_UID='qa-inspection-pr215-20261218-01';
export const QA_ROOT='/Tasun-C-QA/施工';
export const QA_NAME='QA-PR215-20261218-01.txt';
export const QA_BASE64='UUEtUFIyMTUtQg==';
const marker='QA-PR215-20261218-01',subject='QA TEST ONLY';
const origin='https://tasun-inspection-ui-qa.tasun-g3-pr104-preview.pages.dev';
const host='tasun-worker-staging.wutasun.workers.dev',resource='sxdh-inspection-control';
const prefix='/api/tasun/inspection/attachment/',merge='/api/tasun/merge',read='/api/tasun/read';
export const UI_QA_ORIGIN='https://tasun-inspection-ui-qa.tasun-g3-pr104-preview.pages.dev';
const configuredOrigin='https://tasun-material-login-qa.tasun-g3-pr104-preview.pages.dev';
const pageFile='捷運汐止東湖線-施工查驗管控表.html';
const exactRoot=x=>typeof x==='string'&&x.toLowerCase()===QA_ROOT.toLowerCase();
// Accept only the real page envelope and a single designated row. The caller
// cannot supply a different row, tombstone, page, or sync reason.
export function normalizeUiMerge(b,old){
 if(!sameKeys(b,['resourceKey','pageKey','pageFile','payload','reason'])||b.resourceKey!==resource||b.pageKey!==resource||b.pageFile!==pageFile)return null;
 const p=b.payload;
 if(!record(p))return null;
 const attachment=own(p,'attachmentBase');
 if(!sameKeys(p,attachment?['rows','db','deletedRows','tombstones','attachmentBase']:['rows','db','deletedRows','tombstones'])||!Array.isArray(p.rows)||!Array.isArray(p.db)||!Array.isArray(p.deletedRows)||!Array.isArray(p.tombstones)||p.deletedRows.length||p.tombstones.length||p.db.length>1||JSON.stringify(p.rows)!==JSON.stringify(p.db))return null;
 if(!p.db.length)return !attachment?{noop:true}:null;
 const row=p.db[0];
 if(!old||!qaData(row)||Number(row['項次'])!==Number(JSON.parse(old.data)['項次']))return null;
 const previous=JSON.parse(old.data);
 // Reject any business-field changes apart from attachment; UI adds empty fields.
 const meta=new Set(['uid','pk','resourceKey','pageKey','pageFile','createdAt','updatedAt','rev','deleted','附件','項次']);
 if(Object.keys(row).some(k=>!meta.has(k)&&String(row[k]??'')!==String(previous[k]??'')))return null;
 if(Object.keys(previous).some(k=>!meta.has(k)&&String(row[k]??'')!==String(previous[k]??'')))return null;
 if(!attachment)return row['附件']===previous['附件']&&Number(row.rev)===Number(old.rev)&&Number(row.updatedAt)===Number(old.updatedAt)?{noop:true}:null;
 if(b.reason!=='form-save'||!Number.isSafeInteger(row.updatedAt)||!Number.isSafeInteger(row.rev)||row.rev!==row.updatedAt||row.rev<=Number(old.rev)||row.updatedAt<=Number(old.updatedAt)||Math.abs(row.updatedAt-Date.now())>300000)return null;
 return {body:{resourceKey:resource,payload:{db:[{uid:QA_UID,'附件':row['附件']}],attachmentBase:p.attachmentBase}},clientAt:row.updatedAt};
}
const ops=new Set(['capability','folders','status','upload','verify']);
const record=x=>x&&typeof x==='object'&&!Array.isArray(x);
const own=(x,k)=>Object.hasOwn(x,k);
const fail=(status,error)=>new Response(JSON.stringify({ok:false,error}),{status,headers:{'Content-Type':'application/json','Access-Control-Allow-Origin':origin,'Access-Control-Allow-Credentials':'true','Cache-Control':'no-store'}});
const sameKeys=(v,keys)=>record(v)&&Object.keys(v).length===keys.length&&keys.every(k=>own(v,k));
function qaData(d){return record(d)&&d.uid===QA_UID&&d.pk===QA_UID&&d['抽查紀錄表編號']===marker&&d['抽查項目']===subject&&typeof d['附件']==='string'&&!d.deleted&&!d.pendingDelete&&!d.deletedAt;}
export function qaWriteD1(db,readOnlyD1,{prior,matrixJson}={}){
 const ro=readOnlyD1(db),writes=new WeakMap();
 return {
  prepare(sql){
   const q=String(sql).trim();
   if(!/^INSERT INTO tasun_rows\(resourceKey,uid,data,updatedAt,rev,deleted\)\s+VALUES\(CASE WHEN \(/.test(q))return ro.prepare(sql);
   if(!q.endsWith('deleted=excluded.deleted')||q.includes(';'))throw Error('QA_D1_DENIED');
   return {bind(...args){
    const [key,uid,data,at,rev,deleted]=args.slice(-6);
    const d=JSON.parse(data);
    if(key!==resource||uid!==QA_UID||deleted!==0||!qaData(d)||!Number.isSafeInteger(at)||!Number.isSafeInteger(rev)||!Number.isSafeInteger(Number(d['項次']))||Number(d['項次'])<1)throw Error('QA_D1_DENIED');
    // Add an atomic uniqueness check for the synthetic row's item number.
    const guard='THEN ? ELSE NULL END,?,?,?,?,?)';
    if(q.split(guard).length!==2)throw Error('QA_D1_DENIED');
    if(typeof matrixJson!=='string'||!matrixJson)throw Error('QA_D1_DENIED');
    // Check the exact pre-request row and permission snapshot at commit time.
    const rowGuard=prior
     ? "EXISTS (SELECT 1 FROM tasun_rows WHERE resourceKey=? AND uid=? AND data IS ? AND updatedAt IS ? AND rev IS ? AND deleted=0) AND NOT EXISTS (SELECT 1 FROM tasun_rows WHERE uid=? AND resourceKey<>?)"
     : "NOT EXISTS (SELECT 1 FROM tasun_rows WHERE uid=?)";
    const rowParams=prior?[resource,QA_UID,prior.data,prior.updatedAt,prior.rev,QA_UID,resource]:[QA_UID];
    const guarded=q.replace(guard,"AND ("+rowGuard+") AND EXISTS (SELECT 1 FROM tasun_store WHERE id='auth-table:permMatrix' AND json IS ?) AND NOT EXISTS (SELECT 1 FROM tasun_rows WHERE resourceKey=? AND uid<>? AND deleted=0 AND CAST(json_extract(data,'$.\"項次\"') AS INTEGER)=?) "+guard);
    const statement={};
    writes.set(statement,db.prepare(guarded).bind(...args.slice(0,-6),...rowParams,matrixJson,resource,QA_UID,Number(d['項次']),...args.slice(-6)));
    return statement;
   }};
  },
  async batch(statements){
   if(statements.some(s=>writes.has(s))){
    if(statements.length!==1||!writes.has(statements[0]))throw Error('QA_D1_DENIED');
    return db.batch([writes.get(statements[0])]);
   }
   return ro.batch(statements);
  }
 };
}
async function bounded(request){
 if(request.headers.get('Content-Type')?.split(';')[0]!=='application/json')throw Error('BODY');
 const reader=request.body?.getReader();if(!reader)throw Error('BODY');
 let total=0;const chunks=[];
 try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>16384){await reader.cancel();throw Error('BODY');}chunks.push(value);}}finally{reader.releaseLock();}
 const bytes=new Uint8Array(total);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.byteLength;}
 const v=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));if(!record(v))throw Error('BODY');return v;
}
export async function handleInspectionQa({request,env,mapped,readOnlyD1,worker=candidate}){
 const u=new URL(request.url),path=u.pathname,isMerge=path===merge,isRead=path===read;
 if(!isMerge&&!isRead&&!path.startsWith(prefix))return null;
 if(u.protocol!=='https:'||u.hostname!==host||u.port||request.headers.get('Origin')!==origin)return fail(403,'QA_TARGET_DENIED');
 if(env.TASUN_INSPECTION_ATTACHMENT_ENABLED!=='1')return fail(503,'INSPECTION_QA_DISABLED');
 if(!mapped||env.TASUN_INSPECTION_OAUTH_DIAGNOSTIC_ENABLED!=='0'||env.TASUN_H_J_CREATE_ENABLED!=='0'||env.TASUN_INSPECTION_ATTACHMENT_POLICY!=='explicit-page-grant-v1'||env.TASUN_INSPECTION_ATTACHMENT_ORIGIN!==configuredOrigin||env.TASUN_INSPECTION_ATTACHMENT_ADMIN_ROOT!==QA_ROOT||env.TASUN_INSPECTION_ATTACHMENT_WRITE_ROOT!==QA_ROOT||env.TASUN_H_READONLY_ADMIN_USER!=='alex'||env.TASUN_ALLOW_BROWSER_SESSION_BRIDGE!=='0')return fail(503,'QA_CONFIG_DENIED');
 const op=path.slice(prefix.length);
 if(!isMerge&&!isRead&&!ops.has(op))return fail(403,'QA_OPERATION_DENIED');
 if(request.method==='OPTIONS')return new Response(null,{status:204,headers:{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Credentials':'true','Access-Control-Allow-Methods':'POST,OPTIONS','Access-Control-Allow-Headers':'authorization,content-type,cache-control,pragma,x-tasun-user,x-tasun-role,x-tasun-session-bridge','Cache-Control':'no-store'}});
 if(request.method!=='POST')return fail(405,'METHOD');
 try{
  const headers=new Headers({Origin:origin,'Content-Type':'application/json'});
  const bearer=request.headers.get('Authorization');if(bearer)headers.set('Authorization',bearer);
  const cookie=(request.headers.get('Cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('tasun_session_v4='));if(cookie)headers.set('Cookie',cookie);
  const safe={...mapped,TASUN_INSPECTION_ATTACHMENT_ORIGIN:origin,DEFAULT_PASSWORD_HASH:undefined,TASUN_ALLOW_BROWSER_SESSION_BRIDGE:'0',TASUN_INSPECTION_ATTACHMENT_MAX_BYTES:'1024',TASUN_INSPECTION_ATTACHMENT_MAX_REQUEST_BYTES:'16384',TASUN_INSPECTION_ATTACHMENT_EXTENSIONS:'txt',TASUN_MATERIAL_ATTACHMENT_ADMIN_ROOT:'/Tasun-C-QA/材料',TASUN_MATERIAL_ATTACHMENT_WRITE_ROOT:'/Tasun-C-QA/材料'};
  const getSession=async()=>{
   const r=await worker.fetch(new Request(u.origin+'/api/tasun/me',{headers}),safe);
   const me=await r.json();return r.ok&&me.ok===true&&me.user==='alex'&&me.role==='admin'&&Number.isFinite(me.exp)&&me.exp>Date.now()?{ok:true,me:{u:me.user,r:me.role,exp:me.exp}}:{ok:false};
  };
  const session=await getSession();if(!session.ok)return fail(403,'QA_ACTOR_DENIED');
  const matrix=await mapped.DB.prepare('SELECT json FROM tasun_store WHERE id=?').bind('auth-table:permMatrix').all();
  if(matrix.results?.length!==1||!explicitInspectionPageGrant(JSON.parse(matrix.results[0].json),'alex'))return fail(403,'QA_GRANT_DENIED');
  let b=await bounded(request);
  const rows=await mapped.DB.prepare('SELECT resourceKey,uid,data,updatedAt,rev,deleted FROM tasun_rows WHERE uid=?').bind(QA_UID).all();
  if(!Array.isArray(rows.results)||rows.results.length>1)return fail(409,'QA_UID_CONFLICT');
  const old=rows.results[0],d=old?JSON.parse(old.data):null;
  if(old&&(old.resourceKey!==resource||old.deleted!==0||!qaData(d)))return fail(409,'QA_UID_CONFLICT');
  const scopedReply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json','Access-Control-Allow-Origin':origin,'Access-Control-Allow-Credentials':'true','Cache-Control':'no-store'}});
  // Use actual candidate read/merge responses, never synthesize attachment proof.
  const scopedRows=async()=>{
   const response=await worker.fetch(new Request(u.origin+read,{method:'POST',headers,body:JSON.stringify({resourceKey:resource})}),safe);
   const out=await response.json();
   if(!response.ok||out.ok!==true||!Array.isArray(out.rows))return fail(503,'QA_READ_UNCONFIRMED');
   const rows=out.rows.filter(x=>x.uid===QA_UID);
   if(rows.length!==(old?1:0))return fail(409,'QA_READ_CONFLICT');
   return scopedReply({...out,rows});
  };
  if(isRead){
   if(b.resourceKey!==resource||Object.keys(b).some(k=>!['resourceKey','pageKey','pageFile','reason'].includes(k))||(own(b,'pageKey')&&b.pageKey!==resource)||(own(b,'pageFile')&&b.pageFile!==pageFile))return fail(403,'QA_ROW_DENIED');
   return await scopedRows();
  }
  let clientAt=0;
  if(isMerge&&own(b,'pageKey')){
   const ui=normalizeUiMerge(b,old);
   if(!ui)return fail(403,'QA_UI_MERGE_DENIED');
   if(ui.noop)return await scopedRows();
   b=ui.body;clientAt=ui.clientAt;
  }
  let body=b;
  if(isMerge){
   if(!sameKeys(b,['resourceKey','payload'])||b.resourceKey!==resource||!record(b.payload)||!Array.isArray(b.payload.db)||b.payload.db.length!==1)return fail(403,'QA_ROW_DENIED');
   const row=b.payload.db[0];
   if(!record(row)||row.uid!==QA_UID)return fail(403,'QA_ROW_DENIED');
   if(!old){
    if(!sameKeys(b.payload,['db'])||!sameKeys(row,['uid','附件'])||row['附件']!=='')return fail(403,'QA_SEED_DENIED');
    body={resourceKey:resource,payload:{db:[{uid:QA_UID,pk:QA_UID,'抽查紀錄表編號':marker,'抽查項目':subject,'附件':''}]}};
   }else{
    if(!sameKeys(b.payload,['db','attachmentBase'])||!sameKeys(row,['uid','附件'])||d['附件']!==''||typeof row['附件']!=='string'||!row['附件'])return fail(403,'QA_ATTACH_DENIED');
    const base=b.payload.attachmentBase;
    if(!sameKeys(base,['uid','updatedAt','rev','previousAttachment','nextAttachment'])||base.uid!==QA_UID||base.updatedAt!==old.updatedAt||base.rev!==old.rev||base.previousAttachment!==''||base.nextAttachment!==row['附件'])return fail(409,'QA_BASE_CONFLICT');
    const bindings=createInspectionAttachmentBindings({request,env:safe,requireFreshSession:getSession});
    if(!bindings||!await bindings.authorizeRow(session.me,QA_UID))return fail(403,'QA_GRANT_DENIED');
    const v=await bindings.createService(session.me).verifyDirectoryLink({role:'admin',folder:QA_ROOT,name:QA_NAME,url:row['附件']});
    if(!v?.ok||v.audience!=='no_one'||v.url!==row['附件'])return fail(400,'QA_LINK_UNVERIFIED');
    const now=Math.max(Date.now(),clientAt,Number(old.updatedAt)+1,Number(old.rev)+1);
    body={resourceKey:resource,payload:{db:[{...d,'附件':row['附件'],updatedAt:now,rev:now}],attachmentBase:base}};
   }
  }else{
   if(!old||b.uid!==QA_UID)return fail(403,'QA_ROW_DENIED');
   if(op==='capability'&&!sameKeys(b,['uid']))return fail(403,'QA_BODY_DENIED');
   if(op==='folders'&&!(sameKeys(b,['uid'])||(sameKeys(b,['uid','path'])&&exactRoot(b.path))))return fail(403,'QA_PATH_DENIED');
   if(['status','upload','verify'].includes(op)&&(!exactRoot(b.folder)||b.name!==QA_NAME))return fail(403,'QA_FILE_DENIED');
   if(op==='status'&&!sameKeys(b,['uid','folder','name']))return fail(403,'QA_BODY_DENIED');
   if(op==='upload'&&(!sameKeys(b,['uid','folder','name','base64'])||b.base64!==QA_BASE64||d['附件']!==''))return fail(403,'QA_FILE_DENIED');
   if(op==='verify'&&(!sameKeys(b,['uid','folder','name','url'])||typeof b.url!=='string'||!b.url))return fail(403,'QA_BODY_DENIED');
  }
  const next=new Request(request.url,{method:'POST',headers,body:JSON.stringify(body)});
  const response=await worker.fetch(next,isMerge?{...safe,DB:qaWriteD1(env.DB,readOnlyD1,{prior:old,matrixJson:matrix.results[0].json})}:safe);
  if(!isMerge){
   if(!['capability','folders'].includes(op)||!response.ok)return response;
   const out=await response.json();
   if(out.ok!==true)return scopedReply(out,response.status);
   if(op==='capability')return scopedReply({...out,canCreateFolder:false,canCheckFolderDeletion:false});
   if(!exactRoot(out.root)||!exactRoot(out.path))return fail(403,'QA_PATH_DENIED');
   return scopedReply({...out,folders:[]});
  }
  const out=await response.json();
  // Return only the synthetic row, not the other construction records.
  if(Array.isArray(out.rows))out.rows=out.rows.filter(x=>x.uid===QA_UID);
  delete out.detail;
  return new Response(JSON.stringify(out),{status:response.status,headers:response.headers});
 }catch{return fail(503,'QA_UNCONFIRMED_STOP');}
}

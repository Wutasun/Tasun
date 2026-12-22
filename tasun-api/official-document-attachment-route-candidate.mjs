// Official-document attachment route candidate; disabled unless explicitly configured.
import {createOfficialDocumentAttachmentBindings} from './official-document-attachment-bindings-candidate.mjs';
import {saveOfficialDocumentAttachmentCandidate} from './official-document-attachment-merge-candidate.mjs';
const prefix='/api/tasun/official-documents/attachment/';
const operations=new Map([['capability',null],['folders','listFolders'],['create-folder','createFolder'],['status','inspectDirectoryFile'],['adopt-existing','adoptExistingDirectoryFile'],['delete-folder-check','checkFolderDeletion'],['upload','uploadDirectoryFile'],['verify','verifyDirectoryLink'],['save',null],['readback',null]]);
const fail=(status,error)=>({status,body:{ok:false,error}});
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const signedEditor=m=>m&&typeof m.u==='string'&&m.u&&['admin','write'].includes(m.r)&&(m.source===undefined||m.source==='cookie')&&Number.isFinite(m.exp)&&m.exp>Date.now();
async function boundedJson(request,limit){
 if(!request.body||!Number.isSafeInteger(limit)||limit<1)return fail(400,'BAD_INPUT');
 const length=request.headers.get('Content-Length');
 if(length!==null&&(!/^\d+$/.test(length)||Number(length)>limit))return fail(413,'ATTACHMENT_TOO_LARGE');
 const reader=request.body.getReader(),chunks=[];let count=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;count+=value.byteLength;if(count>limit){await reader.cancel();return fail(413,'ATTACHMENT_TOO_LARGE');}chunks.push(value);}}
 finally{reader.releaseLock();}
 if(length!==null&&Number(length)!==count)return fail(400,'UPLOAD_LENGTH_UNVERIFIED');
 const bytes=new Uint8Array(count);let offset=0;
 for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
 try{const body=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));return record(body)?{body}:fail(400,'BAD_INPUT');}catch{return fail(400,'BAD_INPUT');}
}
export async function handleOfficialDocumentAttachmentCandidate({request,path,env,requireFreshSession}={}){
 const op=typeof path==='string'&&path.startsWith(prefix)?path.slice(prefix.length):'';
 if(!operations.has(op))return fail(404,'NOT_FOUND');
 if(request?.method!=='POST')return fail(405,'METHOD');
 if(env?.TASUN_OFFICIAL_ATTACHMENT_WRITE_HOLD==='1')return fail(503,'OFFICIAL_ATTACHMENT_WRITE_HOLD');
 if(env?.TASUN_OFFICIAL_ATTACHMENT_ENABLED!=='1'||env.TASUN_OFFICIAL_ATTACHMENT_POLICY!=='explicit-page-grant-v1')return fail(503,'ATTACHMENT_DISABLED');
 if(!request.headers.get('Origin')||request.headers.get('Origin')!==env.TASUN_OFFICIAL_ATTACHMENT_ORIGIN)return fail(403,'FORBIDDEN');
 const bindings=createOfficialDocumentAttachmentBindings({request,env,requireFreshSession});
 if(!bindings)return fail(503,'ATTACHMENT_DISABLED');
 try{
  const session=await requireFreshSession(),me=session?.me;
  if(session?.ok!==true||!me)return fail(401,'UNAUTH');
  if(!signedEditor(me))return fail(403,'FORBIDDEN');
  if(op==='delete-folder-check'&&me.r!=='admin')return fail(403,'FOLDER_DELETE_ADMIN_REQUIRED');
  const binary=op==='upload'&&request.headers.get('Content-Type')==='application/octet-stream';
  let body;
  if(binary){
   const encoded=request.headers.get('x-tasun-attachment-meta');
   if(!request.body||!encoded||encoded.length>16384)return fail(400,'BAD_INPUT');
   try{body=JSON.parse(decodeURIComponent(encoded));}catch{return fail(400,'BAD_INPUT');}
   if(!record(body)||!Number.isSafeInteger(body.size)||body.size<1||typeof body.folder!=='string'||typeof body.name!=='string')return fail(400,'BAD_INPUT');
   if(body.size>bindings.maxBytes)return fail(413,'ATTACHMENT_TOO_LARGE');
   const length=request.headers.get('Content-Length');
   if(length!==null&&(!/^\d+$/.test(length)||Number(length)!==body.size))return fail(400,'UPLOAD_LENGTH_UNVERIFIED');
  }else{
   const parsed=await boundedJson(request,op==='upload'?bindings.maxRequestBytes:Math.min(bindings.maxRequestBytes,100000));
   if(parsed.status)return parsed;
   body=parsed.body;
  }
  // Each operation rechecks the exact persisted row, stage, reply, link and version.
  // No request-controlled resource, role, roots, provider or user are forwarded.
  if(!record(body.base)||!record(body.base.target)||!['detail','register'].includes(body.page))return fail(400,'BAD_INPUT');
  const authorized=await bindings.authorize(me,body.page,body.base);
  if(!authorized)return fail(403,'ATTACHMENT_FORBIDDEN');
  if(op==='capability')return {status:200,body:{ok:true,enabled:true,user:me.u,target:body.base.target,rev:body.base.rev,updatedAt:body.base.updatedAt,direction:authorized.direction,canCreateFolder:true,canCheckFolderDeletion:me.r==='admin',maxBytes:bindings.maxBytes}};
  if(op==='readback')return {status:200,body:{ok:true,uid:authorized.row.uid,target:body.base.target,rev:authorized.row.rev,updatedAt:authorized.row.updatedAt,attachment:body.base.previousAttachment,row:authorized.row}};
  if(op==='save'){
   if(typeof body.folder!=='string'||!body.folder||typeof body.name!=='string'||!body.name||typeof body.nextAttachment!=='string')return fail(400,'BAD_INPUT');
   const result=await saveOfficialDocumentAttachmentCandidate({db:env.DB,bindings,me,page:body.page,base:body.base,nextAttachment:body.nextAttachment,nextRev:body.nextRev,nextUpdatedAt:body.nextUpdatedAt,folder:body.folder,name:body.name,recoveryHash:body.recoveryHash,recoverySize:body.recoverySize});
   return {status:200,body:result};
  }
  const role=me.r;
  const args=op==='folders'||op==='delete-folder-check'?{role,path:body.path}:op==='create-folder'?{role,path:body.path,name:body.name}:op==='status'?{role,folder:body.folder,name:body.name}:op==='adopt-existing'?{role,folder:body.folder,name:body.name,size:body.size,contentHash:body.contentHash,preferredUrl:body.base.previousAttachment,recheckAuthority:async()=>{const fresh=await bindings.authorize(me,body.page,body.base);return !!fresh&&fresh.direction===authorized.direction&&fresh.raw.data===authorized.raw.data&&fresh.authority.matrixJson===authorized.authority.matrixJson;}}:op==='verify'?{role,folder:body.folder,name:body.name,url:body.url,expectedContentHash:body.recoveryHash,expectedSize:body.recoverySize}:binary?{role,folder:body.folder,name:body.name,size:body.size,stream:request.body}:{role,folder:body.folder,name:body.name,base64:body.base64};
  const result=await bindings.service[operations.get(op)]({...args,direction:authorized.direction});
  if(!result||typeof result.ok!=='boolean')return fail(502,'ATTACHMENT_RESPONSE_INVALID');
  // Only known provider preflight validation rejections prove no upload began.
  // Never infer this from HTTP status, a later upload/share failure or a timeout.
  const preflightRejected=op==='upload'&&result.ok===false&&result.stage===undefined&&result.uploadConfirmed===undefined&&['ATTACHMENT_FILE_REQUIRED','FOLDER_FORBIDDEN'].includes(result.error);
  return {status:result.ok?200:400,body:preflightRejected?{...result,uploadNotStarted:true}:result};
 }catch(e){
  const codes=new Set(['OFFICIAL_ATTACHMENT_BASE_CONFLICT','OFFICIAL_ATTACHMENT_TARGET_INVALID','OFFICIAL_ATTACHMENT_ALIAS_CONFLICT','OFFICIAL_ATTACHMENT_UNVERIFIED','OFFICIAL_ATTACHMENT_VERSION_INVALID','OFFICIAL_ATTACHMENT_SNAPSHOT_INVALID','ATTACHMENT_FORBIDDEN','ATTACHMENT_DISABLED','ATTACHMENT_CONCURRENT_WRITE','ATTACHMENT_WRITE_UNAVAILABLE','ATTACHMENT_WRITE_UNCONFIRMED']);
  if(codes.has(e?.code))return fail([400,403,409,503].includes(e.status)?e.status:409,e.code);
  return fail(500,'ATTACHMENT_REQUEST_FAILED');
 }
}

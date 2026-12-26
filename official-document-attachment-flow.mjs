// A2/A4 shared frontend candidate. No automatic startup, data writes, or
// fallback to manual/public links. The page supplies its live session and
// feature advertisement; the Worker remains the authorization authority.
const scope='tasun:official-documents:attachment-journal:v1:';
const prefix='/api/tasun/official-documents/attachment/';
const fail=code=>{throw Object.assign(new Error(code),{code});};
const copy=x=>JSON.parse(JSON.stringify(x));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const targetKeys=['rowUid','stageUid','stageType','replyUid','docNo','field','direction'];
const normalizeTarget=t=>Object.fromEntries(targetKeys.map(k=>[k,t?.[k]??'']));
const sameTarget=(a,b)=>same(normalizeTarget(a),normalizeTarget(b));
const sameDocumentIdentity=(a,b)=>targetKeys.filter(k=>k!=='direction').every(k=>(a?.[k]??'')===(b?.[k]??''));
const num=n=>Number.isSafeInteger(n)&&n>=0;
const text=x=>typeof x==='string'&&x.length>0&&x===x.trim();
const validBase=b=>b&&text(b.target?.rowUid)&&text(b.target?.stageUid)&&text(b.target?.docNo)&&b.target?.field==='文號'&&['收文','發文'].includes(b.target.direction)&&['起始文件','監造回覆','統包回覆來文'].includes(b.target.stageType)&&(b.target.stageType==='監造回覆'?text(b.target.replyUid):!b.target.replyUid)&&num(b.rev)&&num(b.updatedAt)&&typeof b.previousAttachment==='string';
const restricted=r=>r?.ok===true&&r.audience==='no_one'&&text(r.folder)&&text(r.url)&&(()=>{try{const u=new URL(r.url);return u.protocol==='https:'&&['dropbox.com','www.dropbox.com'].includes(u.hostname)&&!u.username&&!u.password&&!u.port;}catch{return false;}})();
const exact=(r,j)=>r?.ok===true&&r.uid===j.base.target.rowUid&&sameTarget(r.target,j.base.target)&&r.rev===j.nextRev&&r.updatedAt===j.nextUpdatedAt&&r.attachment===j.nextAttachment;
const validHash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
// Dropbox hashes each 4 MiB block, then hashes the concatenated binary digests.
export async function officialDropboxContentHash(file){
 const block=4*1024*1024;if(!file||!num(file.size)||file.size<1||file.size>50*1024*1024||typeof file.slice!=='function'||!globalThis.crypto?.subtle)fail('ATTACHMENT_FILE_REQUIRED');
 const digests=new Uint8Array(Math.ceil(file.size/block)*32);
 for(let start=0,i=0;start<file.size;start+=block,i++){
  let bytes;try{bytes=await file.slice(start,Math.min(start+block,file.size)).arrayBuffer();}catch{fail('ATTACHMENT_LOCAL_FILE_READ_FAILED');}
  if(bytes.byteLength!==Math.min(block,file.size-start))fail('ATTACHMENT_FILE_REQUIRED');
  digests.set(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),i*32);
 }
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',digests)),n=>n.toString(16).padStart(2,'0')).join('');
}
const validJournal=j=>j&&typeof j.owner==='string'&&['detail','register'].includes(j.page)&&text(j.formId)&&validBase(j.base)&&['upload-pending','upload-rejected','uploaded','prepared','sent','rejected'].includes(j.phase)&&text(j.name)&&text(j.folder)&&(j.originalContentHash===undefined||validHash(j.originalContentHash))&&(j.preflightExisting===undefined||j.preflightExisting===true)&&(j.recoveryHash===undefined||(validHash(j.recoveryHash)&&num(j.size)&&j.size>0))&&(!['uploaded','prepared','sent','rejected'].includes(j.phase)||text(j.nextAttachment))&&(!['prepared','sent','rejected'].includes(j.phase)||(num(j.nextRev)&&num(j.nextUpdatedAt)&&j.nextRev>j.base.rev&&j.nextUpdatedAt>j.base.updatedAt));
export function createOfficialAttachmentTransport({apiBase,getBearer,fetchImpl=(input,init)=>globalThis.fetch(input,init)}={}){
 const root=new URL(apiBase);
 if(root.protocol!=='https:'||root.username||root.password||root.pathname!=='/'||root.search||root.hash)fail('ATTACHMENT_API_INVALID');
 const allowed=new Set(['capability','folders','create-folder','delete-folder-check','status','adopt-existing','upload','verify','save','readback']);
 return async function request(op,body,file){
  if(!allowed.has(op))fail('ATTACHMENT_API_INVALID');
  const headers={},token=getBearer?.();
  if(token)headers.Authorization='Bearer '+token;
  let payload;
  if(file!==undefined){
   if(op!=='upload')fail('ATTACHMENT_API_INVALID');
   headers['Content-Type']='application/octet-stream';
   headers['x-tasun-attachment-meta']=encodeURIComponent(JSON.stringify({...body,size:file.size}));
   payload=file;
  }else{headers['Content-Type']='application/json';payload=JSON.stringify(body);}
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),op==='upload'?120000:35000);
  try{
   const res=await fetchImpl(new URL(prefix+op,root),{method:'POST',headers,body:payload,credentials:'include',cache:'no-store',redirect:'error',signal:controller.signal});
   const value=await res.json();
   if(!res.ok||value?.ok!==true)throw Object.assign(new Error('ATTACHMENT_REQUEST_REJECTED'),{code:'ATTACHMENT_REQUEST_REJECTED',status:res.status,serverCode:typeof value?.error==='string'?value.error:'',rejected:[400,401,403,409].includes(res.status),uploadNotStarted:op==='upload'&&res.status===400&&value?.ok===false&&value.uploadNotStarted===true&&['ATTACHMENT_FILE_REQUIRED','FOLDER_FORBIDDEN'].includes(value.error)});
   return value;
  }catch(e){if(e?.code==='ATTACHMENT_REQUEST_REJECTED')throw e;if(controller.signal.aborted||e?.name==='AbortError')fail('ATTACHMENT_TIMEOUT');if(e instanceof SyntaxError)fail('ATTACHMENT_RESPONSE_INVALID');if(e instanceof TypeError)fail('ATTACHMENT_NETWORK');throw e;}finally{clearTimeout(timer);}
 };
}
export function createOfficialAttachmentFlow({page,base,formId,getSession,isCurrent,isEnabled,request,storage,locks,now=Date.now}={}){
 if(!['detail','register'].includes(page)||!validBase(base)||!text(formId)||typeof getSession!=='function'||typeof request!=='function'||typeof isCurrent!=='function'||typeof isEnabled!=='function'||!storage||typeof locks?.request!=='function')fail('ATTACHMENT_CONTEXT_INVALID');
 base=copy({...base,target:normalizeTarget(base.target)});
 const initial=getSession(),owner=initial?.user,role=initial?.role;
 if(!text(owner)||!['admin','write'].includes(role))fail('ATTACHMENT_FORBIDDEN');
 const key=scope+encodeURIComponent(owner);
 let closed=false,epoch=0,cap=null,folder='',root='',folders=[],file=null,busy=false,supersededReceipt=null;
 function current(){const s=getSession();return !closed&&s?.user===owner&&s?.role===role&&isCurrent()===true&&isEnabled()===true;}
 function check(){if(!current())fail('ATTACHMENT_CONTEXT_CHANGED');}
 function read(){
  let raw;try{raw=storage.getItem(key);}catch{fail('ATTACHMENT_JOURNAL_UNAVAILABLE');}
  if(raw===null)return null;
  let j;try{j=JSON.parse(raw);}catch{fail('ATTACHMENT_JOURNAL_INVALID');}
  if(!validJournal(j)||j.owner!==owner)fail('ATTACHMENT_JOURNAL_INVALID');
  return j;
 }
 function write(j){
  try{storage.setItem(key,JSON.stringify(j));if(!same(read(),j))fail('ATTACHMENT_JOURNAL_UNAVAILABLE');}catch{fail('ATTACHMENT_JOURNAL_UNAVAILABLE');}
 }
 function clear(j){if(!same(read(),j))fail('ATTACHMENT_JOURNAL_CHANGED');storage.removeItem(key);if(read()!==null)fail('ATTACHMENT_JOURNAL_UNAVAILABLE');}
 const lock=fn=>locks.request(key,{mode:'exclusive'},fn);
 const context=()=>({page,base});
 function matching(j){return j?.owner===owner&&j.page===page&&sameTarget(j.base.target,base.target);}
 function original(j){return matching(j)&&j.formId===formId&&same(j.base,base);}
 // A newer exact persisted base is not an old transaction receipt.
 function superseded(j){return matching(j)&&j.phase==='sent'&&base.previousAttachment===j.nextAttachment&&base.rev>=j.nextRev&&base.updatedAt>=j.nextUpdatedAt&&(base.rev>j.nextRev||base.updatedAt>j.nextUpdatedAt);}
 function currentProof(r,j){return superseded(j)&&r?.ok===true&&r.uid===base.target.rowUid&&sameTarget(r.target,base.target)&&r.rev===base.rev&&r.updatedAt===base.updatedAt&&r.attachment===j.nextAttachment&&r.row?.uid===r.uid&&r.row.rev===r.rev&&r.row.updatedAt===r.updatedAt&&(r.row.deleted===false||r.row.deleted===0||r.row.deleted===undefined);}
 function canAdoptExisting(j){return matching(j)&&same(j.base,base)&&j.phase==='upload-pending'&&num(j.size)&&j.size>0;}
 const recoveryArgs=j=>j.recoveryHash?{recoveryHash:j.recoveryHash,recoverySize:j.size}:{};
 const recoveryVerified=(r,j)=>restricted(r)&&r.url===j.nextAttachment&&r.folder.toLowerCase()===j.folder.toLowerCase()&&(!j.recoveryHash||r.contentMatched===true);
 const unchangedProof=(r,j)=>r?.ok===true&&r.uid===j.base.target.rowUid&&sameTarget(r.target,j.base.target)&&r.rev===j.base.rev&&r.updatedAt===j.base.updatedAt&&r.attachment===j.base.previousAttachment;
 const unchangedAdoption=j=>validHash(j?.recoveryHash)&&j.nextAttachment===j.base.previousAttachment;
 // Only abandonment of a known unsent/rejected operation may ignore the old
 // direction; it must use the current exact persisted base for readback.
 function canAbandon(j){return j?.owner===owner&&j.page===page&&sameDocumentIdentity(j.base.target,base.target)&&['upload-rejected','uploaded','prepared','rejected'].includes(j.phase);}
 async function perform(fn,{allowPending=false}={}){
  check();if(busy)fail('ATTACHMENT_BUSY');busy=true;
  try{return await lock(async()=>{check();if(!allowPending&&read())fail('ATTACHMENT_PENDING');const seq=epoch;const result=await fn(()=>{check();if(seq!==epoch)fail('ATTACHMENT_CONTEXT_CHANGED');});return result;});}
  finally{busy=false;}
 }
 function validCapability(r){return r?.ok===true&&r.enabled===true&&r.user===owner&&r.direction===base.target.direction&&sameTarget(r.target,base.target)&&r.rev===base.rev&&r.updatedAt===base.updatedAt&&num(r.maxBytes)&&r.maxBytes>0;}
 async function refreshCapability(after){const r=await request('capability',context());after();if(!validCapability(r))fail('ATTACHMENT_FORBIDDEN');cap=r;return r;}
 async function list(path,after){
  const r=await request('folders',{...context(),...(path?{path}:{})});after();
  if(r?.ok!==true||!text(r.path)||!text(r.root)||!Array.isArray(r.folders)||!r.folders.every(f=>text(f.name)&&text(f.path)))fail('ATTACHMENT_FOLDER_UNVERIFIED');
  const lower=x=>x.toLowerCase(),within=(x,r)=>lower(x)===lower(r)||lower(x).startsWith(lower(r)+'/');
  if(!within(r.path,r.root)||r.folders.some(f=>!within(f.path,r.root)||lower(f.path.slice(0,f.path.lastIndexOf('/')))!==lower(r.path))||(path&&lower(path)!==lower(r.path)))fail('ATTACHMENT_FOLDER_UNVERIFIED');
  if(root&&lower(root)!==lower(r.root))fail('ATTACHMENT_FOLDER_UNVERIFIED');
  root=r.root;folder=r.path;folders=copy(r.folders);return {root,folder,folders:copy(folders)};
 }
 function state(){const j=read();return {busy,direction:base.target.direction,ownsPending:matching(j),canAdoptExisting:canAdoptExisting(j),canAdoptWithoutFile:canAdoptExisting(j)&&validHash(j.originalContentHash),canContinueAdoption:original(j)&&validHash(j.recoveryHash)&&['uploaded','prepared'].includes(j.phase),canAbandon:canAbandon(j),originalPending:original(j),authorized:!!cap,canCreateFolder:cap?.canCreateFolder===true,canCheckFolderDeletion:cap?.canCheckFolderDeletion===true,folder,root,folders:copy(folders),file:file?{name:file.name,size:file.size}:null,pendingFile:matching(j)?{name:j.name,size:j.size,folder:j.folder}:null,pending:read()?.phase??null};}
 return {
  state,
  authorize:()=>perform(after=>refreshCapability(after)),
  selectFile:chosen=>{check();if(busy||read()||!cap||!chosen||!text(chosen.name)||!num(chosen.size)||chosen.size<1||chosen.size>cap.maxBytes)fail('ATTACHMENT_FILE_REQUIRED');epoch++;file=chosen;cap=null;folder='';root='';folders=[];},
  openDropbox:()=>perform(async after=>{await refreshCapability(after);return list(undefined,after);}),
  selectFolder:path=>perform(async after=>{if(!cap||!folder||!folders.some(f=>f.path===path))fail('ATTACHMENT_FOLDER_UNVERIFIED');await refreshCapability(after);return list(path,after);}),
  parentFolder:()=>perform(async after=>{if(!cap||!root||!folder||folder.toLowerCase()===root.toLowerCase())fail('ATTACHMENT_FOLDER_UNVERIFIED');const parent=folder.slice(0,folder.lastIndexOf('/'));await refreshCapability(after);return list(parent,after);}),
  refreshFolders:()=>perform(async after=>{if(!folder)fail('ATTACHMENT_FOLDER_UNVERIFIED');await refreshCapability(after);return list(folder,after);}),
  createFolder:name=>perform(async after=>{if(!folder||!text(name)||!cap?.canCreateFolder)fail('ATTACHMENT_FOLDER_UNVERIFIED');await refreshCapability(after);if(!cap.canCreateFolder)fail('ATTACHMENT_FORBIDDEN');await request('create-folder',{...context(),path:folder,name});after();return list(folder,after);}),
  checkFolderDeletion:()=>perform(async after=>{if(role!=='admin'||!folder||!cap?.canCheckFolderDeletion)fail('ATTACHMENT_FORBIDDEN');await refreshCapability(after);const r=await request('delete-folder-check',{...context(),path:folder});after();if(r?.deletionEnabled!==false)fail('ATTACHMENT_FOLDER_UNVERIFIED');return r;}),
  upload:()=>perform(async after=>{
   if(!cap||!folder||!file)fail('ATTACHMENT_FILE_REQUIRED');await refreshCapability(after);
   if(file.size>cap.maxBytes)fail('ATTACHMENT_FILE_REQUIRED');
   const originalContentHash=await officialDropboxContentHash(file);after();
   const prior=await request('status',{...context(),folder,name:file.name});after();
   const j={owner,page,formId,base,phase:'upload-pending',folder,name:file.name,size:file.size,originalContentHash};
   if(prior?.fileState==='present'){write({...j,preflightExisting:true});return {ok:true,existing:true};}
   if(prior?.fileState!=='absent')fail('ATTACHMENT_EXISTING_UNVERIFIED');
   write(j); // Persist BEFORE sending; even a timeout cannot authorize another upload.
   let r;
   try{r=await request('upload',{...context(),folder,name:file.name},file);}
   catch(e){if(current()&&same(read(),j)&&e?.uploadNotStarted===true)write({...j,phase:'upload-rejected'});throw e;}
   after();
   if(!same(read(),j)||!restricted(r)||r.folder.toLowerCase()!==folder.toLowerCase())fail('ATTACHMENT_UPLOAD_UNCONFIRMED');
   write({...j,phase:'uploaded',nextAttachment:r.url});return {ok:true};
  }),
  status:()=>perform(async after=>{const j=read();if(!matching(j)||j.phase!=='upload-pending')fail('ATTACHMENT_PENDING');const r=await request('status',{...context(),folder:j.folder,name:j.name});after();return {fileState:r.fileState};},{allowPending:true}),
  // Explicitly adopt an existing file, never infer that the earlier upload succeeded.
  // A legacy journal has no original content hash; user reselects the intended file
  // with exact pending name and size, then the server checks live provider metadata.
  adoptExisting:chosen=>perform(async after=>{
   const j=read();if(!canAdoptExisting(j))fail('ATTACHMENT_PENDING');
   if(chosen&&(chosen.name!==j.name||chosen.size!==j.size))fail('ATTACHMENT_FILE_REQUIRED');
   if(!chosen&&!validHash(j.originalContentHash))fail('ATTACHMENT_FILE_REQUIRED');
   await refreshCapability(after);if(j.size>cap.maxBytes)fail('ATTACHMENT_FILE_REQUIRED');
   let contentHash=j.originalContentHash;
   if(chosen){contentHash=await officialDropboxContentHash(chosen);after();if(j.originalContentHash&&contentHash!==j.originalContentHash)fail('ATTACHMENT_CONTENT_MISMATCH');}
   after();
   if(!same(read(),j))fail('ATTACHMENT_PENDING');
   const r=await request('adopt-existing',{...context(),folder:j.folder,name:j.name,size:j.size,contentHash});after();
   if(!same(read(),j)||!restricted(r)||r.folder.toLowerCase()!==j.folder.toLowerCase()||r.adoptedExisting!==true||r.contentMatched!==true)fail('ATTACHMENT_UNVERIFIED');
   write({...j,formId,phase:'uploaded',nextAttachment:r.url,recoveryHash:contentHash});if(chosen)file=chosen;folder=j.folder;
   return {ok:true,adoptedExisting:true};
  },{allowPending:true}),
  cancelExisting:()=>perform(async after=>{
   const j=read();if(!canAdoptExisting(j))fail('ATTACHMENT_PENDING');after();
   // Only the preflight path is known never to have issued an upload.
   if(j.preflightExisting===true){clear(j);return {ok:true,cancelled:true};}
   return {ok:true,cancelled:false};
  },{allowPending:true}),
  confirm:()=>perform(async after=>{
   const j=read();if(!original(j)||j.phase!=='uploaded')fail('ATTACHMENT_PENDING');
   const r=await request('verify',{...context(),folder:j.folder,name:j.name,url:j.nextAttachment,...recoveryArgs(j)});after();
   if(!same(read(),j)||!recoveryVerified(r,j))fail('ATTACHMENT_UNVERIFIED');
   const version=Math.max(now(),base.rev+1,base.updatedAt+1);
   if(!num(version))fail('ATTACHMENT_VERSION_INVALID');
   write({...j,phase:'prepared',nextRev:version,nextUpdatedAt:version});return {ok:true};
  },{allowPending:true}),
  save:()=>perform(async after=>{
   const j=read();if(!original(j)||j.phase!=='prepared')fail('ATTACHMENT_PENDING');
   // Already-linked existing file: no data mutation or synthetic version advance.
   if(unchangedAdoption(j)){
    const verified=await request('verify',{...context(),folder:j.folder,name:j.name,url:j.nextAttachment,...recoveryArgs(j)});after();
    if(!same(read(),j)||!recoveryVerified(verified,j))fail('ATTACHMENT_UNVERIFIED');
    const proof=await request('readback',context());after();
    if(!same(read(),j)||!unchangedProof(proof,j))fail('ATTACHMENT_WRITE_UNCONFIRMED');
    return {ok:true,unchanged:true,proof:copy(proof),journal:copy(j)};
   }
   const sent={...j,phase:'sent'};write(sent);
   let r;try{r=await request('save',{...context(),nextAttachment:j.nextAttachment,nextRev:j.nextRev,nextUpdatedAt:j.nextUpdatedAt,folder:j.folder,name:j.name,...recoveryArgs(j)});}
   catch(e){if(current()&&same(read(),sent)&&e?.rejected===true)write({...sent,phase:'rejected'});throw e;}
   after();if(!same(read(),sent)||!exact(r,j))fail('ATTACHMENT_WRITE_UNCONFIRMED');
   // Keep the journal until a separate authenticated request verifies the row.
   const verified=await request('readback',{page,base:{target:j.base.target,rev:j.nextRev,updatedAt:j.nextUpdatedAt,previousAttachment:j.nextAttachment}});
   after();if(!same(read(),sent)||!exact(verified,j))fail('ATTACHMENT_WRITE_UNCONFIRMED');
   return {ok:true,proof:copy(verified),journal:copy(sent)};
  },{allowPending:true}),
  recoverReadback:()=>perform(async after=>{
   const j=read();if(!matching(j)||j.phase!=='sent')fail('ATTACHMENT_PENDING');
   supersededReceipt=null;
   if(superseded(j)){
    const r=await request('readback',context());after();
    if(!same(read(),j)||!currentProof(r,j))fail('ATTACHMENT_WRITE_UNCONFIRMED');
    const result={ok:true,superseded:true,proof:copy(r),journal:copy(j)};
    supersededReceipt=copy(result);return result;
   }
   // A newer but non-matching base cannot fall back to the old receipt.
   if(base.rev>j.nextRev||base.updatedAt>j.nextUpdatedAt)fail('ATTACHMENT_WRITE_UNCONFIRMED');
   const r=await request('readback',{page,base:{target:j.base.target,rev:j.nextRev,updatedAt:j.nextUpdatedAt,previousAttachment:j.nextAttachment}});
   after();if(!same(read(),j)||!exact(r,j))fail('ATTACHMENT_WRITE_UNCONFIRMED');return {ok:true,proof:copy(r),journal:copy(j)};
  },{allowPending:true}),
  // Explicitly abandon an unsent operation or a definitively rejected save.
  // Unknown uploads and possibly committed writes must remain pending.
  recoverAbandoned:()=>perform(async after=>{
   const j=read();if(!canAbandon(j))fail('ATTACHMENT_PENDING');
   const r=await request('readback',context());after();
   if(!same(read(),j)||r?.ok!==true||r.uid!==base.target.rowUid||!sameTarget(r.target,base.target)||r.rev!==base.rev||r.updatedAt!==base.updatedAt||r.attachment!==base.previousAttachment)fail('ATTACHMENT_WRITE_UNCONFIRMED');
   return {ok:true,abandoned:true,proof:copy(r),journal:copy(j)};
  },{allowPending:true}),
  acknowledgeAbandoned:({journal,proof})=>perform(async after=>{
   const j=read();if(!canAbandon(j)||!same(j,journal)||proof?.ok!==true||proof.uid!==base.target.rowUid||!sameTarget(proof.target,base.target)||proof.rev!==base.rev||proof.updatedAt!==base.updatedAt||proof.attachment!==base.previousAttachment)fail('ATTACHMENT_WRITE_UNCONFIRMED');
   after();clear(j);return true;
  },{allowPending:true}),
  // Page must install the independently read cloud row before calling this.
  acknowledgeProjection:({journal,proof,unchanged,superseded: newer})=>perform(async after=>{const j=read();if(!same(j,journal)||!(newer===true?supersededReceipt&&same(supersededReceipt.journal,j)&&same(supersededReceipt.proof,proof)&&currentProof(proof,j):unchanged===true?original(j)&&j.phase==='prepared'&&unchangedAdoption(j)&&unchangedProof(proof,j):j.phase==='sent'&&exact(proof,j)))fail('ATTACHMENT_WRITE_UNCONFIRMED');after();clear(j);supersededReceipt=null;return true;},{allowPending:true}),
  close:()=>{closed=true;epoch++;cap=null;file=null;folders=[];supersededReceipt=null;},
 };
}

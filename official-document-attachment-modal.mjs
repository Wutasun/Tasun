// Adapter shared by the two existing R715 document-number dialogs.
import {createOfficialAttachmentTransport} from './official-document-attachment-flow.mjs';
import {mountOfficialDocumentAttachmentWizard} from './official-document-attachment-wizard.mjs';
import {resolveOfficialDocumentAttachment,resolveOfficialDocumentDirection} from './official-document-attachment-target.mjs';
// Fresh feature advertisement only; never a substitute for server capability authorization.
export function readOfficialDocumentAttachmentState(data){
 if(data?.ok!==true||data.resourceKey!=='official-documents'||!Array.isArray(data.rows))throw Error('ATTACHMENT_UNCONFIRMED');
 if(['officialDocumentAttachmentProtected','officialDocumentAttachmentEnabled','officialDocumentAttachmentWriteHold'].some(key=>typeof data[key]!=='boolean'))throw Error('ATTACHMENT_FLAGS_INVALID');
 return {protected:data.officialDocumentAttachmentProtected||data.officialDocumentAttachmentEnabled||data.officialDocumentAttachmentWriteHold,enabled:data.officialDocumentAttachmentEnabled&&!data.officialDocumentAttachmentWriteHold};
}
export function officialAttachmentDiagnostic(error){
 const entries=[error,...(Array.isArray(error?.variantFailures)?error.variantFailures:[]),...(Array.isArray(error?.failures)?error.failures:[])];
 const statuses=[...new Set(entries.map(e=>Number(e?.status)).filter(n=>Number.isInteger(n)&&n>=400&&n<=599))];
 const known=error?.message;
 const code=known==='ATTACHMENT_FLAGS_INVALID'?'FLAGS_INVALID':known==='ATTACHMENT_UNCONFIRMED'?'INVALID_RESPONSE':statuses.includes(403)?'HTTP_403':statuses.includes(401)?'HTTP_401':statuses.some(n=>n>=500)?'HTTP_5XX':statuses.length?'HTTP_ERROR':entries.some(e=>e?.name==='AbortError'||e?.name==='TimeoutError'||/TIMEOUT|DEADLINE|BUDGET_EXHAUSTED/i.test(String(e?.code||e?.error||e?.message||'')))?'TIMEOUT':'READ_FAILED';
 return {code,statuses};
}
export function createOfficialDocumentModalController({page,getSession,getApiBase,getBearer,readCloud,locate,isClean,project,onComplete,legacyDrive,notify}={}){
 let active=null,pendingInitialization=null;
 const el=id=>document.getElementById(id);
 const hint=()=>el('rOfficialDocumentAttachmentHint');
 const setHint=value=>{const h=hint();if(h)h.textContent=value;};
 const report=error=>{const d=officialAttachmentDiagnostic(error);if(typeof window!=='undefined')window.__TASUN_OFFICIAL_ATTACHMENT_READ_DIAGNOSTIC__=Object.freeze({page:page==='detail'?'detail':'register',code:d.code,statuses:Object.freeze(d.statuses),at:Date.now()});return d.code;};
 const markUnconfirmed=(c,error)=>{c.ready=false;c.enabled=false;c.protected=true;c.failureCode=officialAttachmentDiagnostic(error).code;const url=el('r715DocNoUrl'),drive=el('btnR715DocNoDrive');if(url)url.readOnly=true;if(drive)drive.disabled=false;setHint('尚未確認雲端功能狀態；原超連結保留，暫不允許修改。 ('+report(error)+')');};
 const sameActor=c=>{const s=getSession();return s?.user===c.owner&&s?.role===c.role&&getApiBase()===c.apiBase&&getBearer()===c.bearer&&['admin','write'].includes(s.role);};
 const live=c=>active===c&&c.input?.isConnected&&el('r715DocNoModal')?.classList.contains('show')&&sameActor(c);
 function close(){
  const c=active;active=null;c?.wizard?.close();
  const host=el('rOfficialDocumentAttachmentHost');if(host)host.replaceChildren();
 }
 function initialRead(c){
  if(!live(c))return Promise.reject(Error('ATTACHMENT_CONTEXT_CHANGED'));
  const previous=pendingInitialization;
  if(previous&&previous.owner===c.owner&&previous.role===c.role&&previous.apiBase===c.apiBase&&previous.bearer===c.bearer&&c.bearer)return previous.promise;
  const entry={owner:c.owner,role:c.role,apiBase:c.apiBase,bearer:c.bearer};
  entry.promise=Promise.resolve().then(()=>{if(!sameActor(c))throw Error('ATTACHMENT_CONTEXT_CHANGED');return readCloud();}).finally(()=>{if(pendingInitialization===entry)pendingInitialization=null;});
  pendingInitialization=entry;
  return entry.promise;
 }
 function open(input){
  close();
  const s=getSession(),url=el('r715DocNoUrl'),drive=el('btnR715DocNoDrive');
  const c={input,owner:s?.user,role:s?.role,apiBase:getApiBase(),bearer:getBearer(),recoveryUsed:false,oldUrl:String(input?.dataset?.url||''),docNo:String(input?.value||''),protected:true,enabled:false,ready:false,wizard:null};
  active=c;if(url)url.readOnly=true;if(drive){drive.disabled=true;drive.textContent='文件上傳';}
  setHint('正在確認文件附件功能狀態…');
  return initialize(c);
 }
 function initialize(c){
  const url=el('r715DocNoUrl'),drive=el('btnR715DocNoDrive');
  c.load=initialRead(c).then(data=>{
   if(!live(c))return;
   const state=readOfficialDocumentAttachmentState(data);
   c.protected=state.protected;
   c.enabled=state.enabled;
   c.ready=true;c.failureCode=null;
   if(url)url.readOnly=c.protected;
   if(drive)drive.disabled=false;
   setHint(c.enabled?'請先儲存文號及其他修改，再執行文件上傳。':c.protected?'文件上傳暫停；保留原超連結。':'安全附件功能尚未啟用；維持原超連結操作。');
  }).catch(error=>{if(live(c))markUnconfirmed(c,error);});
  return c.load;
 }
 function canApply(url){
  const c=active;
  if(!c||!live(c))return false;
  if(c.wizard){notify('請先關閉文件上傳作業區。');return false;}
  if(c.protected&&url!==c.oldUrl){notify('文件超連結須經安全文件上傳流程，不可手動修改。');return false;}
  return true;
 }
 async function start(){
  const c=active;if(!c||!live(c))return;
  if(c.wizard||c.starting)return;
  if(!c.ready){
   if(c.failureCode==='TIMEOUT'&&!c.recoveryUsed){
    c.recoveryUsed=true;c.starting=true;
    const drive=el('btnR715DocNoDrive');if(drive)drive.disabled=true;
    setHint('正在重新確認文件附件功能狀態…');
    try{await initialize(c);}finally{c.starting=false;}
    return;
   }
   notify('尚未確認雲端附件功能，請重新開啟文號表單。');return;
  }
  if(!c.protected){
   c.starting=true;
   try{
    const data=await readCloud();if(!live(c))return;
    const state=readOfficialDocumentAttachmentState(data);
    if(state.protected){markUnconfirmed(c,Error('ATTACHMENT_UNCONFIRMED'));notify('雲端附件功能狀態已變更，請重新開啟文號表單。');return;}
    legacyDrive();
   }catch(error){if(live(c)){markUnconfirmed(c,error);notify('尚未確認雲端附件功能，請重新開啟文號表單。');}}
   finally{c.starting=false;}
   return;
  }
  if(!c.enabled){notify('文件上傳功能目前暫停。');return;}
  const locator=locate(c.input);
  if(!locator){notify('此文號尚未正式儲存。請套用文號、儲存並確認雲端同步，再由明細表編輯該文號上傳文件。');return;}
  if(!isClean(locator)||el('r715DocNoName')?.value!==c.docNo||el('r715DocNoUrl')?.value!==c.oldUrl){notify('請先儲存其他表單修改，再重新開啟文件上傳。');return;}
  c.starting=true;
  const stillCurrent=()=>live(c)&&isClean(locator)&&el('r715DocNoName')?.value===c.docNo&&el('r715DocNoUrl')?.value===c.oldUrl&&JSON.stringify(locate(c.input))===JSON.stringify(locator);
  try{
   let data,state;
   try{data=await readCloud();if(!stillCurrent())throw Error('ATTACHMENT_CONTEXT_CHANGED');state=readOfficialDocumentAttachmentState(data);}
   catch(error){if(live(c))markUnconfirmed(c,error);throw error;}
   if(!state.enabled||!state.protected||data.officialDocumentAttachmentEnabled!==true){markUnconfirmed(c,Error('ATTACHMENT_UNCONFIRMED'));throw Error('ATTACHMENT_DISABLED');}
   const matches=data.rows.filter(r=>r?.uid===locator.rowUid&&!r.deleted);
   if(matches.length!==1)throw Error('ATTACHMENT_TARGET_INVALID');
   const row=matches[0],target={...locator,docNo:c.docNo,field:'文號'},resolved=resolveOfficialDocumentAttachment(row,target);
   try{target.direction=resolveOfficialDocumentDirection(row,target);}catch{notify('請先確認並儲存本階段「收／發文」選項，再執行文件上傳。');return;}
   if(resolved.previousAttachment!==c.oldUrl)throw Error('ATTACHMENT_BASE_CONFLICT');
   const base={target,rev:row.rev,updatedAt:row.updatedAt,previousAttachment:resolved.previousAttachment};
   const formId=globalThis.crypto?.randomUUID?.();if(!formId)throw Error('ATTACHMENT_CONTEXT_INVALID');
   const request=createOfficialAttachmentTransport({apiBase:c.apiBase,getBearer});
   c.wizard=mountOfficialDocumentAttachmentWizard({host:el('rOfficialDocumentAttachmentHost'),flowOptions:{page,base,formId,getSession,isCurrent:stillCurrent,isEnabled:()=>c.enabled,request,storage:localStorage,locks:navigator.locks},
    project:async result=>{
     if(!stillCurrent())return false;
     const proof=result?.proof,verifiedRow=proof?.row;
     if(!verifiedRow||verifiedRow.uid!==target.rowUid||verifiedRow.rev!==proof.rev||verifiedRow.updatedAt!==proof.updatedAt||resolveOfficialDocumentAttachment(verifiedRow,target).previousAttachment!==proof.attachment)return false;
     const verifyProjection=candidate=>{try{return candidate.uid===target.rowUid&&candidate.rev===proof.rev&&candidate.updatedAt===proof.updatedAt&&resolveOfficialDocumentAttachment(candidate,target).previousAttachment===proof.attachment;}catch{return false;}};
     return project({locator,base,proof,row:verifiedRow,verifyProjection,superseded:result.superseded===true});
    },
    onComplete:result=>{if(live(c)){notify(result.superseded?'目前雲端附件及版本已核對；未重送或變更資料。':result.abandoned?'已採用目前雲端資料；未重送或刪除 Dropbox 檔案。':result.unchanged?'既有附件及原連結已驗證，獨立雲端讀回完成；未重送、未修改資料。':'單筆文件已儲存並完成獨立雲端讀回。');onComplete({locator,row:result.proof.row});}},
    onClose:result=>{c.wizard=null;if(result?.message&&live(c)){setHint(result.message);notify(result.message);el('btnR715DocNoDrive')?.focus?.();}}
   });
  }catch{if(live(c))notify('未能確認原資料列、版本或附件授權。請先完成雲端同步並重新開啟表單。');}
  finally{c.starting=false;}
 }
 return {open,close,start,canApply};
}

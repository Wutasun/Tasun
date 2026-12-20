// Adapter shared by the two existing R715 document-number dialogs.
import {createOfficialAttachmentTransport} from './official-document-attachment-flow.mjs';
import {mountOfficialDocumentAttachmentWizard} from './official-document-attachment-wizard.mjs';
import {resolveOfficialDocumentAttachment,resolveOfficialDocumentDirection} from './official-document-attachment-target.mjs';
export function createOfficialDocumentModalController({page,getSession,getApiBase,getBearer,readCloud,locate,isClean,project,onComplete,legacyDrive,notify}={}){
 let active=null;
 const el=id=>document.getElementById(id);
 const hint=()=>el('rOfficialDocumentAttachmentHint');
 const setHint=value=>{const h=hint();if(h)h.textContent=value;};
 const sameActor=c=>{const s=getSession();return s?.user===c.owner&&s?.role===c.role&&getApiBase()===c.apiBase&&['admin','write'].includes(s.role);};
 const live=c=>active===c&&c.input?.isConnected&&el('r715DocNoModal')?.classList.contains('show')&&sameActor(c);
 function close(){
  const c=active;active=null;c?.wizard?.close();
  const host=el('rOfficialDocumentAttachmentHost');if(host)host.replaceChildren();
 }
 function open(input){
  close();
  const s=getSession(),url=el('r715DocNoUrl'),drive=el('btnR715DocNoDrive');
  const c={input,owner:s?.user,role:s?.role,apiBase:getApiBase(),oldUrl:String(input?.dataset?.url||''),docNo:String(input?.value||''),protected:true,enabled:false,ready:false,wizard:null};
  active=c;if(url)url.readOnly=true;if(drive){drive.disabled=true;drive.textContent='文件上傳';}
  setHint('正在確認文件附件功能狀態…');
  c.load=Promise.resolve().then(()=>readCloud()).then(data=>{
   if(!live(c))return;
   if(data?.ok!==true||data.resourceKey!=='official-documents'||!Array.isArray(data.rows))throw Error('ATTACHMENT_UNCONFIRMED');
   c.protected=data.officialDocumentAttachmentProtected===true||data.officialDocumentAttachmentEnabled===true||data.officialDocumentAttachmentWriteHold===true;
   c.enabled=data.officialDocumentAttachmentEnabled===true&&data.officialDocumentAttachmentWriteHold!==true;
   c.ready=true;
   if(url)url.readOnly=c.protected;
   if(drive)drive.disabled=false;
   setHint(c.enabled?'請先儲存文號及其他修改，再執行文件上傳。':c.protected?'文件上傳暫停；保留原超連結。':'安全附件功能尚未啟用；維持原超連結操作。');
  }).catch(()=>{if(live(c)){if(drive)drive.disabled=false;setHint('尚未確認雲端功能狀態；原超連結保留，暫不允許修改。');}});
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
  if(!c.ready){notify('尚未確認雲端附件功能，請重新開啟文號表單。');return;}
  if(!c.protected){legacyDrive();return;}
  if(!c.enabled){notify('文件上傳功能目前暫停。');return;}
  const locator=locate(c.input);
  if(!locator){notify('此文號尚未正式儲存。請套用文號、儲存並確認雲端同步，再由明細表編輯該文號上傳文件。');return;}
  if(!isClean(locator)||el('r715DocNoName')?.value!==c.docNo||el('r715DocNoUrl')?.value!==c.oldUrl){notify('請先儲存其他表單修改，再重新開啟文件上傳。');return;}
  c.starting=true;
  const stillCurrent=()=>live(c)&&isClean(locator)&&el('r715DocNoName')?.value===c.docNo&&el('r715DocNoUrl')?.value===c.oldUrl&&JSON.stringify(locate(c.input))===JSON.stringify(locator);
  try{
   const data=await readCloud();if(!stillCurrent())throw Error('ATTACHMENT_CONTEXT_CHANGED');
   if(data?.ok!==true||data.resourceKey!=='official-documents'||data.officialDocumentAttachmentEnabled!==true||data.officialDocumentAttachmentWriteHold===true){c.enabled=false;throw Error('ATTACHMENT_DISABLED');}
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
     return project({locator,base,proof,row:verifiedRow,verifyProjection});
    },
    onComplete:result=>{if(live(c)){notify(result.abandoned?'已採用目前雲端資料；未重送或刪除 Dropbox 檔案。':'單筆文件已儲存並完成獨立雲端讀回。');onComplete({locator,row:result.proof.row});}},
    onClose:()=>{c.wizard=null;}
   });
  }catch{if(live(c))notify('未能確認原資料列、版本或附件授權。請先完成雲端同步並重新開啟表單。');}
  finally{c.starting=false;}
 }
 return {open,close,start,canApply};
}

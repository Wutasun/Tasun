// Shared presentation only. No implicit upload, save, retry or provider access.
import {createOfficialAttachmentFlow} from './official-document-attachment-flow.mjs';
const labels={
 'ATTACHMENT_PENDING':'已有未確認的文件作業，禁止重送。',
 'ATTACHMENT_CONTEXT_CHANGED':'表單、帳號或功能狀態已變更，請重新開啟。',
 'ATTACHMENT_JOURNAL_UNAVAILABLE':'無法安全保存待確認紀錄，已停止作業。',
 'ATTACHMENT_CONTEXT_INVALID':'未取得完整資料識別或瀏覽器不支援安全鎖定。',
 'ATTACHMENT_FORBIDDEN':'未取得此文件的上傳授權。',
 'ATTACHMENT_FILE_REQUIRED':'請選擇符合大小限制的本端檔案。',
 'ATTACHMENT_FOLDER_UNVERIFIED':'授權目錄尚未確認。',
 'ATTACHMENT_UPLOAD_UNCONFIRMED':'上傳結果未確認，請查詢檔案狀態，不得重送。',
 'ATTACHMENT_WRITE_UNCONFIRMED':'單筆儲存或獨立讀回未確認，禁止再次儲存。',
 'ATTACHMENT_UNVERIFIED':'限制分享連結驗證未通過。',
 'ATTACHMENT_CONTENT_MISMATCH':'雲端檔案內容或大小不一致，保留原附件及待確認紀錄。',
 'ATTACHMENT_EXISTING_LINK_UNAVAILABLE':'未找到符合限制分享要求的既有連結；不建立公開連結、不重送。',
 'ATTACHMENT_EXISTING_UNVERIFIED':'未能驗證既有檔案，保留待確認紀錄。',
 'ATTACHMENT_REQUEST_REJECTED':'伺服器拒絕或尚未確認本次操作。'
};
function node(tag,attributes={},text=''){
 const e=document.createElement(tag);
 for(const [k,v] of Object.entries(attributes)){if(k==='className')e.className=v;else e.setAttribute(k,v);}
 if(text)e.textContent=text;return e;
}
export function mountOfficialDocumentAttachmentWizard({host,flowOptions,project,onComplete,onClose}={}){
 if(!host||typeof project!=='function'||typeof onComplete!=='function')throw Error('ATTACHMENT_CONTEXT_INVALID');
 const flow=createOfficialAttachmentFlow(flowOptions);
 const panel=node('section',{'aria-label':'文件上傳作業區',className:'rOfficialAttachmentWizard'});
 panel.style.cssText='display:grid;gap:.55rem;margin-top:.75rem;padding:.75rem;border:1px solid currentColor;border-radius:.5rem;min-width:0;';
 const title=node('strong',{},'文件上傳作業區'),hint=node('div',{role:'status','aria-live':'polite'},'正在確認附件授權…'),info=node('div',{},'尚未選擇檔案'),current=node('div',{},'目前授權目錄：尚未開啟');
 info.style.overflowWrap=current.style.overflowWrap='anywhere';
 const controls=node('div');controls.style.cssText='display:flex;flex-wrap:wrap;gap:.4rem;align-items:center;';
 const file=node('input',{type:'file',hidden:'hidden','aria-label':'選擇本端文件'});
 const adoptFile=node('input',{type:'file',hidden:'hidden','aria-label':'重新選擇待確認的原始文件'});
 const select=node('select',{'aria-label':'選擇授權子目錄'});select.style.maxWidth='100%';
 const button=(name,action)=>{const b=node('button',{type:'button',className:'btn ghost'},name);b.addEventListener('click',action);return b;};
 let closed=false,working=false,authorizationStarted=false;
 function status(message){if(!closed)hint.textContent=message;}
 function render(){
  if(closed)return;
  let s;try{s=flow.state();}catch(e){status(labels[e.code]||'待確認紀錄無法讀取，已停止。');for(const b of controls.querySelectorAll('button,select,input'))b.disabled=true;cancel.disabled=false;return;}
  const locked=working||s.busy;
  const shownFile=s.file||s.pendingFile;
  info.textContent=shownFile?'檔案：'+shownFile.name+(Number.isSafeInteger(shownFile.size)?'（'+shownFile.size.toLocaleString('zh-TW')+' bytes）':''):'尚未選擇檔案';
  current.textContent='本階段：'+s.direction+'；目前授權目錄：'+(s.folder||s.pendingFile?.folder||'尚未開啟');
  select.replaceChildren(node('option',{value:''},'使用目前目錄'));
  for(const f of s.folders)select.appendChild(node('option',{value:f.path},f.name));
  choose.disabled=locked||!s.authorized||!!s.pending;
  drive.disabled=locked||!!s.pending||!s.file;
  select.disabled=locked||!s.folder||!!s.pending;
  parent.disabled=locked||!s.folder||s.folder.toLowerCase()===s.root.toLowerCase()||!!s.pending;
  refresh.disabled=locked||!s.folder||!!s.pending;
  create.disabled=locked||!s.canCreateFolder||!s.folder||!!s.pending;
  deletion.hidden=!s.canCheckFolderDeletion;
  deletion.disabled=locked||!s.canCheckFolderDeletion||!s.folder||!!s.pending;
  upload.disabled=locked||!s.authorized||!s.folder||!s.file||!!s.pending;
  confirm.disabled=locked||!s.originalPending||s.pending!=='uploaded';
  save.disabled=locked||!s.originalPending||s.pending!=='prepared';
  inspect.disabled=locked||!s.ownsPending||s.pending!=='upload-pending';
  adopt.hidden=!s.canAdoptExisting;adopt.disabled=locked||!s.canAdoptExisting;
  recover.disabled=locked||!s.ownsPending||s.pending!=='sent';
  abandon.disabled=locked||!s.canAbandon;
  cancel.disabled=locked;
 }
 async function run(fn,success){
  if(closed||working)return;
  working=true;render();status('處理中…');
  try{const r=await fn();if(!closed)status(typeof success==='function'?success(r):success||'完成。');}
  catch(e){if(!closed)status(labels[e?.serverCode]||labels[e?.code]||'操作未完成，請保留原資料及待確認紀錄。');}
  finally{working=false;render();}
 }
 const choose=button('開啟本端檔案 1',()=>file.click());
 file.addEventListener('change',()=>{try{const f=file.files?.[0];if(f){flow.selectFile(f);status('已選取檔案，尚未上傳。');}}catch(e){status(labels[e?.code]||'無法選取檔案。');}finally{file.value='';render();}});
 const drive=button('開啟 Dropbox 2',()=>run(()=>flow.openDropbox(),'已取得授權目錄。'));
 select.addEventListener('change',()=>{const path=select.value;if(path)run(()=>flow.selectFolder(path),'已選取子目錄。');});
 const parent=button('返回上層',()=>run(()=>flow.parentFolder(),'已返回上層。'));
 const create=button('新增子目錄 2-2',()=>{const name=window.prompt('請輸入子目錄名稱');if(name)run(()=>flow.createFolder(name),'子目錄已確認。');});
 const refresh=button('重新整理 2-3',()=>run(()=>flow.refreshFolders(),'目錄已更新。'));
 const deletion=button('刪除子目錄安全檢查',()=>run(()=>flow.checkFolderDeletion(),'安全檢查完成；未刪除任何目錄。'));
 const upload=button('上傳附件 3',()=>run(()=>flow.upload(),'上傳及限制分享已確認，請執行確認附件 4。'));
 const confirm=button('確認附件 4',()=>run(()=>flow.confirm(),'連結已再次驗證，尚未儲存資料。'));
 async function finish(result){
  // The page must apply the independently read server row to the exact
  // current document before the journal can be cleared.
  if(await project(result)!==true)throw Object.assign(Error('ATTACHMENT_WRITE_UNCONFIRMED'),{code:'ATTACHMENT_WRITE_UNCONFIRMED'});
  if(result.abandoned){await flow.acknowledgeAbandoned(result);status('已採用目前雲端資料；未刪除 Dropbox 檔案。');}
  else{await flow.acknowledgeProjection(result);status(result.unchanged?'既有附件與原連結一致，已完成獨立雲端讀回；未重送、未修改資料。':'單筆附件已儲存並完成雲端讀回。');}
  onComplete(result);close();
 }
 const save=button('儲存 5',()=>run(async()=>finish(await flow.save())));
 const inspect=button('查詢未確認檔案',()=>run(()=>flow.status(),r=>r.fileState==='present'?'檔案存在；不代表本次新上傳成功。可選擇驗證並採用既有附件，禁止重送。':'檔案狀態：'+String(r.fileState||'未確認')+'；不得自動重送。'));
 const adopt=button('驗證並採用既有附件',()=>{if(window.confirm('請重新選擇原本要上傳的文件。僅比對雲端既有檔案與限制分享連結，不會重送、覆蓋或刪除檔案；比對成功後仍需確認及儲存。'))adoptFile.click();});
 adoptFile.addEventListener('change',()=>{const f=adoptFile.files?.[0];adoptFile.value='';if(f)run(()=>flow.adoptExisting(f),'既有附件內容及限制分享連結已驗證；不是新上傳成功。請執行確認附件 4。');});
 const recover=button('重新核對雲端（不重送）',()=>run(async()=>finish(await flow.recoverReadback())));
 const abandon=button('採用雲端資料（安全復原）',()=>{if(window.confirm('確定放棄尚未送出的附件變更、確定未執行的上傳或已遭伺服器拒絕的儲存？僅採用目前雲端資料，不重送、不刪除 Dropbox 檔案。'))run(async()=>finish(await flow.recoverAbandoned()));});
 function close(){if(closed)return;closed=true;flow.close();panel.remove();onClose?.();}
 const cancel=button('取消',()=>{let p;try{p=flow.state().pending;}catch{p='unknown';}if(p&&!window.confirm('已有待確認紀錄。關閉不會刪除 Dropbox 檔案，也不會重送或清除紀錄。確定關閉？'))return;close();});
 controls.append(choose,file,drive,select,parent,create,refresh,deletion,upload,confirm,save,inspect,adopt,adoptFile,recover,abandon,cancel);
 panel.append(title,info,current,controls,hint);host.appendChild(panel);
 render();
 if(!authorizationStarted){authorizationStarted=true;run(()=>flow.authorize(),'已取得本筆文件上傳授權。');}
 return {close,render};
}

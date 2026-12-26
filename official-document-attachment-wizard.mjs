// Shared presentation only. No implicit upload, save, retry or provider access.
import {createOfficialAttachmentFlow} from './official-document-attachment-flow.mjs';
const labels={
 'ATTACHMENT_PENDING':'已有未確認的文件作業，禁止重送。',
 'ATTACHMENT_CONTEXT_CHANGED':'表單、帳號或功能狀態已變更，請重新開啟。',
 'ATTACHMENT_JOURNAL_UNAVAILABLE':'無法安全保存待確認紀錄，已停止作業。',
 'ATTACHMENT_CONTEXT_INVALID':'未取得完整資料識別或瀏覽器不支援安全鎖定。',
 'ATTACHMENT_FORBIDDEN':'未取得此文件的上傳授權。',
 'ATTACHMENT_FILE_REQUIRED':'請選擇原本的檔案（檔名、大小必須相符）。',
 'ATTACHMENT_FOLDER_UNVERIFIED':'授權目錄尚未確認。',
 'ATTACHMENT_UPLOAD_UNCONFIRMED':'上傳結果未確認，請查詢檔案狀態，不得重送。',
 'ATTACHMENT_WRITE_UNCONFIRMED':'單筆儲存或獨立讀回未確認，禁止再次儲存。',
 'ATTACHMENT_UNVERIFIED':'限制分享連結驗證未通過。',
 'ATTACHMENT_CONTENT_MISMATCH':'雲端檔案內容或大小不一致，保留原附件及待確認紀錄。',
 'ATTACHMENT_EXISTING_LINK_UNAVAILABLE':'未找到符合限制分享要求的既有連結；不建立公開連結、不重送。',
 'ATTACHMENT_LINK_LIST_INCOMPLETE':'Dropbox 連結清單不完整，無法安全確認。請按「取消」保留紀錄，不重送。',
 'ATTACHMENT_RESTRICTED_LINK_CONFLICT':'Dropbox 已有連結，但無法驗證為既有存取權限限定。請按「取消」保留紀錄，不重送、不修改分享權限。',
 'ATTACHMENT_CREATED_LINK_UNVERIFIED':'Dropbox 新建連結的身分或分享權限未通過驗證。請按「取消」保留紀錄，不重送。',
 'LINK_UNVERIFIED':'Dropbox 連結的檔案身分或分享權限未通過驗證。請按「取消」保留紀錄，不重送。',
 'ATTACHMENT_EXISTING_UNVERIFIED':'未能驗證既有檔案，保留待確認紀錄。',
 'ATTACHMENT_TIMEOUT':'雲端回應逾時；請保留待確認紀錄，勿重送。',
 'ATTACHMENT_LOCAL_FILE_READ_FAILED':'無法讀取原始檔案；請確認檔案已下載至本端，再選取一次。',
 'ATTACHMENT_NETWORK':'網路連線失敗；請確認網路後再查詢，勿重送。',
 'ATTACHMENT_RESPONSE_INVALID':'伺服器回應格式異常；請保留待確認紀錄。',
 'DROPBOX_AUTH_FAILED':'Dropbox 授權失效；請聯絡管理員，勿重送。',
 'DROPBOX_SCOPE_MISSING':'Dropbox 授權範圍不足；請聯絡管理員。',
 'DROPBOX_ACCESS_DENIED':'Dropbox 拒絕存取；請確認目錄權限。',
 'ATTACHMENT_REQUEST_FAILED':'伺服器處理失敗；請保留待確認紀錄，勿重送。',
 'ATTACHMENT_REQUEST_REJECTED':'伺服器拒絕或尚未確認本次操作；請保留待確認紀錄。'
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
 const adoptFile=node('input',{type:'file','aria-label':'選擇原始文件'});adoptFile.style.maxWidth='100%';
 const select=node('select',{'aria-label':'選擇授權子目錄'});select.style.maxWidth='100%';
 const button=(name,action)=>{const b=node('button',{type:'button',className:'btn ghost'},name);b.addEventListener('click',action);return b;};
 let closed=false,working=false,authorizationStarted=false,chosenForAdoption=null;
 function status(message){if(!closed){hint.textContent=message;if(dialog.open)dialogHint.textContent=message;}}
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
  adopt.hidden=!(s.canAdoptExisting||s.canContinueAdoption);adopt.disabled=locked||adopt.hidden;
  const needsFile=s.canAdoptExisting&&!s.canAdoptWithoutFile;
  adoptFile.hidden=!needsFile;adoptFile.disabled=locked;
  dialogConfirm.disabled=locked||!(s.canAdoptExisting||s.canContinueAdoption)||(needsFile&&!chosenForAdoption);
  dialogCancel.disabled=locked;
  recover.disabled=locked||!s.ownsPending||s.pending!=='sent';
  abandon.disabled=locked||!s.canAbandon;
  cancel.disabled=locked;
 }
 async function run(fn,success,{returnToDocumentOnFailure=false}={}){
  if(closed||working)return;
  working=true;render();status('處理中…');
  try{const r=await fn();if(!closed)status(typeof success==='function'?success(r):success||'完成。');}
  catch(e){if(!closed){let s={};try{s=flow.state();}catch{}const message=labels[e?.serverCode]||labels[e?.code]||'操作未完成，請保留原資料及待確認紀錄。';if(returnToDocumentOnFailure){const reason=message.replace(/請按「取消」保留紀錄[，,]?/g,'');const next=s.pending==='sent'?'儲存結果未確認；如需復原，重新開啟「文件上傳」後點選「重新核對雲端（不重送）」。':'已返回新增文號表單，原超連結及待確認紀錄保留；無須重送。';close({kind:'blocked',message:reason+' '+next});}else if(s.pending==='sent'){if(dialog.open)dialog.close();status(message+' 下一步：點選「重新核對雲端（不重送）」。');}else status(message);}}
  finally{working=false;render();}
 }
 const choose=button('開啟本端檔案 1',()=>file.click());
 file.addEventListener('change',()=>{try{const f=file.files?.[0];if(f){flow.selectFile(f);status('已選取檔案。下一步：點選「開啟 Dropbox 2」。');}}catch(e){status(labels[e?.code]||'無法選取檔案。');}finally{file.value='';render();}});
 const drive=button('開啟 Dropbox 2',()=>run(()=>flow.openDropbox(),'已取得授權目錄。下一步：選擇子目錄，或直接點選「上傳附件 3」。'));
 select.addEventListener('change',()=>{const path=select.value;if(path)run(()=>flow.selectFolder(path),'已選取子目錄。下一步：繼續選擇下一層，或點選「上傳附件 3」。');});
 const parent=button('返回上層',()=>run(()=>flow.parentFolder(),'已返回上層。'));
 const create=button('新增子目錄 2-2',()=>{const name=window.prompt('請輸入子目錄名稱');if(name)run(()=>flow.createFolder(name),'子目錄已確認。');});
 const refresh=button('重新整理 2-3',()=>run(()=>flow.refreshFolders(),'目錄已更新。'));
 const deletion=button('刪除子目錄安全檢查',()=>run(()=>flow.checkFolderDeletion(),'安全檢查完成；未刪除任何目錄。'));
 const upload=button('上傳附件 3',()=>run(async()=>{
  try{const r=await flow.upload();if(r.existing){showExisting();return {existing:true};}return r;}
  catch(e){if(flow.state().canAdoptExisting){try{const r=await flow.status();if(r.fileState==='present'){showExisting();return {existing:true};}}catch{} }throw e;}
 },r=>r.existing?duplicateHint():'上傳及限制分享已確認。下一步：點選「確認附件 4」。'));
 const confirm=button('確認附件 4',()=>run(()=>flow.confirm(),'連結已再次驗證。下一步：點選「儲存 5」。'));
 async function finish(result){
  // The page must apply the independently read server row to the exact
  // current document before the journal can be cleared.
  if(await project(result)!==true)throw Object.assign(Error('ATTACHMENT_WRITE_UNCONFIRMED'),{code:'ATTACHMENT_WRITE_UNCONFIRMED'});
  if(result.abandoned){await flow.acknowledgeAbandoned(result);status('已採用目前雲端資料；未刪除 Dropbox 檔案。');}
  else{await flow.acknowledgeProjection(result);status(result.superseded?'目前雲端附件及版本已核對；未重送、未修改資料。':result.unchanged?'既有附件與原連結一致，已完成獨立雲端讀回；未重送、未修改資料。':'單筆附件已儲存並完成雲端讀回。');}
  onComplete(result);close();
 }
 const save=button('儲存 5',()=>run(async()=>finish(await flow.save())));
 const inspect=button('查詢未確認檔案',()=>run(async()=>{const r=await flow.status();if(r.fileState==='present'&&flow.state().canAdoptExisting)showExisting();return r;},r=>r.fileState==='present'?(flow.state().canAdoptExisting?duplicateHint():'檔案存在，但目前資料版本不符；請保留待確認紀錄。'):'檔案狀態：'+String(r.fileState||'未確認')+'；不得自動重送。'));
 const dialog=node('dialog',{'aria-label':'重複文件確認'});
 dialog.style.cssText='color:inherit;background:#1b211a;border:1px solid currentColor;border-radius:.8rem;padding:1rem;max-width:min(90vw,36rem);width:100%;box-sizing:border-box;';
 const dialogTitle=node('strong',{},'重複文件確認'),dialogInfo=node('div',{},''),dialogHint=node('div',{role:'status','aria-live':'polite'},'');
 dialogInfo.style.cssText='margin:.8rem 0;overflow-wrap:anywhere;';
 dialogHint.style.cssText='margin:.8rem 0;overflow-wrap:anywhere;';
 const dialogButtons=node('div');dialogButtons.style.cssText='display:flex;gap:.5rem;justify-content:flex-end;flex-wrap:wrap;';
 const dialogConfirm=button('確認',()=>run(async()=>{
  let s=flow.state();
  if(s.canAdoptExisting)await flow.adoptExisting(chosenForAdoption||undefined);
  s=flow.state();if(s.canContinueAdoption&&s.pending==='uploaded')await flow.confirm();
  s=flow.state();if(!s.canContinueAdoption||s.pending!=='prepared')throw Object.assign(Error('ATTACHMENT_PENDING'),{code:'ATTACHMENT_PENDING'});
  await finish(await flow.save());
 },undefined,{returnToDocumentOnFailure:true}));
 const dialogCancel=button('取消',()=>run(async()=>{
  let result=null;if(flow.state().canAdoptExisting)result=await flow.cancelExisting();
  close({kind:'cancelled',message:result?.cancelled?'已取消，原超連結保留；未上傳或變更資料。':'已取消，原超連結及待確認紀錄保留，未重送。'});
 },undefined,{returnToDocumentOnFailure:true}));
 dialog.addEventListener('cancel',e=>{e.preventDefault();if(!working)dialogCancel.click();});
 adoptFile.addEventListener('change',()=>{chosenForAdoption=adoptFile.files?.[0]||null;dialogHint.textContent=chosenForAdoption?'已選取原始檔案。請按「確認」自動驗證及儲存。':'請選擇原始檔案。';render();});
 dialogButtons.append(dialogConfirm,dialogCancel);dialog.append(dialogTitle,dialogInfo,adoptFile,dialogHint,dialogButtons);
 function duplicateHint(){const s=flow.state();return s.canAdoptExisting&&!s.canAdoptWithoutFile?'發現同名文件。請在確認視窗選擇原始檔案，再按「確認」；或按「取消」。':'發現同名文件。請按「確認」自動驗證及儲存，或按「取消」。';}
 function showExisting(){
  const s=flow.state();if(!(s.canAdoptExisting||s.canContinueAdoption))return;
  if(dialog.open)return;
  chosenForAdoption=null;adoptFile.value='';
  const f=s.pendingFile;dialogInfo.textContent='檔案：'+(f?.name||'')+'。確認後系統自動比對內容、驗證限制分享連結、儲存及讀回；不重送、不覆蓋、不刪除。';
  dialogHint.textContent=s.canAdoptExisting&&!s.canAdoptWithoutFile?'舊待確認紀錄尚無內容雜湊。請在本視窗選擇原始 PDF，再按「確認」。':'請按「確認」採用既有附件，或按「取消」。';
  dialog.showModal();render();
 }
 const adopt=button('驗證並採用既有附件',showExisting);
 const recover=button('重新核對雲端（不重送）',()=>run(async()=>finish(await flow.recoverReadback())));
 const abandon=button('採用雲端資料（安全復原）',()=>{if(window.confirm('確定放棄尚未送出的附件變更、確定未執行的上傳或已遭伺服器拒絕的儲存？僅採用目前雲端資料，不重送、不刪除 Dropbox 檔案。'))run(async()=>finish(await flow.recoverAbandoned()));});
 function close(result){if(closed)return;closed=true;if(dialog.open)dialog.close();flow.close();panel.remove();onClose?.(result);}
 const cancel=button('取消',()=>{let p;try{p=flow.state().pending;}catch{p='unknown';}if(p&&!window.confirm('已有待確認紀錄。關閉不會刪除 Dropbox 檔案，也不會重送或清除紀錄。確定關閉？'))return;close();});
 controls.append(choose,file,drive,select,parent,create,refresh,deletion,upload,confirm,save,inspect,adopt,recover,abandon,cancel);
 panel.append(title,info,current,controls,hint,dialog);host.appendChild(panel);
 render();
 if(!authorizationStarted){authorizationStarted=true;const s=flow.state();if(s.canAdoptExisting)run(async()=>{const r=await flow.status();if(r.fileState==='present')showExisting();return r;},r=>r.fileState==='present'?duplicateHint():'檔案尚未確認；請保留紀錄，勿重送。');else if(s.canContinueAdoption)showExisting();else if(s.pending)status(s.pending==='sent'?'儲存結果未確認；請點選「重新核對雲端（不重送）」。':'已有待確認紀錄；請依可用按鍵復原，不得重送。');else run(()=>flow.authorize(),'已取得本筆文件上傳授權。下一步：點選「開啟本端檔案 1」。');}
 return {close,render};
}

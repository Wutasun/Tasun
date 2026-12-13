/* Material attachments only. No shared credentials, persistent tokens or automatic overwrite. */
(function(root){
"use strict";
const APP_KEY="9wyaszrqob5ha9d";
const DEFAULT_FOLDER="/捷運汐止東湖線監造專案/施工查驗/材料";
const MAX_BYTES=150000000;
const scopes="files.metadata.read files.content.write sharing.read sharing.write";
const callbackType="tasun-dropbox-attachment-oauth-v1";
const b64url=bytes=>btoa(String.fromCharCode(...bytes)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
const random=()=>b64url(crypto.getRandomValues(new Uint8Array(32)));
function callbackUrl(){
 const u=new URL("dropbox-attachment-callback.html",location.href);
 if(location.protocol!=="https:" && !(location.protocol==="http:" && location.hostname==="localhost"))throw Error("請使用 HTTPS 或 localhost 測試環境。");
 return u.href;
}
function active(check){if(!check())throw Error("表單已關閉、切換或權限已變更。");}
async function authorize(check,backend=null,forceLogin=false){
 active(check);
 if(location.origin===B2_ORIGIN&&!backend)throw Error("Staging 必須使用 B3 後端授權。");
 const redirect=callbackUrl(), verifier=random(), state=random();
 const popup=window.open("about:blank","_blank","popup,width=620,height=760");
 if(!popup)throw Error("請允許開啟 Dropbox 授權視窗後再試。");
 try{
  const grantVersion=backend?(await backend("grant-version",{})).version:null;
  const challenge=b64url(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(verifier))));
  active(check);
  const url=new URL("https://www.dropbox.com/oauth2/authorize");
  url.search=new URLSearchParams({client_id:APP_KEY,response_type:"code",redirect_uri:redirect,state,code_challenge:challenge,code_challenge_method:"S256",token_access_type:backend?"offline":"online",scope:scopes}).toString();
  if(backend&&forceLogin)url.searchParams.set("force_reauthentication","true");
  const code=await new Promise((resolve,reject)=>{
   let interval,timeout;
   function cleanup(){window.removeEventListener("message",receive);clearInterval(interval);clearTimeout(timeout);}
   function receive(e){
    if(e.origin!==location.origin || e.source!==popup || !e.data || e.data.type!==callbackType || e.data.state!==state)return;
    cleanup();
    if(e.data.error || typeof e.data.code!=="string" || !e.data.code)reject(Error("Dropbox 授權未完成。"));
    else resolve(e.data.code);
   }
   window.addEventListener("message",receive);
   interval=setInterval(()=>{if(!check()||popup.closed){cleanup();reject(Error("Dropbox 授權已取消。"));}},500);
   timeout=setTimeout(()=>{cleanup();reject(Error("Dropbox 授權逾時。"));},180000);
   try{popup.location.replace(url.href);}catch(e){cleanup();reject(e);}
  });
  active(check);
  if(backend){
   const result=await backend("exchange",{code,verifier,version:grantVersion});
   active(check);
   return backendClient(result,check,backend);
  }
  const response=await fetch("https://api.dropboxapi.com/oauth2/token",{method:"POST",credentials:"omit",cache:"no-store",referrerPolicy:"no-referrer",body:new URLSearchParams({code,grant_type:"authorization_code",client_id:APP_KEY,code_verifier:verifier,redirect_uri:redirect})});
  if(!response.ok)throw Error("Dropbox 授權交換失敗（"+response.status+"）。");
  const result=await response.json();
  active(check);
  if(typeof result.access_token!=="string"||!result.access_token)throw Error("未取得有效 Dropbox 授權。");
  const seconds=Number(result.expires_in);
  if(!Number.isFinite(seconds)||seconds<=0)throw Error('Dropbox 未提供有效授權期限。');
  return client(result.access_token,check,Date.now()+seconds*1000);
 }finally{try{popup.close();}catch(_e){}}
}
function asciiJson(obj){return JSON.stringify(obj).replace(/[\u007f-\uffff]/g,c=>"\\u"+c.charCodeAt(0).toString(16).padStart(4,"0"));}
function safeLink(link,existingPublic=false){
 try{
  const u=new URL(link.url);
  const p=link.link_permissions||{};
  const visibility=p.resolved_visibility&&p.resolved_visibility[".tag"];
  const audience=p.effective_audience&&p.effective_audience[".tag"];
  if(u.protocol!=="https:"||u.hostname!=="www.dropbox.com"||u.username||u.password||u.port||!/^\/(?:scl\/fi|s)\/[^/]+\/[^/]+\/?$/.test(u.pathname))return "";
  const access=p.link_access_level&&p.link_access_level[".tag"];
  if(existingPublic&&visibility==="public"&&audience==="public"&&access==="viewer")return u.href;
  const restrictedVisibility=["team_only","shared_folder_only","no_one"];
  const restrictedAudience=["members","team","no_one"];
  if(visibility&&!restrictedVisibility.includes(visibility))return "";
  if(audience&&!restrictedAudience.includes(audience))return "";
  if(!visibility&&!audience)return "";
  if(access&&access!=="viewer")return "";
  return u.href;
 }catch(_e){return "";}
}
function client(token,check,expiresAt=Infinity){
 let credential=token;
 async function call(endpoint,arg,file){
  active(check);
  if(!credential||Date.now()+30000>=expiresAt){credential="";const e=Error("Dropbox 授權已到期，請重新授權。");e.status=401;throw e;}
  const headers={Authorization:"Bearer "+credential};
  let body,host;
  if(file){host="https://content.dropboxapi.com/2/";headers["Dropbox-API-Arg"]=asciiJson(arg);headers["Content-Type"]="application/octet-stream";body=file;}
  else{host="https://api.dropboxapi.com/2/";headers["Content-Type"]="application/json";body=JSON.stringify(arg);}
  const response=await fetch(host+endpoint,{method:"POST",headers,body,credentials:"omit",cache:"no-store",referrerPolicy:"no-referrer"});
  if(!response.ok){if(response.status===401)credential="";const err=Error("Dropbox 操作失敗（"+response.status+"）。");err.status=response.status;if(response.status===409){try{const body=await response.json();err.dropboxError=body.error||null;}catch(_e){}}throw err;}
  const result=await response.json();
  active(check);return result;
 }
 async function folders(path){
  let data=await call("files/list_folder",{path,recursive:false,include_deleted:false});
  let result=[];
  for(;;){
   result.push(...data.entries.filter(e=>e[".tag"]==="folder"&&typeof e.path_display==="string").map(e=>({name:e.name,path:e.path_display,id:e.id})));
   if(!data.has_more)break;
   data=await call("files/list_folder/continue",{cursor:data.cursor});
  }
  return result;
 }
 async function upload(path,file){
  active(check);
  if(!file||typeof file.name!=="string"||!file.name||/[\/\\]/.test(file.name)||file.name==="."||file.name==="..")throw Error("檔案名稱無效。");
  if(!Number.isFinite(file.size)||file.size>MAX_BYTES)throw Error("單檔上限 150 MB，請選擇較小檔案。");
  if(typeof path!=="string"||(path!==""&&!path.startsWith("/")))throw Error("上傳目錄無效。");
  const result=await call("files/upload",{path:path+"/"+file.name,mode:{".tag":"add"},autorename:true,mute:false,strict_conflict:false},file);
  if(!result.id||!result.path_display)throw Error("未取得上傳檔案識別碼。");
  return result;
 }
 async function existingFile(path){
  active(check);
  if(typeof path!=="string"||!path.startsWith("/")||path.endsWith("/")||path.split("/").some(x=>x==="."||x===".."))throw Error("請輸入完整 Dropbox 檔案路徑。");
  const result=await call("files/get_metadata",{path,include_deleted:false});
  if(result[".tag"]!=="file"||!result.id||!result.path_display)throw Error("指定路徑不是有效檔案。");
  return result;
 }
 async function share(file){
  active(check);
  if(!file||!file.id)throw Error("缺少已上傳檔案識別碼。");
  const tag=x=>{const t=typeof x==="string"?x:x&&x[".tag"];return typeof t==="string"&&/^[a-z_]{1,60}$/.test(t)?t:"missing";};
  let link, candidates=[], reason="none", settingsReason="";
  const path=file.path_display||file.id;
  try{link=await call("sharing/create_shared_link_with_settings",{path,settings:{audience:{".tag":"no_one"},access:{".tag":"viewer"}}});candidates.push(link);}
  catch(e){
   if(e.status!==409)throw e;
   const problem=e.dropboxError||{};
   reason=tag(problem);
   if(reason==="settings_error")settingsReason=tag(problem.settings_error);
   const existing=problem.shared_link_already_exists;
   if(reason==="shared_link_already_exists"&&existing&&existing.metadata)candidates.push(existing.metadata);
   // Do not silently reinterpret arbitrary conflicts as an existing link.
   // A read-only list lookup is safe even when a creation policy rejected the request.
   let data=await call("sharing/list_shared_links",{path,direct_only:true});
   for(;;){
    if(Array.isArray(data.links))candidates.push(...data.links);
    if(!data.has_more||!data.cursor)break;
    data=await call("sharing/list_shared_links",{cursor:data.cursor});
   }
  }
  const matches=x=>x&&x[".tag"]!=="folder"&&(x.id?x.id===file.id:((file.path_lower&&x.path_lower===file.path_lower)||(typeof file.path_display==="string"&&x.path_lower===file.path_display.toLowerCase())));
  // A successful create is scoped to the requested file; list/409 candidates must identify it.
  const eligible=candidates.filter(x=>x===link||matches(x));
  const url=eligible.map(x=>safeLink(x)).find(Boolean)||eligible.filter(x=>x!==link&&reason==="shared_link_already_exists"&&matches(x)).map(x=>safeLink(x,true)).find(Boolean);
  if(!url){
   const details=candidates.slice(0,8).map(x=>{const p=(x&&x.link_permissions)||{};return "visibility="+tag(p.resolved_visibility)+", audience="+tag(p.effective_audience)+", access="+tag(p.link_access_level)+", fileMatch="+(x===link||matches(x)?"yes":"no");});
   throw Error("未取得符合限制的分享連結（reason="+reason+", candidates="+candidates.length+(settingsReason?", settings="+settingsReason:"")+(details.length?"; "+details.join(" | "):"")+"）。未放寬權限。");
  }
  return url;
 }
 return Object.freeze({folders,upload,existingFile,share,valid(){return !!credential&&Date.now()+30000<expiresAt&&check();},dispose(){credential="";}});
}
const B2_ORIGIN="https://fix-material-dropbox-pkce-20.tasun-g3-pr104-preview.pages.dev";
const B2_ENDPOINT="https://tasun-attachment-auth-staging.wutasun.workers.dev";
function backendClient(result,check,backend){
 if(!result||result.ok!==true||result.authorized!==true||result.protocol!=="b3"||!Number.isFinite(result.expiresAt)||result.expiresAt<=Date.now()+30000)throw Error("B3 後端尚未就緒，禁止回退為瀏覽器直連。");
 let valid=true;
 async function run(op,b,bytes){active(check);if(!valid)throw Error("附件授權已結束。");const r=await backend(op,b,bytes);active(check);return r.result;}
 return Object.freeze({
  folders:path=>run("folders",{path}),
  createFolder:(path,name)=>run("create-folder",{path,name}),
  existingFile:path=>run("existing-file",{path}),
  share:file=>run("share",{path:file.path_display,id:file.id}),
  async upload(path,file){
   if(!file||!Number.isSafeInteger(file.size)||file.size>MAX_BYTES)throw Error("單檔上限 150 MB。");
   const chunk=8*1024*1024;
   if(file.size<=chunk)return run("upload",{path,name:file.name},file);
   let part=await run("upload-start",{path,name:file.name,size:file.size},file.slice(0,chunk));
   for(let offset=chunk;offset<file.size;offset+=chunk){const end=Math.min(offset+chunk,file.size);part=await run(end===file.size?"upload-finish":"upload-append",{ticket:part.ticket},file.slice(offset,end));}return part;
  },valid:()=>valid&&check(),dispose(){valid=false;}
 });
}
function stagingBackend(getBearer){
 if(location.origin!==B2_ORIGIN)return null;
 return async function(endpoint,body,bytes){
  if(!["grant-version","exchange","refresh","revoke","folders","create-folder","existing-file","share","upload","upload-start","upload-append","upload-finish"].includes(endpoint))throw Error("無效授權操作。");
  const bearer=getBearer();
  if(typeof bearer!=="string"||!/^Bearer [^\s]+$/.test(bearer))throw Error("請重新登入 Tasun 後再操作附件。");
  const binary=bytes!==undefined,headers={Authorization:bearer,"Content-Type":binary?"application/octet-stream":"application/json"};
  if(binary)headers["X-Attachment-Args"]=asciiJson(body);
  const response=await fetch(B2_ENDPOINT+"/b3/"+endpoint,{method:"POST",headers,body:binary?bytes:JSON.stringify(body),credentials:"omit",cache:"no-store",redirect:"error",referrerPolicy:"no-referrer"});
  const result=await response.json();
  if(!response.ok||result.ok!==true){const e=Error(result.error==="DROPBOX_REAUTHORIZE"?"請再次按附件操作完成 Dropbox 授權。":"Dropbox 後端授權服務未完成（"+response.status+" / "+(["DISABLED","AUTH_UNAVAILABLE","PERMISSION_UNAVAILABLE","SERVICE_UNAVAILABLE","VAULT_KEY_INVALID","VAULT_UNAVAILABLE","GRANT_READ_FAILED","AUTH_REQUEST_FAILED","UNAUTH","FORBIDDEN","PAGE_FORBIDDEN","ORIGIN","METHOD","GRANT_CHANGED","DROPBOX_SCOPE","DROPBOX_RESPONSE","OFFLINE_CONSENT_REQUIRED","B3_REQUIRED","PATH_FORBIDDEN","ADMIN_REQUIRED","BAD_INPUT","FOLDER_REQUIRED","FILE_REQUIRED","FILE_CHANGED","DROPBOX_CONFLICT","SHARE_POLICY","SIZE_LIMIT","UPLOAD_TICKET","FOLDER_LIMIT"].includes(result.error)?result.error:"UNCLASSIFIED")+"）。");e.status=response.status;e.code=result.error==="DROPBOX_CONFLICT"?"DROPBOX_CONFLICT":"";e.reauthorize=response.status===409&&result.error==="DROPBOX_REAUTHORIZE";throw e;}
  return result;
 };
}
function stagingSessionManager(getBearer){
 const backend=stagingBackend(getBearer);
 if(!backend)return sessionManager();
 let consentOwner="",reconnectOwner="",attemptedOwner="";
 const manager=sessionManager(async(check,owner)=>{
  active(check);
  // A root lookup conflict may be a stale grant for another Dropbox account.
  // Only the next explicit user action opens a fresh login; never revoke the old grant.
  const guardedBackend=async(op,b,bytes)=>{
   try{return await backend(op,b,bytes);}
   catch(e){
    if(op==="folders"&&b?.path===DEFAULT_FOLDER&&e.status===409&&e.code==="DROPBOX_CONFLICT"&&check()){
     if(attemptedOwner!==owner){
      reconnectOwner=owner;manager.clear();
      throw Error("目前 Dropbox 授權找不到指定材料目錄。請再次按「選擇資料夾2」，重新登入您可存取材料目錄的本人 Dropbox 帳號。");
     }
     throw Error("重新連結後仍無法讀取指定材料目錄（409 / DROPBOX_CONFLICT）。請停止重試並確認授權帳號及 API 目錄範圍。");
    }
    throw e;
   }
  };
  if(reconnectOwner===owner){reconnectOwner="";consentOwner="";attemptedOwner=owner;return authorize(check,guardedBackend,true);}
  if(consentOwner===owner){consentOwner="";return authorize(check,guardedBackend);}
  try{return backendClient(await backend("refresh",{}),check,guardedBackend);}
  catch(e){if(e.reauthorize&&check())consentOwner=owner;throw e;}
 });
 return manager;
}
function sessionManager(authorizeClient=check=>authorize(check)){
 let cached=null,identity="",pending=false,generation=0;
 function clear(){generation++;if(cached)cached.dispose();cached=null;identity="";}
 async function get(owner,check){
  if(!owner||!check())throw Error("目前權限不可上傳附件。");
  if(identity&&identity!==owner)clear();
  if(cached&&cached.valid())return cached;
  if(pending)throw Error("Dropbox 授權進行中，請完成後再試。");
  clear();identity=owner;const epoch=generation;pending=true;
  try{
   const candidate=await authorizeClient(()=>generation===epoch&&identity===owner&&check(),owner);
   if(generation!==epoch||!check()){candidate.dispose();throw Error("登入狀態已變更。");}
   cached=candidate;return cached;
  }finally{pending=false;}
 }
 return Object.freeze({get,clear});
}
const api=Object.freeze({authorize,sessionManager,stagingSessionManager,DEFAULT_FOLDER,MAX_BYTES});
if(typeof module==="object"&&module.exports)module.exports={client,asciiJson,safeLink,sessionManager};
else root.TasunMaterialDropbox=api;
})(typeof window!=="undefined"?window:globalThis);

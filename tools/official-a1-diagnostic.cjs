'use strict';
// A-1 diagnostic-only generator. Never publish with the normal release flow.
// The original page, comparison, identity and auth rules stay intact.
const fs=require('node:fs');
const path=require('node:path');
const ORIGIN='https://fix-xidong-a1-readonly-diagnostic.tasun-g3-pr104-preview.pages.dev';
const API='https://tasun-worker-staging.wutasun.workers.dev';
const FILE='汐東收發文明細表.html';
const READ_KEYS=['official-documents','official-documents-dropdown-options'];
function isAllowedRequest(expected,api,url,method,resourceKey){
 if(url.username||url.password||url.hash)return false;
 if(url.origin===api){
  if(url.search)return false;
  if(url.pathname==='/api/tasun/read')return method==='POST'&&['official-documents','official-documents-dropdown-options'].includes(resourceKey);
  if(url.pathname==='/api/tasun/auth/read')return method==='POST';
  if(['/api/tasun/me','/api/tasun/health','/api/auth/public'].includes(url.pathname))return method==='GET'||method==='HEAD';
  return false;
 }
 if(url.origin!==expected||!['GET','HEAD'].includes(method))return false;
 // Static resources only, never same-origin API routes or arbitrary redirects.
 const p=decodeURIComponent(url.pathname);
 return !p.includes('..')&&!p.includes('\\')&&!p.startsWith('/api/')&&
  (['/汐東收發文明細表','/汐東收發文明細表.html','/tasun-version.json'].includes(p)||/^\/[a-z0-9_-]+\.(?:js|css|json)$/i.test(p));
}
// Scalar result only. Unknown keys/values/identifiers never escape this function.
function fieldProfile(candidate,baseline,compare){
 const known=new Set(['備註','rev','updatedAt','deleted','uid','pk','resourceKey','dbName','tableId','項次','專案','收/發文','文號','主旨','版本','文件階段','文件期別','文件類別','文件處理歷程','展延歷程','監造回覆明細清單','階段UID','階段類型','階段序號','回覆明細UID','展延紀錄UID','距今日天數 (監造)','距今日天數\n(監造)','距今日天數(監造)','展延距今日天數','展延距今天數','距今日數(展延)','統包需回覆距今天數','處理期限距今天數(監造)','是否逾期','監造審查天數','現行處理文號','現行處理文號__url','現行處理文號_url','現行處理文號URL','現行處理文號__manual','現行處理文號__manual_url','附件','附件連結','文號URL','文號__url','文號_url','來/發文\n日期','到期日期 (監造)','處理期限(日)\n(監造)']);
 const fields=new Map();let unknown=0,missingRows=0,mismatchRows=0,visits=0,truncated=false;
 const cap=200000;
 const add=(p,kind)=>{if(!p.length||fields.size>=128&&!fields.has(p.join('/'))){unknown++;return;}const k=p.join('/'),v=fields.get(k)||{field:k,missingCandidate:0,missingBaseline:0,different:0};v[kind]++;fields.set(k,v);};
 const diff=(a,b,p=[],depth=0)=>{
  if(++visits>cap||depth>16){truncated=true;return;}
  if(a===b)return;
  if(a&&b&&typeof a==='object'&&typeof b==='object'&&Array.isArray(a)===Array.isArray(b)){
   if(Array.isArray(a)){if(a.length!==b.length)add(p,'different');for(let i=0;i<Math.min(a.length,b.length)&&!truncated;i++)diff(a[i],b[i],p.concat('*'),depth+1);return;}
   for(const k of new Set([...Object.keys(a),...Object.keys(b)])){
    if(truncated)break;
    if(!known.has(k)){if(Object.hasOwn(a,k)!==Object.hasOwn(b,k)||JSON.stringify(a[k])!==JSON.stringify(b[k]))unknown++;continue;}
    const q=p.concat(k);
    if(!Object.hasOwn(a,k))add(q,'missingCandidate');else if(!Object.hasOwn(b,k))add(q,'missingBaseline');else diff(a[k],b[k],q,depth+1);
   }
  }else add(p,'different');
 };
 if(!Array.isArray(candidate)||!Array.isArray(baseline)||candidate.length>5000||baseline.length>5000)return {invalid:true};
 const map=new Map(baseline.map(r=>[r.uid,r]));
 if(map.size!==baseline.length||new Set(candidate.map(r=>r.uid)).size!==candidate.length)return {invalid:true};
 for(const row of candidate){
  if(truncated)break;
  const raw=map.get(row.uid);if(!raw){missingRows++;continue;}
  if(!compare([row],[raw],false)){mismatchRows++;diff(row,raw);}
 }
 return {candidateRows:candidate.length,baselineRows:baseline.length,mismatchRows,missingRows,unknownChangedFields:unknown,truncated,fields:[...fields.values()].sort((a,b)=>a.field.localeCompare(b.field))};
}
function installGuard(expected,api,allow,profile){
 'use strict';
 const state={active:location.origin===expected,blocked:0,readRequests:0,gateTimeouts:0,inputs:[],profiles:[]};
 let checkpoint=false;
 const snapshot=()=>JSON.parse(JSON.stringify(state));
 const increment=k=>{state[k]=Math.min(Number.MAX_SAFE_INTEGER,state[k]+1);};
 const deny=()=>{increment('blocked');throw new Error('A1_DIAGNOSTIC_READ_ONLY');};
 const nativeFetch=window.fetch.bind(window);
 const guardedFetch=async function(input,init){
  let req,u,key;
  try{
   req=new Request(typeof input==='string'?new URL(input,location.href):input,init);
   u=new URL(req.url);
   if(u.origin===api&&u.pathname==='/api/tasun/read'&&req.method==='POST')key=JSON.parse(await req.clone().text()).resourceKey;
   if(!state.active||!allow(expected,api,u,req.method,key))return deny();
  }catch(_){return deny();}
  // Do not follow a redirect to a different host or route.
  const res=await nativeFetch(req,{redirect:'error'});
  if(key==='official-documents'&&res.ok){
   increment('readRequests');
   // Bounded delivery gate: a real read response is held only until the
   // controller captures its initial local input. Never change the response.
   const deadline=Date.now()+1600;
   while(!checkpoint&&Date.now()<deadline&&!req.signal.aborted)await new Promise(r=>setTimeout(r,20));
   if(!checkpoint||req.signal.aborted){increment('gateTimeouts');throw new Error('A1_DIAGNOSTIC_GATE_TIMEOUT');}
  }
  return res;
 };
 const fixed=(o,k,v)=>Object.defineProperty(o,k,{value:v,writable:false,configurable:false});
 // No alternate API transport in this disposable page. Native authorization
 // continues at the unchanged Worker; this is not server authorization.
 fixed(window,'fetch',guardedFetch);
 for(const k of ['XMLHttpRequest','WebSocket','EventSource','Worker','SharedWorker'])if(k in window)fixed(window,k,function(){return deny();});
 if(typeof navigator.sendBeacon==='function')fixed(navigator,'sendBeacon',()=>{increment('blocked');return false;});
 if(navigator.serviceWorker&&typeof navigator.serviceWorker.register==='function')fixed(navigator.serviceWorker,'register',()=>Promise.reject(new Error('A1_DIAGNOSTIC_READ_ONLY')));
 // Protect against user edit/navigation controls inside the diagnostic copy.
 // Page has no reason to submit forms or open other windows.
 window.addEventListener('submit',e=>{e.preventDefault();e.stopImmediatePropagation();increment('blocked');},true);
 fixed(window,'open',()=>{increment('blocked');return null;});
 const apiObject=Object.freeze({
  // Fixed scalar interface; no raw data references are kept.
  captureInput(runId,localRaw,localPreview,mutation,journal,unsaved,testGenerated){
   if(state.inputs.length<8)state.inputs.push({runId:Number(runId)||0,localRaw:Number(localRaw)||0,localPreview:Number(localPreview)||0,mutation:!!mutation,journal:!!journal,unsaved:!!unsaved,testGenerated:!!testGenerated});
   checkpoint=true;
  },
  capture(candidate,baseline,compare,plan,emptyLocalProven){
   if(state.profiles.length>=8)return;
   try{state.profiles.push({emptyLocalProven:!!emptyLocalProven,content:Number(plan?.reasons?.content)||0,projection:Number(plan?.reasons?.projection)||0,merge:Number(plan?.mergeCount)||0,delta:Number(plan?.deltaCount)||0,...profile(candidate,baseline,compare)});}catch(_){state.profiles.push({invalid:true});}
  },
  blockMerge(){return deny();},
  summary:snapshot
 });
 fixed(window,'__TASUN_A1_READONLY_DIAGNOSTIC__',apiObject);
 console.info('A1_GUARD_READY');
}
const CSP="default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' "+API+"/api/tasun/read "+API+"/api/tasun/auth/read "+API+"/api/tasun/me "+API+"/api/tasun/health "+API+"/api/auth/public; form-action 'none'; frame-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none';";
function buildDiagnosticPage(source){
 const once=(s,a,b)=>{if(s.split(a).length!==2)throw Error('A1 source anchor changed');return s.replace(a,b);};
 const head='<head>\n<meta charset="UTF-8" />';
 const cmp='if(!rOfficialSyncComputedProjectionEqual(rOfficialExactDeltaRows(candidate),baseline,false))return reject("candidate-mismatch");';
 const read=',first=await r1078InitialCloudRead(runId,deadlineAt);guard();';
 const merge='async function r774MergeResource(resourceKey,payloadRows,extra={},exactDetailDelta=false){';
 const option='async function r880OptionPlainPost(endpoint,payload){';
 const js='('+installGuard.toString()+')('+JSON.stringify(ORIGIN)+','+JSON.stringify(API)+','+isAllowedRequest.toString()+','+fieldProfile.toString()+');';
 const early='<meta http-equiv="Content-Security-Policy" content="'+CSP+'"><script id="tasun-a1-readonly-guard">'+js+'</script>';
 let inner=once(source,head,head+'\n'+early);
 inner=once(inner,cmp,'window.__TASUN_A1_READONLY_DIAGNOSTIC__.capture(candidate,baseline,rOfficialSyncComputedProjectionEqual,plan,emptyLocalProven);\n  '+cmp);
 inner=once(inner,read,';window.__TASUN_A1_READONLY_DIAGNOSTIC__.captureInput(runId,localRaw.length,localPreview.length,!!marker||!!r1092ReadLocalMutation(),rOfficialSyncSubsetJournalHold(),unsaved,testGenerated);const first=await r1078InitialCloudRead(runId,deadlineAt);guard();');
 inner=once(inner,merge,merge+'\n  return window.__TASUN_A1_READONLY_DIAGNOSTIC__.blockMerge();\n');
 inner=once(inner,option,option+'\n  if(endpoint!=="/api/tasun/read")return window.__TASUN_A1_READONLY_DIAGNOSTIC__.blockMerge();\n');
 // No original scripts run on any other origin. The same-origin, fresh,
 // Access-protected preview and the existing login must be separately verified.
 const encoded=JSON.stringify(inner).replace(/</g,'\\u003c');
 // Keep the full HTML inert until the wrapper parser is finished. Never
 // execute the source on a wrong origin, or if the preflight guard fails.
 const bootstrap='(function(){const expected='+JSON.stringify(ORIGIN)+';const allowed=location.origin===expected&&["/汐東收發文明細表","/汐東收發文明細表.html"].includes(decodeURIComponent(location.pathname));if(!allowed){console.info("A1_WRONG_ORIGIN");return;}console.info("A1_WRAPPER_ALLOWED");document.addEventListener("DOMContentLoaded",function(){try{const payload=JSON.parse(document.getElementById("tasun-a1-inert-page").textContent);if(typeof payload!=="string"||!payload.includes("tasun-a1-readonly-guard"))throw Error("payload");console.info("A1_WRAPPER_PAYLOAD_READY");document.open();document.write(payload);document.close();}catch(_){console.info("A1_WRAPPER_LOAD_FAILED");}}, {once:true});})();';
 return '<!doctype html><html lang="zh-Hant"><head><meta charset="UTF-8"><meta http-equiv="Content-Security-Policy" content="'+CSP+'"><title>A-1 diagnostic only</title></head><body><p>Staging A-1 diagnostic: wrong origin or not started.</p><script type="application/json" id="tasun-a1-inert-page">'+encoded+'</script><script id="tasun-a1-wrapper">'+bootstrap+'</script></body></html>';
}
module.exports={ORIGIN,API,FILE,READ_KEYS,isAllowedRequest,fieldProfile,installGuard,buildDiagnosticPage};
if(require.main===module){
 // Build to stdout only, not to any site/release directory.
 process.stdout.write(buildDiagnosticPage(fs.readFileSync(path.resolve(__dirname,'..',FILE),'utf8')));
}

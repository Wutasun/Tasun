'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),origin='https://tasun-a15-fixture.invalid';
const files=['汐東收發文明細表.html','汐東收發文登錄表.html'];
const primary='tasun_official_documents_rows_v1',marker='tasun_official_documents_local_mutation_r1089_v1';
const make=(i,deleted=false)=>({uid:'a15-'+i,pk:'a15-'+i,resourceKey:'official-documents',項次:String(i+1),文號:'A15-QA-'+i,主旨:'synthetic document',專案:'汐東','收/發文':'收文',rev:1000,updatedAt:1000,deleted,備註:'',文件處理歷程:[{階段UID:'a15-stage-'+i,階段類型:'起始文件',階段序號:1,文號:'A15-QA-'+i,主旨:'synthetic document',rev:1000,updatedAt:1000,deleted:false}],展延歷程:[]});
async function run(browser,file,total,hold,conflict='',role='write'){
 const original=fs.readFileSync(path.join(root,file),'utf8'),build=original.match(/"BUILD":"([^"]+)"/)?.[1];assert.ok(build);
 // Inject a read-only observation hook into the actual private page closure,
 // only in intercepted synthetic HTML. No deployed source or role is changed.
 const hookAnchor='function canWrite(){';
 assert.equal(original.split(hookAnchor).length,2,'unique private capability function');
 const src=original.replace(hookAnchor,'window.__A15_FIXTURE_ACCESS__=()=>({role:readSession()?.role,write:canWrite(),admin:typeof canAdmin==="function"?canAdmin():null});'+hookAnchor);
 const detail=file===files[0],remote=Array.from({length:total},(_,i)=>make(i,i>=32)),local=structuredClone(remote.slice(0,32));
 local[0].主旨='stale local content';local[0].rev=900;local[0].updatedAt=900;
 if(conflict==='newer'){local[0].主旨='unconfirmed newer local content';local[0].rev=1100;local[0].updatedAt=1100;}
 if(conflict==='attachment')local[0].文號__url='https://fixture.invalid/local-only.pdf';
 if(conflict==='history')local[0].文件處理歷程.push({階段UID:'local-only-stage',階段類型:'監造回覆',階段序號:2,文號:'LOCAL-QA',主旨:'local-only history',rev:900,updatedAt:900,deleted:false});

 const context=await browser.newContext({serviceWorkers:'block',viewport:{width:1280,height:800}});
 let reads=0,merges=0,errors=0;
 try{
 await context.addInitScript(({file,local,hold,primary,marker,role})=>{
  if(location.origin!=='https://tasun-a15-fixture.invalid')return;
  const user='a15-fixture-user',at=Date.now(),session=JSON.stringify({user,username:user,role,at,token:'fictional-a15-fixture-token'});
  sessionStorage.setItem('tasunCurrentUser_v1',session);
  sessionStorage.setItem('tasunIndexLoginVerifiedAt_v1',String(at));
  sessionStorage.setItem('tasunIndexLoginVerifiedUser_v1',user);
  sessionStorage.setItem('tasunIndexSessionAuthed_v2','1');
  sessionStorage.setItem('tasun_direct_open_verified_r710::'+file,JSON.stringify({ok:true,user,at}));
  sessionStorage.setItem('tasun_child_jump_lock_v1',JSON.stringify({ok:true,user,role,at,expiresAt:at+120000,target:file,fromPage:'汐東文件管理表.html'}));
  sessionStorage.setItem(primary,JSON.stringify(local));
  if(hold){const value=JSON.stringify({at,resourceKey:'official-documents',pageKey:file.includes('明細')?'xidong-official-doc-detail':'xidong-official-doc-register',uid:local[0].uid,docNo:local[0].文號,scope:'row',reason:'fixture-unknown',mutationRevision:900,rows:32});sessionStorage.setItem(marker,value);localStorage.setItem(marker,value);window.__A15_MARKER_BEFORE__=value;}
 },{file,local,hold,primary,marker,role});
 await context.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url()),method=req.method();
  const cors={'access-control-allow-origin':origin,'access-control-allow-credentials':'true','access-control-allow-methods':'POST, GET, OPTIONS','access-control-allow-headers':req.headers()['access-control-request-headers']||'content-type, authorization'};
  if(u.origin===origin&&method==='GET'){
   const name=decodeURIComponent(u.pathname.slice(1));
   if(name===file||name===file.replace(/\.html$/,''))return route.fulfill({contentType:'text/html; charset=utf-8',body:src});
   const full=path.resolve(root,name);
   if(full.startsWith(root+path.sep)&&/\.(js|mjs|json|css)$/i.test(name)&&fs.existsSync(full)&&fs.statSync(full).isFile())return route.fulfill({path:full});
  }
  const api=u.origin===origin||['tasun-worker.wutasun.workers.dev','tasun-worker-staging.wutasun.workers.dev'].includes(u.hostname);
  if(api&&method==='OPTIONS'&&u.pathname.startsWith('/api/'))return route.fulfill({status:204,headers:cors,body:''});
  if(api&&method==='POST'&&u.pathname==='/api/tasun/read'){
   let key;try{key=JSON.parse(req.postData()||'{}').resourceKey;}catch(_){}
   if(key==='official-documents')reads++;
   const responseRows=conflict==='drift'&&reads>=2?remote.map((r,i)=>i===0?{...r,rev:r.rev+1,updatedAt:r.updatedAt+1,主旨:'changed between reads'}:r):remote;
   return route.fulfill({status:200,headers:cors,contentType:'application/json',body:JSON.stringify({ok:true,resourceKey:key,rows:key==='official-documents'?responseRows:[],officialDocumentItemNumbers:true,officialDocumentAttachmentEnabled:true,officialDocumentAttachmentProtected:true})});
  }
  if(api&&u.pathname==='/api/tasun/merge'){let key;try{key=JSON.parse(req.postData()||'{}').resourceKey;}catch(_){}if(key==='official-documents')merges++;}
  return route.abort();
 });
 const page=await context.newPage();page.on('pageerror',()=>errors++);page.on('dialog',d=>d.dismiss());
 await page.goto(origin+'/'+encodeURIComponent(file)+'?v='+encodeURIComponent(build)+'&_from=xidong-doc-manager',{waitUntil:'domcontentloaded'});
 assert.equal(decodeURIComponent(new URL(page.url()).pathname.slice(1)),file,'fixture must remain on requested page');
 try{
 await page.waitForFunction(detail=>{const s=detail?window.__TASUN_R774_DATASET_ROUNDTRIP_STATE__:window.__TASUN_REGISTER_R852_ROUNDTRIP_STATE__;return !!s&&s.pending===false&&(s.verified===true||/同步未完成|待管理者同步/.test(String(s.message||'')));},detail,{timeout:60000});
 }catch(e){
 const diagnostics=await page.evaluate(detail=>{
 const w=window,s=detail?w.__TASUN_R774_DATASET_ROUNDTRIP_STATE__:w.__TASUN_REGISTER_R852_ROUNDTRIP_STATE__,init=w.__TASUN_REGISTER_R781_INIT_STATE__,fatal=w.__TASUN_REGISTER_R785_STARTUP_FATAL__;
 return {authBlocked:!!w.__TASUN_AUTH_BLOCKED__,authPending:document.documentElement.classList.contains('tasun-auth-pending'),initStarted:init?.started===true,initStarting:init?.starting===true,firstPaint:!!w.__TASUN_REGISTER_R781_FORM_FIRST_PAINT__,artifactPending:!!w.__TASUN_REGISTER_R782_ARTIFACT_GATE_PENDING__,fatalType:fatal?.type||null,missingCoreCount:w.__TASUN_REGISTER_R785_MISSING_CORE__?.length||0,missingDomCount:w.__TASUN_REGISTER_R781_MISSING_DOM__?.length||0,cloudTerminal:w.__TASUN_REGISTER_R781_CLOUD_TERMINAL__||null,statePresent:!!s,verified:s?.verified??null,pending:s?.pending??null,errorCode:s?.errorCode||null,status:String(document.getElementById('uiSync')?.textContent||'').slice(0,80),stages:(detail?w.__TASUN_OFFICIAL_DOCS_R792_SYNC_DIAGNOSTICS__:w.__TASUN_REGISTER_R852_SYNC_DIAGNOSTICS__||[])?.map(x=>x.stage).slice(-20)||[]};
 },detail).catch(()=>({evaluationFailed:true}));
 console.log('A15_TIMEOUT_DIAGNOSTIC '+JSON.stringify({page:detail?'detail':'register',total,hold,reads,merges,errors,...diagnostics}));
 throw e;
 }
 const state=await page.evaluate(({detail,marker,primary})=>{const s=detail?window.__TASUN_R774_DATASET_ROUNDTRIP_STATE__:window.__TASUN_REGISTER_R852_ROUNDTRIP_STATE__;return {verified:s.verified===true,pending:s.pending,markerPreserved:!!window.__A15_MARKER_BEFORE__&&sessionStorage.getItem(marker)===window.__A15_MARKER_BEFORE__&&localStorage.getItem(marker)===window.__A15_MARKER_BEFORE__,cacheRows:JSON.parse(sessionStorage.getItem(primary)||'[]').length};},{detail,marker,primary});
 console.log('A15_BROWSER '+JSON.stringify({page:detail?'detail':'register',local:32,total,hold,conflict,role,reads,merges,errors,...state,realNetworkRequests:0}));
 if(detail&&!state.verified&&!hold){
  const proof=await page.evaluate(()=>{const w=window,s=w.__TASUN_R774_DATASET_ROUNDTRIP_STATE__||{},d=w.__TASUN_OFFICIAL_DOCS_R792_SYNC_DIAGNOSTICS__||[];return {terminalReason:String(s.reason||"").slice(0,120),terminalMessage:String(s.message||"").slice(0,120),errorCode:s.error==="OFFICIAL_ATTACHMENT_BASE_REQUIRED"?"attachment-base":s.error==="OFFICIAL_PENDING_UNCONFIRMED"?"pending-unconfirmed":"other-or-none",guard:d.filter(x=>x.stage==="a15-guard-hold").map(x=>x.reason),entry:d.filter(x=>x.stage==="a15-marker-snapshot").map(({markerPresent,actorPresent,fresh})=>({markerPresent,actorPresent,fresh})),prefetchConsumed:!!w.__TASUN_R1078_INITIAL_READ__?.prefetched,stages:d.map(x=>String(x.stage||"")),gate:d.filter(x=>x.stage==="a15-partial-cache-gate").map(({selected,pending,unsaved,testGenerated,journalHold})=>({selected,pending,unsaved,testGenerated,journalHold})),proof:d.filter(x=>x.stage==="a15-partial-cache-proof").map(({proven,rejection,localCopies,cloudRows})=>({proven,rejection,localCopies,cloudRows})),journalKeys:[sessionStorage,localStorage].map(store=>Object.keys(store).filter(k=>k.startsWith("tasun:official-documents:attachment-journal:v1:")).length)};});
  console.log('A15_PROOF_DIAGNOSTIC '+JSON.stringify({total,...proof}));
 }
 const access=await page.evaluate(()=>window.__A15_FIXTURE_ACCESS__());
 assert.equal(access.role,role,'fixture must exercise requested role');
 assert.equal(access.write,role!=='read','role write capability must remain unchanged');
 if(access.admin!==null)assert.equal(access.admin,role==='admin','admin capability must remain unchanged');
 assert.ok(reads>0,'must execute intercepted cloud read');assert.equal(merges,0,'passive page must not attempt business merge');assert.equal(errors,0,'fixture must not hide browser errors');
 if(conflict){
  if(conflict==='drift')assert.ok(reads>=2,'must exercise second-read divergence');
  assert.equal(state.verified,false,'unproven '+conflict+' must remain unverified');
  const saved=await page.evaluate(primary=>JSON.parse(sessionStorage.getItem(primary)||'[]'),primary);
  assert.equal(saved.length,local.length,'must retain original cache on conflict');
  const row=saved.find(r=>r.uid===local[0].uid);assert.ok(row,'local identity retained');
  if(conflict==='drift'){assert.equal(row.rev,900);assert.equal(row.updatedAt,900);assert.equal(String(row.主旨).replace(/\s/g,''),'stalelocalcontent');}
  if(conflict==='newer'){assert.equal(row.rev,1100);assert.equal(row.updatedAt,1100);assert.equal(String(row.主旨).replace(/\s/g,''),'unconfirmednewerlocalcontent');}
  if(conflict==='attachment')assert.equal(row.文號__url,local[0].文號__url);
  if(conflict==='history')assert.ok(row.文件處理歷程.some(r=>r.階段UID==='local-only-stage'),'local history retained');
 }else if(hold){assert.equal(state.markerPreserved,true,'unknown mutation marker must remain');assert.equal(state.verified,false,'unknown result must not become verified');}else{
 assert.equal(state.cacheRows,total,'passive stale cache must adopt complete synthetic cloud generation');
 assert.equal(state.verified,true,'passive cloud generation must be independently verified');
 {
  assert.ok(reads>=2,'both pages must confirm against independent raw read');
  const stored=await page.evaluate(primary=>JSON.parse(sessionStorage.getItem(primary)||'[]'),primary);
  const index=new Map(stored.map(r=>[r.uid,r]));
  assert.equal(index.size,total,'no duplicate identities');
  for(const raw of remote){
   const actual=index.get(raw.uid);assert.ok(actual,'cloud UID retained');
   for(const field of ['pk','項次','rev','updatedAt','deleted'])assert.equal(String(actual[field]),String(raw[field]),'retained '+field);
   assert.equal(String(actual.主旨).replace(/\s/g,''),String(raw.主旨).replace(/\s/g,''),'cloud subject retained');
   const expected=raw.文件處理歷程[0],stage=actual.文件處理歷程.find(r=>r.階段UID===expected.階段UID);
   assert.ok(stage,'original stage UID retained');
   for(const field of ['rev','updatedAt','deleted','文號'])assert.equal(String(stage[field]),String(expected[field]),'retained stage '+field);
  }
 }
 }
 }finally{await context.close();}
}
(async()=>{const browser=await chromium.launch({headless:true});try{const failures=[];for(const file of files){for(const [total,hold,conflict='',role='write'] of [[179,false],[183,false],[183,true],[183,false,'newer'],[183,false,'attachment'],[183,false,'history'],[183,false,'drift'],[183,false,'','admin'],[183,false,'','read'],[183,true,'','admin'],[183,true,'','read']]){try{await run(browser,file,total,hold,conflict,role);}catch(e){failures.push({file,total,hold,conflict,role,message:e.message});console.error('A15_CASE_FAILED',JSON.stringify(failures.at(-1)));}}}assert.equal(failures.length,0,'all twenty-two scenarios must pass');}finally{await browser.close();}})().catch(e=>{console.error('A15 browser fixture failed:',e.message);process.exitCode=1;});

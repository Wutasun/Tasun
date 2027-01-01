'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),origin='https://tasun-a15-fixture.invalid';
const files=['汐東收發文明細表.html','汐東收發文登錄表.html'];
const primary='tasun_official_documents_rows_v1',marker='tasun_official_documents_local_mutation_r1089_v1';
const make=(i,deleted=false)=>({uid:'a15-'+i,pk:'a15-'+i,resourceKey:'official-documents',項次:String(i+1),文號:'A15-QA-'+i,主旨:'synthetic document',專案:'汐東','收/發文':'收文',rev:1000,updatedAt:1000,deleted,備註:'',文件處理歷程:[{階段UID:'a15-stage-'+i,階段類型:'起始文件',階段序號:1,文號:'A15-QA-'+i,主旨:'synthetic document',rev:1000,updatedAt:1000,deleted:false}],展延歷程:[]});
async function run(browser,file,total,hold,conflict='',role='write',operation='',baseDrift=false,lifecycle=''){
 const original=fs.readFileSync(path.join(root,file),'utf8'),build=original.match(/"BUILD":"([^"]+)"/)?.[1];assert.ok(build);
 // Inject a read-only observation hook into the actual private page closure,
 // only in intercepted synthetic HTML. No deployed source or role is changed.
 const hookAnchor='function canWrite(){';
 assert.equal(original.split(hookAnchor).length,2,'unique private capability function');
 const inject=html=>html.replace(hookAnchor,'window.__A15_FIXTURE_ACCESS__=()=>({role:readSession()?.role,write:canWrite(),admin:typeof canAdmin==="function"?canAdmin():null});window.__A17_FIXTURE_LIFECYCLE__={sync:reason=>authoritySync(reason),warm:target=>(typeof r1139PrepareWarmHandoff==="function"?r1139PrepareWarmHandoff(target,"a17-fixture"):r1139PrepareRegisterWarmHandoff(target,"a17-fixture")),adopt:()=>(typeof r1139AdoptWarmHandoff==="function"?r1139AdoptWarmHandoff("a17-fixture"):r1139AdoptRegisterWarmHandoff("a17-fixture"))};window.__A15_FIXTURE_MUTATION__={openEdit:uid=>openEdit(uid),saveEdit:()=>saveEdit(),deleteRow:uid=>deleteRow(uid),saveRegister:()=>saveRegister()};'+hookAnchor);
 const src=inject(original),other=files.find(f=>f!==file),otherOriginal=fs.readFileSync(path.join(root,other),'utf8'),otherBuild=otherOriginal.match(/"BUILD":"([^"]+)"/)?.[1];
 const detail=file===files[0];let remote=Array.from({length:total},(_,i)=>make(i,i>=32));
 if(operation)remote.forEach(row=>{row['是否需回覆']='否';row.文件處理歷程[0]['收/發文']='收文';row.文件處理歷程[0]['是否需回覆']='否';});
 const local=structuredClone(remote.slice(0,32));
 local[0].主旨='stale local content';local[0].rev=900;local[0].updatedAt=900;
 if(conflict==='newer'){local[0].主旨='unconfirmed newer local content';local[0].rev=1100;local[0].updatedAt=1100;}
 if(conflict==='attachment')local[0].文號__url='https://fixture.invalid/local-only.pdf';
 if(conflict==='history')local[0].文件處理歷程.push({階段UID:'local-only-stage',階段類型:'監造回覆',階段序號:2,文號:'LOCAL-QA',主旨:'local-only history',rev:900,updatedAt:900,deleted:false});

 const context=await browser.newContext({serviceWorkers:'block',viewport:{width:1280,height:800}});
 let reads=0,merges=0,errors=0,mutationArmed=false,driftInjected=false;const sent=[];
 try{
 await context.addInitScript(({file,local,hold,primary,marker,role,lifecycle})=>{
  if(location.origin!=='https://tasun-a15-fixture.invalid')return;
  if(lifecycle==='cross-page'&&sessionStorage.getItem('a17-fixture-seeded')==='1')return;
  if(lifecycle==='cross-page')sessionStorage.setItem('a17-fixture-seeded','1');
  const user='a15-fixture-user',at=Date.now(),session=JSON.stringify({user,username:user,role,at,token:'fictional-a15-fixture-token'});
  sessionStorage.setItem('tasunCurrentUser_v1',session);
  sessionStorage.setItem('tasunIndexLoginVerifiedAt_v1',String(at));
  sessionStorage.setItem('tasunIndexLoginVerifiedUser_v1',user);
  sessionStorage.setItem('tasunIndexSessionAuthed_v2','1');
  sessionStorage.setItem('tasun_direct_open_verified_r710::'+file,JSON.stringify({ok:true,user,at}));
  sessionStorage.setItem('tasun_child_jump_lock_v1',JSON.stringify({ok:true,user,role,at,expiresAt:at+120000,target:file,fromPage:'汐東文件管理表.html'}));
  sessionStorage.setItem(primary,JSON.stringify(local));
  if(hold){const value=JSON.stringify({at,resourceKey:'official-documents',pageKey:file.includes('明細')?'xidong-official-doc-detail':'xidong-official-doc-register',uid:local[0].uid,docNo:local[0].文號,scope:'row',reason:'fixture-unknown',mutationRevision:900,rows:32});sessionStorage.setItem(marker,value);localStorage.setItem(marker,value);window.__A15_MARKER_BEFORE__=value;}
 },{file,local,hold,primary,marker,role,lifecycle});
 await context.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url()),method=req.method();
  const cors={'access-control-allow-origin':origin,'access-control-allow-credentials':'true','access-control-allow-methods':'POST, GET, OPTIONS','access-control-allow-headers':req.headers()['access-control-request-headers']||'content-type, authorization'};
  if(u.origin===origin&&method==='GET'){
   const name=decodeURIComponent(u.pathname.slice(1));
   if(name===file||name===file.replace(/\.html$/,''))return route.fulfill({contentType:'text/html; charset=utf-8',body:src});
   if(lifecycle==='cross-page'&&(name===other||name===other.replace(/\.html$/,'')))return route.fulfill({contentType:'text/html; charset=utf-8',body:inject(otherOriginal)});
   const full=path.resolve(root,name);
   if(full.startsWith(root+path.sep)&&/\.(js|mjs|json|css)$/i.test(name)&&fs.existsSync(full)&&fs.statSync(full).isFile())return route.fulfill({path:full});
  }
  const api=u.origin===origin||['tasun-worker.wutasun.workers.dev','tasun-worker-staging.wutasun.workers.dev'].includes(u.hostname);
  if(api&&method==='OPTIONS'&&u.pathname.startsWith('/api/'))return route.fulfill({status:204,headers:cors,body:''});
  if(api&&method==='POST'&&u.pathname==='/api/tasun/read'){
   let key;try{key=JSON.parse(req.postData()||'{}').resourceKey;}catch(_){}
   if(key==='official-documents'){
    reads++;
    if(baseDrift&&mutationArmed&&!driftInjected){const row=remote.find(r=>r.uid==='a15-0');row.rev=Date.now()+1000;row.updatedAt=row.rev;row.主旨='A16CONCURRENTCHANGE';driftInjected=true;}
   }
   const responseRows=conflict==='drift'&&reads>=2?remote.map((r,i)=>i===0?{...r,rev:r.rev+1,updatedAt:r.updatedAt+1,主旨:'changed between reads'}:r):remote;
   return route.fulfill({status:200,headers:cors,contentType:'application/json',body:JSON.stringify({ok:true,resourceKey:key,rows:key==='official-documents'?responseRows:[],officialDocumentItemNumbers:true,officialDocumentAttachmentEnabled:true,officialDocumentAttachmentProtected:true})});
  }
  if(api&&u.pathname==='/api/tasun/merge'){
   let body;try{body=JSON.parse(req.postData()||'{}');}catch(_){}
   if(body?.resourceKey==='official-documents'){
    merges++;
    if(operation&&mutationArmed){
     const list=body.payload?.db;
     if(!Array.isArray(list)||!list.length)return route.fulfill({status:400,headers:cors,contentType:'application/json',body:JSON.stringify({ok:false,code:'BAD_INPUT'})});
     for(const submitted of list){
      sent.push(structuredClone(submitted));const idx=remote.findIndex(r=>r.uid===submitted.uid);
      const row=structuredClone(submitted);if(idx<0){row.項次=String(Math.max(...remote.map(r=>Number(r.項次)||0))+1);remote.push(row);}else{row.項次=remote[idx].項次;remote[idx]=row;}
     }
     return route.fulfill({status:200,headers:cors,contentType:'application/json',body:JSON.stringify({ok:true,resourceKey:'official-documents',rows:remote,officialDocumentItemNumbers:true,officialDocumentAttachmentEnabled:true,officialDocumentAttachmentProtected:true})});
    }
   }
  }
  return route.abort();
 });
 const page=await context.newPage();page.on('pageerror',()=>errors++);page.on('dialog',d=>operation&&mutationArmed?d.accept():d.dismiss());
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
 if(lifecycle){
  const beforeReads=reads,beforeMerges=merges;
  if(lifecycle==='cross-page'){
   const target=origin+'/'+encodeURIComponent(other)+'?v='+encodeURIComponent(otherBuild)+'&_from=xidong-doc-manager';
   const prepared=await page.evaluate(({target,other,file})=>{
    const ok=window.__A17_FIXTURE_LIFECYCLE__.warm(target);
    // Fixture-only child ticket; preserve existing session, cache and receipt.
    const user='a15-fixture-user',at=Date.now();
    sessionStorage.setItem('tasun_direct_open_verified_r710::'+other,JSON.stringify({ok:true,user,at}));
    sessionStorage.setItem('tasun_child_jump_lock_v1',JSON.stringify({ok:true,user,role:'write',at,expiresAt:at+120000,target:other,fromPage:file}));
    return ok;
   },{target,other,file});
   assert.equal(prepared,true,'source verified handoff prepared');
   await page.goto(target,{waitUntil:'domcontentloaded'});
   assert.equal(decodeURIComponent(new URL(page.url()).pathname.slice(1)),other,'destination reached without login redirect');
   const destinationDetail=!detail;
   await page.waitForFunction(detail=>{const s=detail?window.__TASUN_R774_DATASET_ROUNDTRIP_STATE__:window.__TASUN_REGISTER_R852_ROUNDTRIP_STATE__;return s?.pending===false&&(s.verified===true||/同步未完成|待管理者同步/.test(String(s.message||'')));},destinationDetail,{timeout:60000});
   const dest=await page.evaluate(({detail,primary})=>{const w=window,s=detail?w.__TASUN_R774_DATASET_ROUNDTRIP_STATE__:w.__TASUN_REGISTER_R852_ROUNDTRIP_STATE__;return {verified:s?.verified===true,pending:s?.pending===true,role:w.__A15_FIXTURE_ACCESS__().role,rows:JSON.parse(sessionStorage.getItem(primary)||'[]').length,warm:s?.warmHandoff===true};},{detail:destinationDetail,primary});
   console.log('A17_CROSS_PAGE '+JSON.stringify({from:file,to:other,reads:reads-beforeReads,merges:merges-beforeMerges,...dest}));
   assert.equal(dest.verified,true,'destination has verified cloud scope');assert.equal(dest.rows,total);assert.equal(dest.role,role);assert.equal(merges,beforeMerges,'navigation is read-only');assert.ok(reads-beforeReads<=2,'navigation read budget');
   const before=structuredClone(remote),readAtEdit=reads;mutationArmed=true;
   const saved=await page.evaluate(async()=>{const api=window.__A15_FIXTURE_MUTATION__;api.openEdit('a15-0');const subject=document.querySelector('#editForm [name="主旨"]');if(!subject)throw Error('destination subject control missing');subject.value='A17CROSSPAGE';subject.dispatchEvent(new Event('input',{bubbles:true}));return await api.saveEdit();});
   console.log('A17_CROSS_PAGE_EDIT_START '+JSON.stringify({from:file,to:other,saved:saved??null}));
   assert.equal(saved,true,'destination ordinary edit must be available without manual refresh');
   if(destinationDetail)await page.waitForFunction(()=>window.__TASUN_R1111_EDIT_DURABLE_COMMIT__?.cloudVerified===true,{},{timeout:60000});
   const final=await page.evaluate(detail=>{const s=detail?window.__TASUN_R774_DATASET_ROUNDTRIP_STATE__:window.__TASUN_REGISTER_R852_ROUNDTRIP_STATE__;return {verified:s?.verified===true,pending:s?.pending===true};},destinationDetail);
   console.log('A17_CROSS_PAGE_EDIT '+JSON.stringify({from:file,to:other,reads:reads-readAtEdit,merges:merges-beforeMerges,sent:sent.length,errors,...final}));
   assert.equal(final.verified,true);assert.equal(final.pending,false);assert.equal(merges-beforeMerges,1);assert.equal(sent.length,1);assert.equal(sent[0].uid,'a15-0');assert.ok(reads-readAtEdit>=2);assert.equal(remote[0].主旨,'A17CROSSPAGE');assert.deepEqual(remote.slice(1),before.slice(1));assert.equal(errors,0);return;
  }else if(lifecycle==='passive-events'){
   await page.evaluate(()=>{for(let i=0;i<6;i++){window.dispatchEvent(new Event('focus'));window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));document.dispatchEvent(new Event('visibilitychange'));}});
   await page.waitForTimeout(700);
   assert.equal(reads,beforeReads,'focus/pageshow/visible events must not start business reads');
  }else if(lifecycle==='single-flight'){
   await page.evaluate(async()=>{const api=window.__A17_FIXTURE_LIFECYCLE__;await Promise.all(Array.from({length:8},()=>api.sync('a17-isolated-read')));});
   assert.ok(reads-beforeReads>=1&&reads-beforeReads<=2,'concurrent read requests must share one bounded flight');
  }else if(lifecycle==='cold-receipt'){
   const result=await page.evaluate(async({detail,primary})=>{const w=window,api=w.__A17_FIXTURE_LIFECYCLE__,key='tasun_official_documents_cloud_confirmed_r519_v1';const receipt=JSON.stringify({resourceKey:'official-documents',at:Date.now(),rows:999,remoteRows:999,cloudConfirmed:true,confirmed:true});sessionStorage.setItem(key,receipt);localStorage.setItem(key,receipt);const start=api.sync('a17-receipt-mismatch');const s=detail?w.__TASUN_R774_DATASET_ROUNDTRIP_STATE__:w.__TASUN_REGISTER_R852_ROUNDTRIP_STATE__;const immediate={verified:s?.verified===true,pending:s?.pending===true};await start;return immediate;},{detail,primary});
   assert.equal(result.verified,false,'mismatched receipt must not present a verified generation');
  }else if(lifecycle==='hide-during-read'){
   const result=await page.evaluate(async()=>{const api=window.__A17_FIXTURE_LIFECYCLE__,pending=api.sync('a17-hide-during-read');Object.defineProperty(document,'visibilityState',{configurable:true,get:()=> 'hidden'});Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'));const ok=await pending;delete document.visibilityState;delete document.hidden;return ok;});
   assert.equal(result,true,'hidden transition must not destroy active read proof');
  }
  const outcome=await page.evaluate(detail=>{const s=detail?window.__TASUN_R774_DATASET_ROUNDTRIP_STATE__:window.__TASUN_REGISTER_R852_ROUNDTRIP_STATE__;return {verified:s?.verified===true,pending:s?.pending===true,status:document.getElementById('uiSync')?.textContent||''};},detail);
  console.log('A17_LIFECYCLE '+JSON.stringify({page:detail?'detail':'register',lifecycle,reads:reads-beforeReads,merges:merges-beforeMerges,errors,...outcome}));
  assert.equal(merges,beforeMerges,'lifecycle must never write');assert.equal(errors,0);assert.equal(outcome.pending,false);assert.equal(outcome.verified,true);
 }
 if(operation){
  const before=structuredClone(remote),beforeReads=reads,beforeMerges=merges,expectedAllowed=operation==='delete'?role==='admin':role!=='read';
  mutationArmed=true;
  const result=await page.evaluate(async ({operation,expectedAllowed})=>{
   const api=window.__A15_FIXTURE_MUTATION__;
   if(operation==='delete')return await api.deleteRow('a15-0');
   if(operation==='edit'){
    api.openEdit('a15-0');const form=document.querySelector('#editForm'),subject=form.querySelector('[name="主旨"]');
    if(!expectedAllowed)return await api.saveEdit();
    if(!subject)throw Error('edit subject control missing');subject.value='A15EDITED';subject.dispatchEvent(new Event('input',{bubbles:true}));return await api.saveEdit();
   }
   if(operation==='add'){
    if(!expectedAllowed)return await api.saveRegister();
    const form=document.querySelector('#registerForm');
    for(const [key,value] of Object.entries({'收/發文':'收文','文號':'A15-NEW','主旨':'A15CREATED','是否需回覆':'否'})){
     const el=form.querySelector('[name="'+key+'"]');if(!el)throw Error('register required field missing: '+key);el.value=value;el.dispatchEvent(new Event('change',{bubbles:true}));
    }
    return await api.saveRegister();
   }
  },{operation,expectedAllowed});
  if(expectedAllowed){
   await page.waitForFunction(({detail,operation})=>{
    const w=window,s=detail?w.__TASUN_R774_DATASET_ROUNDTRIP_STATE__:w.__TASUN_REGISTER_R852_ROUNDTRIP_STATE__;
    if(operation==='add')return w.__TASUN_R1061_REGISTER_BACKGROUND_SYNC__?.pending===false;
    if(detail&&operation==='edit')return !!(w.__TASUN_R1111_EDIT_DURABLE_COMMIT__||w.__TASUN_R1111_EDIT_BACKGROUND_SYNC_ERROR__)&&s?.pending===false;
    return s?.pending===false;
   },{detail,operation},{timeout:60000});
  }
  const outcome=await page.evaluate(detail=>{const s=detail?window.__TASUN_R774_DATASET_ROUNDTRIP_STATE__:window.__TASUN_REGISTER_R852_ROUNDTRIP_STATE__;return {verified:s?.verified===true,pending:s?.pending===true};},detail);
  console.log('A15_CRUD '+JSON.stringify({page:detail?'detail':'register',role,operation,baseDrift,allowed:expectedAllowed,result:result??null,reads:reads-beforeReads,merges:merges-beforeMerges,sent:sent.length,errors,...outcome}));
  const diagnostics=await page.evaluate(({detail,marker})=>{const w=window,s=detail?w.__TASUN_R774_DATASET_ROUNDTRIP_STATE__:w.__TASUN_REGISTER_R852_ROUNDTRIP_STATE__,d=(detail?w.__TASUN_OFFICIAL_DOCS_R792_SYNC_DIAGNOSTICS__:w.__TASUN_REGISTER_R852_SYNC_DIAGNOSTICS__)||[];return {reason:s?.reason||'',errorCode:s?.errorCode||'',error:String(s?.error||'').slice(0,180),markerCopies:[sessionStorage,localStorage].map(store=>store.getItem(marker)!==null),background:detail?{completed:!!w.__TASUN_R1111_EDIT_DURABLE_COMMIT__,verified:w.__TASUN_R1111_EDIT_DURABLE_COMMIT__?.cloudVerified??null,failed:!!w.__TASUN_R1111_EDIT_BACKGROUND_SYNC_ERROR__}:null,stages:d.map(x=>({stage:x.stage,reason:x.reason,mergeCount:x.mergeCount,deltaCount:x.deltaCount,reasons:x.reasons})).slice(-25)};},{detail,marker});
  console.log('A16_MUTATION_DIAGNOSTIC '+JSON.stringify({page:detail?'detail':'register',role,operation,baseDrift,...diagnostics}));
  if(baseDrift){assert.equal(driftInjected,true,'must exercise changed original cloud version');assert.equal(merges,beforeMerges,'stale original version must not write');assert.equal(outcome.verified,false,'stale mutation must not be confirmed');assert.equal(remote.find(r=>r.uid==='a15-0').主旨,'A16CONCURRENTCHANGE');return;}
  if(!expectedAllowed){assert.equal(merges,beforeMerges,'denied operation must send nothing');assert.deepEqual(remote,before,'denied operation must retain remote');}
  else{
   assert.ok(merges>beforeMerges,'authorized operation must send business mutation');
   assert.ok(reads>beforeReads,'authorized operation must independently read back');
   assert.equal(outcome.verified,true,'authorized operation requires verified readback');
   const target=operation==='add'?remote.find(r=>r.文號==='A15-NEW'):remote.find(r=>r.uid==='a15-0');
   assert.ok(target,'expected target identity');assert.ok(sent.every(r=>r.uid===target.uid),'only intended business row may travel');
   if(operation==='add'){assert.equal(target.主旨,'A15CREATED');assert.equal(remote.length,before.length+1);assert.equal(target.項次,String(Math.max(...before.map(r=>Number(r.項次)))+1));}
   else {assert.equal(remote.length,before.length);assert.equal(target.項次,before[0].項次);if(operation==='edit')assert.equal(target.主旨,'A15EDITED');else assert.equal(target.deleted,true);}
   for(const row of before.filter(r=>r.uid!==target.uid))assert.deepEqual(remote.find(r=>r.uid===row.uid),row,'unrelated raw record must remain exact');
   assert.equal(errors,0,'no browser errors after mutation');
  }
 }
 }finally{await context.close();}
}
(async()=>{const browser=await chromium.launch({headless:true});try{const failures=[];for(const file of files){for(const [total,hold,conflict='',role='write'] of [[179,false],[183,false],[183,true],[183,false,'newer'],[183,false,'attachment'],[183,false,'history'],[183,false,'drift'],[183,false,'','admin'],[183,false,'','read'],[183,true,'','admin'],[183,true,'','read']]){try{await run(browser,file,total,hold,conflict,role);}catch(e){failures.push({file,total,hold,conflict,role,message:e.message});console.error('A15_CASE_FAILED',JSON.stringify(failures.at(-1)));}}}for(const file of files){for(const [role,operation] of [['admin','edit'],['write','edit'],['read','edit'],['admin','delete'],['write','delete'],['read','delete'],...(file===files[1]?[['admin','add'],['write','add'],['read','add']]:[])]){try{await run(browser,file,32,false,'',role,operation);}catch(e){failures.push({file,role,operation,message:e.message});console.error('A15_CASE_FAILED',JSON.stringify(failures.at(-1)));}}}for(const file of files){try{await run(browser,file,32,false,'','write','edit',true);}catch(e){failures.push({file,role:'write',operation:'edit',baseDrift:true,message:e.message});console.error('A15_CASE_FAILED',JSON.stringify(failures.at(-1)));}}for(const file of files){for(const lifecycle of ['passive-events','single-flight','cold-receipt','hide-during-read']){try{await run(browser,file,183,false,'','write','',false,lifecycle);}catch(e){failures.push({file,lifecycle,message:e.message});console.error('A17_CASE_FAILED',JSON.stringify(failures.at(-1)));}}}for(const file of files){try{await run(browser,file,183,false,'','write','edit',false,'cross-page');}catch(e){failures.push({file,lifecycle:'cross-page',message:e.message});console.error('A17_CASE_FAILED',JSON.stringify(failures.at(-1)));}}assert.equal(failures.length,0,'all passive, explicit mutation, lifecycle and cross-page scenarios must pass');}finally{await browser.close();}})().catch(e=>{console.error('A15 browser fixture failed:',e.message);process.exitCode=1;});

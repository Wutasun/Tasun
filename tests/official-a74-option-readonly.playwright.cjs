'use strict';
// A-4: exact candidate HTML + Worker hydration in a disposable Chromium
// fixture; only A-2 aggregate shape, no actual D1 rows or credentials.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const src=fs.readFileSync(path.resolve(__dirname,'..','汐東收發文明細表.html'),'utf8');
const worker=fs.readFileSync(path.resolve(__dirname,'..','tasun-api/worker_tasun.js'),'utf8');
const cut=(a,b)=>{const i=worker.indexOf(a),j=worker.indexOf(b,i);assert.ok(i>=0&&j>i,'Worker source anchor');return worker.slice(i,j);};
const hydrateAndDedupe=new Function(cut('function norm(v) {','\nfunction decodeHeaderValue(')+'\n'+cut('function dedupeHydratedRows(','\nasync function getUser(')+'\nreturn rows=>dedupeHydratedRows(rows.map(hydrateRow));')();
async function a3Diagnostic(browser,variant,seedState){
 const root=path.resolve(__dirname,'..'),origin='https://tasun-cold-fixture.invalid';
 const file='汐東收發文明細表.html',context=await browser.newContext({serviceWorkers:'block',viewport:{width:1280,height:800}});
 const a712=variant==='a712-stage-deleted',a719=process.argv.includes('--a719');
 const calibrated=variant!=='a2-sparse'&&!a712;
 const input=calibrated?structuredClone(seedState.rows):Array.from({length:8},(_,i)=>({
  uid:'cold-fixture-'+i,pk:'cold-fixture-'+i,resourceKey:'official-documents',項次:String(i+1),文號:'COLD-QA-'+i,主旨:'synthetic document',專案:'汐東','收/發文':'收文',rev:1000,updatedAt:1000,deleted:false,
  '處理期限(日)\n(監造)':'14','來/發文\n日期':'2026-11-01','到期日期 (監造)':'2026-11-15','距今日天數 (監造)':'1天',
  備註:'',文件處理歷程:[{階段UID:'cold-stage-'+i,階段類型:'起始文件',階段序號:1,文號:'COLD-QA-'+i,主旨:'synthetic document',rev:1000,deleted:false}],展延歷程:[]
 }));
 if(!calibrated){
  const extra={階段UID:'cold-stage-extra',階段類型:'監造回覆',階段序號:2,文號:'COLD-QA-REPLY',主旨:'synthetic reply',rev:1000,updatedAt:1000,deleted:false};
  input[0].文件處理歷程.push(extra);
 }
 if(a712){input[0].文件處理歷程[0].deleted='false';input[0].文件處理歷程[1].deleted=true;}
 // A-2 proves existence, not value or type. All variants retain both
 // root blank note and nested rev; only synthetic types/values vary.
 if(calibrated&&variant==='a2-rev-string')input[4].文件處理歷程[0].rev=String(input[4].文件處理歷程[0].rev);
 if(calibrated&&variant==='a2-rev-zero')input[4].文件處理歷程[0].rev=0;
 if(calibrated&&variant==='a2-rev-fraction')input[4].文件處理歷程[0].rev=1.5;
 if(calibrated&&variant==='a2-note-space')input[4].備註=' ';

 // Keep the original sparse fixtures and their zero-write assertions intact.
 // The calibrated cases use only synthetic data obtained from the actual
 // page's disposable initial preview, not from any real cloud or storage.
 if(calibrated){
  assert.ok(Array.isArray(input)&&input.length===8&&input.every(r=>typeof r.uid==='string'&&r.uid.startsWith('cold-fixture-')),'calibrated synthetic baseline required');
  if(variant!=='a2-control')for(let i=0;i<4;i++){
   input[i]['距今日天數 (監造)']='7777天';
   input[i]['距今日天數\n(監造)']='7777天';
  }
  // Place the strict-only difference on an independent fifth row so that
  // four computed-only deltas are not contaminated by this schema difference.
 }
 // Exercise actual Worker hydration/dedupe helpers, no Worker request.
 const shape=rows=>({rows:rows.length,blankNotes:rows.filter(r=>typeof r.備註==='string'&&!r.備註.trim()).length,historyRows:rows.filter(r=>Array.isArray(r.文件處理歷程)).length,entries:rows.reduce((n,r)=>n+(r.文件處理歷程?.length||0),0),revs:rows.reduce((n,r)=>n+(r.文件處理歷程||[]).filter(s=>Object.hasOwn(s,'rev')&&s.rev!==null).length,0)});
 const expectedShape={rows:8,blankNotes:8,historyRows:8,entries:9,revs:9};
 assert.deepEqual(shape(input),expectedShape,'A2 observed structure');
 const dbRows=input.map(row=>({resourceKey:'official-documents',uid:row.uid,data:JSON.stringify(row),updatedAt:row.updatedAt,rev:row.rev,deleted:0}));
 let workerRows=hydrateAndDedupe(dbRows);
 assert.deepEqual(shape(workerRows),expectedShape,'actual Worker hydration shape');
 const target='function rOfficialReadOnlyProjectionAuthority(plan,candidate,localIntent,remote,raw,emptyLocalProven=false){';
 assert.equal(src.split(target).length,2,'projection authority anchor');
 // The diagnostic contains only counts and schema field names. Even though
 // all rows are invented, never output identifiers, values, URLs or headers.
 const profileHelper=String.raw`
 function fixtureColdProfile(candidate,raw,kind,localIntent=[],emptyLocalProven=false,plan=null){
 try{
  const base=rOfficialExactDeltaRows(raw),cand=rOfficialExactDeltaRows(candidate),lookup=new Map(base.map(x=>[x.uid,x]));
  const known=new Set([...R706_BASE_FIELDS,...R706_SUPERVISOR_FIELDS,...R706_CONTRACTOR_FIELDS,"uid","pk","rev","updatedAt","deleted","resourceKey","dbName","tableId","文件處理歷程","展延歷程","監造回覆明細清單","階段UID","階段類型","階段序號","回覆明細UID","展延紀錄UID"]);
  const counts=new Map();let unknown=0,missingRows=0,strictMismatchRows=0;
 const add=(path,kind)=>{const k=path+' ['+kind+']';counts.set(k,(counts.get(k)||0)+1);};
  const diff=(a,b,p=[],depth=0)=>{
   if(a===b)return;
   if(depth<12&&a&&b&&typeof a==="object"&&typeof b==="object"&&Array.isArray(a)===Array.isArray(b)){
    if(Array.isArray(a)){if(a.length!==b.length){const k=p.join("/")+"/length";counts.set(k,(counts.get(k)||0)+1);}for(let i=0;i<Math.min(a.length,b.length);i++)diff(a[i],b[i],p.concat("*"),depth+1);return;}
    for(const k of new Set([...Object.keys(a),...Object.keys(b)])){
     if(!known.has(k)){if(JSON.stringify(a[k])!==JSON.stringify(b[k]))unknown++;continue;}
     const q=p.concat(k);if(!Object.hasOwn(a,k))add(q.join("/"),"missing-candidate");else if(!Object.hasOwn(b,k))add(q.join("/"),"added-candidate");else diff(a[k],b[k],q,depth+1);
    }return;
   }
   const k=p.join("/")||"row";add(k,typeof a!==typeof b?"type":"value");
  };
  for(const x of cand){const y=lookup.get(x.uid);if(!y){missingRows++;continue;}if(!rOfficialSyncComputedProjectionEqual([x],[y],false))strictMismatchRows++;diff(x,y);}
  (window.__FIXTURE_COLD_PROFILES__||=[]).push({kind,strictMismatchRows,candidate:cand.length,baseline:base.length,localIntent:Array.isArray(localIntent)?localIntent.length:-1,emptyLocalProven,content:plan?.reasons?.content??null,projection:plan?.reasons?.projection??null,delta:plan?.deltaCount??null,merge:plan?.mergeCount??null,missingRows,unknown,fields:[...counts].sort()});
 }catch(_){window.__FIXTURE_COLD_PROBE_ERROR__=true;}
 }
 `;
 // Retain scalar events across the controller's diagnostic-array reset, and
 // sample its actual input immediately before consuming the initial read.
 const beforeRead=",first=await r1078InitialCloudRead(runId,deadlineAt);guard();";
 const candidatePoint='let candidate=r859ApplyDuplicateResolutionJournal(r793EnsureUidLogicalKeyUniqueness(preRemote,r792PrepareSyncRows(expected,"r865-before-delta-merge-"+id+"-"+attempt,RESOURCE_KEY),"r865-protocol-"+id+"-attempt-"+attempt),"r865-roundtrip-candidate-"+id+"-"+attempt,expected);';
 const rawPoint='const pending=marker&&JSON.parse(marker),recovering=!!pending&&!fresh;';
 for(const anchor of [candidatePoint,rawPoint])assert.equal(src.split(anchor).length,2,'A3 exact source anchor');
 // Split the existing nested expression into its exact ordered calls, with
 // scalar-only observations. No substitute normalization or comparator.
 const candidateTrace='const a3Prepared=r792PrepareSyncRows(expected,"r865-before-delta-merge-"+id+"-"+attempt,RESOURCE_KEY);fixtureColdProfile(a3Prepared,initialRaw,"candidate-prepare");const a3Unique=r793EnsureUidLogicalKeyUniqueness(preRemote,a3Prepared,"r865-protocol-"+id+"-attempt-"+attempt);fixtureColdProfile(a3Unique,initialRaw,"candidate-uid");let candidate=r859ApplyDuplicateResolutionJournal(a3Unique,"r865-roundtrip-candidate-"+id+"-"+attempt,expected);fixtureColdProfile(candidate,initialRaw,"candidate-journal");';
 
 const diagnostic="function r792RecordSyncDiagnostic(stage,detail){";
 const previewPoint="const preview=r792PrepareSyncRows(r835CollapseKnownLocalRows(JSON.parse(JSON.stringify(expected)),\"r837-preview\"),\"r837-preview\",RESOURCE_KEY);";
 for(const anchor of [beforeRead,diagnostic,previewPoint])assert.equal(src.split(anchor).length,2,'cold diagnostic source anchor');
 const capture=String.raw`
 ;(window.__FIXTURE_COLD_INPUTS__||=[]).push({
  runId,localRaw:localRaw.length,localPreview:localPreview.length,
  mutation:!!marker||!!r1092ReadLocalMutation(),journal:rOfficialSyncSubsetJournalHold(),
  unsaved:!!unsaved,testGenerated:!!testGenerated
 });
 const first=await r1078InitialCloudRead(runId,deadlineAt);
 (window.__FIXTURE_COLD_READS__||=[]).push({runId,raw:first.snapshots?.[0]?.rawRows?.length??null,prepared:first.rows?.length??null,protocolSelected:!!first.protocolId});
 guard();
 `;
 const captureStage=String.raw`
 if(stage==="read-selected"&&detail?.resourceKey===RESOURCE_KEY){
  (window.__FIXTURE_COLD_SELECTED__||=[]).push({raw:detail.rawRows,active:detail.active,protocolSelected:!!detail.protocolId});
 }
 `;
 let html=src.replace(target,profileHelper+'\n'+target+'\nfixtureColdProfile(candidate,raw,"authority-candidate",localIntent,emptyLocalProven,plan);')
  .replace(beforeRead,capture)
  .replace(rawPoint,'fixtureColdProfile(first.rows,first.snapshots?.[0]?.rawRows,"worker-pure-read");'+rawPoint)
  .replace(candidatePoint,candidateTrace)
  .replace(diagnostic,diagnostic+'\n'+captureStage)
  .replace(previewPoint,previewPoint+'\nfixtureColdProfile(preview,first.snapshots?.[0]?.rawRows,"initial-preview",localPreview,!testGenerated&&!pending&&localRaw.length===0&&localPreview.length===0);'+(variant==='a2-sparse'||a712?'\nwindow.__FIXTURE_COLD_SYNTHETIC_SEED__=structuredClone(preview);':''));

 const pendingAnchor='let r715OptionSyncPromise=null;';
 assert.equal(html.split(pendingAnchor).length,2);
 html=html.replace(pendingAnchor,pendingAnchor+'window.__FIXTURE_A74_OPTION_PENDING__=()=>!!r715OptionSyncPromise;'+(a719?'window.__FIXTURE_A719_COLD__=()=>rOfficialColdReadOnlyHold;window.__FIXTURE_A719_OPTION_TEST__=async()=>{const key=R1092_LOCAL_MUTATION_KEY,marker="fictional-a719-invalid-marker";const store=r715ReadStore();store.fields.fixture={one:{value:"one",updatedAt:1,rev:1,deleted:false}};r715WriteStore(store);localStorage.setItem(key,marker);sessionStorage.setItem(key,marker);const ok=await r715SyncOptionStore();return {ok,retained:localStorage.getItem(key)===marker&&sessionStorage.getItem(key)===marker,optionRetained:r715ReadStore().fields.fixture?.one?.value==="one",deferred:window.__TASUN_R880_OPTION_SYNC_DIAGNOSTIC__?.deferred===true};};':''));
 let reads=0,merges=0,optionMerges=0,otherMerges=0,gateReleased=false,gateTimedOut=false,page;
 let optionReads=0,optionReadsCompleted=0,afterRetry=false,retryVerified=false,warmVerified=false,pendingPreserved=false,otherWrites=0;


 const errors=[];
 try{
  await context.addInitScript(({file})=>{
   if(location.origin!=='https://tasun-cold-fixture.invalid')return;
   const user='cold-fixture-user',at=Date.now(),session=JSON.stringify({user,username:user,role:'write',at,token:'fictional-cold-fixture-token'});
   sessionStorage.setItem('tasunCurrentUser_v1',session);
   sessionStorage.setItem('tasunIndexLoginVerifiedAt_v1',String(at));
   sessionStorage.setItem('tasunIndexLoginVerifiedUser_v1',user);
   sessionStorage.setItem('tasunIndexSessionAuthed_v2','1');
   sessionStorage.setItem('tasun_direct_open_verified_r710::'+file,JSON.stringify({ok:true,user,at}));
   window.__FIXTURE_EMPTY_START__=localStorage.length===0&&Object.keys(sessionStorage).every(k=>!k.includes('documents_rows')&&!k.includes('mutation'));
  },{file});
  await context.routeWebSocket('**/*',ws=>ws.close());
  await context.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url()),method=req.method();
   const cors={'access-control-allow-origin':origin,'access-control-allow-credentials':'true','access-control-allow-methods':'POST, GET, OPTIONS','access-control-allow-headers':req.headers()['access-control-request-headers']||'content-type, authorization'};
   if(u.origin===origin&&method==='GET'){
    const name=decodeURIComponent(u.pathname.slice(1));
    if(name===file||name===file.replace(/\.html$/,''))return route.fulfill({contentType:'text/html; charset=utf-8',body:html});
    if(!name.includes('..')&&!name.includes('\\')&&/\.(js|json|css)$/i.test(name)){
     const full=path.resolve(root,name);
     if(full.startsWith(root+path.sep)&&fs.existsSync(full)&&fs.statSync(full).isFile())return route.fulfill({path:full});
    }
   }
   const apiHost=u.hostname==='tasun-worker.wutasun.workers.dev'||u.hostname==='tasun-worker-staging.wutasun.workers.dev'||u.origin===origin;
   if(apiHost&&method==='OPTIONS'&&u.pathname.startsWith('/api/'))return route.fulfill({status:204,headers:cors,body:''});
   if(apiHost&&method==='POST'&&u.pathname==='/api/tasun/read'){
    let key;try{key=JSON.parse(req.postData()||'{}').resourceKey;}catch(_){}
    if(key==='official-documents'){
     reads++;
     // Hold only the first synthetic response until the unmodified controller
     // actually captures its local input. This models a slower cloud read and
     // prevents the 300 ms startup preview from pre-populating the baseline.
     if(reads===1){try{await page.waitForFunction(()=>window.__FIXTURE_COLD_INPUTS__?.length>0,null,{timeout:8000});gateReleased=true;}catch(_){gateTimedOut=true;return route.abort();}}
    }
    if(key==='official-documents-dropdown-options'){optionReads++;if(afterRetry)await new Promise(resolve=>setTimeout(resolve,250));optionReadsCompleted++;}
    const data={ok:true,resourceKey:key,rows:key==='official-documents'?workerRows:[],officialDocumentItemNumbers:true,officialDocumentAttachmentEnabled:true,officialDocumentAttachmentProtected:true,officialDocumentAttachmentWriteHold:false};
    return route.fulfill({status:200,headers:cors,contentType:'application/json',body:JSON.stringify(data)});
   }
   if(apiHost&&u.pathname==='/api/tasun/merge'){
    let key;try{key=JSON.parse(req.postData()||'{}').resourceKey;}catch(_){}
    if(key==='official-documents')merges++;else if(key==='official-documents-dropdown-options')optionMerges++;else otherMerges++;
   }else if(a719&&!['GET','HEAD','OPTIONS'].includes(method))otherWrites++;
   return route.abort();
  });
  page=await context.newPage();page.on('pageerror',()=>errors.push('pageerror'));page.on('dialog',d=>d.dismiss());
  const build=src.match(/"BUILD":"([^"]+)"/)?.[1];assert.ok(build);
  await page.goto(origin+'/'+encodeURIComponent(file)+'?v='+encodeURIComponent(build)+'&_from=xidong-doc-manager',{waitUntil:'domcontentloaded'});
  let decisionTimedOut=false;
  await page.waitForFunction(()=>{
   const s=window.__TASUN_R774_DATASET_ROUNDTRIP_STATE__,d=window.__TASUN_OFFICIAL_DOCS_R792_SYNC_DIAGNOSTICS__||[];
   return s&&!s.pending&&d.some(x=>x.stage==='r865-read-only-fast-path'||x.stage==='r865-read-only-projection-proof'||x.stage==='r865-roundtrips-exhausted'||x.stage==='official-delta-scope-blocked'||x.stage==='official-a5-unconfirmed-preview'||x.stage==='official-cold-readonly-hold');
  },null,{timeout:60000}).catch(()=>{decisionTimedOut=true;});
  if(!['a2-control','a2-counters','a2-rev-fraction'].includes(variant))await page.waitForFunction(()=>window.__TASUN_A5_PREVIEW_ACTIVE__===true,null,{timeout:10000});
  const result=await page.evaluate(()=>{
   const s=window.__TASUN_R774_DATASET_ROUNDTRIP_STATE__||{},d=window.__TASUN_OFFICIAL_DOCS_R792_SYNC_DIAGNOSTICS__||[],l=window.__TASUN_OFFICIAL_DOCS_R774_KNOWN_LOCAL_UNION__||{};
   return {preview:window.__TASUN_A5_PREVIEW_ACTIVE__===true,previewRows:document.querySelectorAll('#rOfficialA5Preview tbody tr').length,previewStatus:document.getElementById('uiSync')?.textContent,normalSectionInert:document.getElementById('detailSection')?.inert,previewLinks:document.querySelectorAll('#rOfficialA5Preview a').length,primaryRows:[localStorage,sessionStorage].map(s=>['tasun_official_documents_rows_v1','tasun_official_documents_rows_cache_v1','tasun_official_documents_cloud_rows_v1','tasun_official_documents_local_rows_v1'].reduce((n,k)=>n+JSON.parse(s.getItem(k)||'[]').length,0)),emptyStart:window.__FIXTURE_EMPTY_START__===true,finalObservedUnionRows:l.rows??null,controllerInputs:window.__FIXTURE_COLD_INPUTS__||[],controllerReads:window.__FIXTURE_COLD_READS__||[],selectedReads:window.__FIXTURE_COLD_SELECTED__||[],verified:s.verified??null,pending:s.pending??null,local:s.localActive??null,cloud:s.remoteActive??null,transport:s.transportCount??null,stages:d.map(x=>x.stage),rejects:d.filter(x=>x.stage==='r865-read-only-projection-rejected').map(x=>x.reason),profiles:window.__FIXTURE_COLD_PROFILES__||[],probeError:!!window.__FIXTURE_COLD_PROBE_ERROR__};
  });
  // The synthetic normalized baseline is transferred in test-process memory
  // only. Never print rows, values, identifiers or session data.
  if(variant==='a2-sparse'){
   const seed=await page.evaluate(()=>window.__FIXTURE_COLD_SYNTHETIC_SEED__||null);
   if(Array.isArray(seed)&&seed.length===8&&seed.every(r=>typeof r.uid==='string'&&r.uid.startsWith('cold-fixture-')))seedState.rows=seed;
  }
  if(a712){
   const flags=await page.evaluate(()=>{const row=window.__FIXTURE_COLD_SYNTHETIC_SEED__?.find(r=>r.uid==='cold-fixture-0');const list=row?.文件處理歷程||[];return {active:list.find(s=>s.階段UID==='cold-stage-0')?.deleted,tombstone:list.find(s=>s.階段UID==='cold-stage-extra')?.deleted};});
   assert.deepEqual(flags,{active:false,tombstone:true},'controller projection must retain active stage and true tombstone');
   assert.equal(input[0].文件處理歷程[0].deleted,'false','synthetic raw marker unchanged');
   assert.equal(workerRows.find(r=>r.uid==='cold-fixture-0').文件處理歷程[0].deleted,'false','mock cloud raw marker unchanged');
   await page.waitForFunction(()=>window.__FIXTURE_A74_OPTION_PENDING__?.()===false,null,{timeout:12000});
   console.log('A712_CONTROLLER stage flags preserved; no raw write; option sync settled');
  }
  const matchesStaging=result.rejects.includes('candidate-mismatch')&&result.profiles.some(x=>x.kind==='authority-candidate'&&x.content===4&&x.projection===4&&x.delta===0&&x.merge===0)&&merges===0;
  console.log('A5_DIAGNOSTIC '+JSON.stringify({variant,inputShape:expectedShape,...result,reads,gateReleased,gateTimedOut,decisionTimedOut,matchesStaging,blockedDetailMerges:merges,blockedOptionMerges:optionMerges,blockedOtherMerges:otherMerges,pageErrors:errors.length,realNetworkRequests:0}));
  assert.equal(result.emptyStart,true,'fixture start must be empty');
  assert.ok(reads>0,'full page must perform mock read');
  assert.equal(gateReleased,true,'first simulated read must wait for actual controller input');
  assert.equal(gateTimedOut,false,'controller must reach initial read without fixture deadlock');
  assert.equal(decisionTimedOut,false,'controller must reach terminal sync decision');
  const initial=result.controllerInputs[0];
  assert.ok(initial,'controller input must be captured');
  assert.equal(initial.localRaw,0,'controller localRaw before initial read');
  assert.equal(initial.localPreview,0,'controller localPreview before initial read');
  assert.equal(initial.mutation,false,'no mutation');
  assert.equal(initial.journal,false,'no journal');
  assert.equal(initial.unsaved,false,'no unsaved edit');
  assert.equal(initial.testGenerated,false,'no special test-generation bypass');
  assert.ok(result.selectedReads.some(x=>x.raw===8&&x.active===8&&x.protocolSelected),'authoritative read-selected evidence for eight rows');
  assert.ok(result.controllerReads.some(x=>x.runId===initial.runId&&x.raw===8&&x.prepared===8&&x.protocolSelected),'same controller consumes authoritative eight-row read');
  assert.ok(result.stages.some(x=>['r865-read-only-fast-path','r865-read-only-projection-proof','r865-roundtrips-exhausted','official-delta-scope-blocked','official-cold-readonly-hold'].includes(x)),'must reach sync decision');
  assert.equal(result.probeError,false,'diagnostic probe must run safely');
  assert.ok(result.profiles.some(x=>x.kind==='initial-preview'&&x.candidate===8&&x.baseline===8&&x.emptyLocalProven===true),'empty controller initial candidate/raw profile required');
  assert.equal(merges,0,'cold startup must not attempt document writes');
  if(['a2-control','a2-counters','a2-rev-fraction'].includes(variant))assert.equal(result.verified,true,'existing verified cases must remain verified');
  else {assert.equal(result.verified,false,'unproven cold projection must remain unverified');assert.ok(result.stages.includes('official-cold-readonly-hold'),'cold hold evidence required');}
  assert.equal(otherMerges,0,'no unexpected other resource merge');
  if(!result.verified){assert.equal(result.preview,true);assert.equal(result.previewRows,8);assert.match(result.previewStatus,/未確認/);assert.equal(result.normalSectionInert,true);assert.equal(result.previewLinks,0);assert.deepEqual(result.primaryRows,[0,0]);assert.equal(optionMerges,0,'unconfirmed preview must not request options merge');}else{assert.equal(result.preview,false);assert.equal(result.previewRows,0);}
  assert.ok(result.profiles.some(x=>x.kind==='worker-pure-read'&&x.strictMismatchRows===0),'pure Worker read trace');
  if(result.rejects.includes('candidate-mismatch'))assert.ok(result.profiles.some(x=>x.kind==='authority-candidate'&&x.strictMismatchRows>0),'candidate mismatch requires actual authority-candidate field profile');

  // New A5-specific transition coverage; never touch actual data or network.
  if(variant==='a2-sparse'){
   assert.ok(Array.isArray(seedState.rows)&&seedState.rows.length===8);
   const before=reads,beforeOptions=optionReads;afterRetry=true;
   workerRows=hydrateAndDedupe(seedState.rows.map(row=>({resourceKey:'official-documents',uid:row.uid,data:JSON.stringify(row),updatedAt:row.updatedAt,rev:row.rev,deleted:0})));
   await page.getByRole('button',{name:'重新驗證同步',exact:true}).click();
   await page.waitForFunction(()=>window.__TASUN_R774_DATASET_ROUNDTRIP_STATE__?.verified===true&&window.__TASUN_R774_DATASET_ROUNDTRIP_STATE__?.pending===false&&window.__TASUN_A5_PREVIEW_ACTIVE__!==true,null,{timeout:20000});
   const recovered=await page.evaluate(()=>({panel:!!document.getElementById('rOfficialA5Preview'),inert:document.getElementById('detailSection').inert,primary:JSON.parse(sessionStorage.getItem('tasun_official_documents_rows_v1')||'[]').length}));
   assert.ok(reads>before,'retry uses fresh mock read');assert.equal(recovered.panel,false);assert.equal(recovered.inert,false);assert.equal(recovered.primary,8);assert.equal(merges,0);
   // Force observation of the delayed option read and its actual promise settlement.
   const deadline=Date.now()+12000;
   while(optionReads<=beforeOptions||optionReadsCompleted<optionReads){assert.ok(Date.now()<deadline,'post-verification option read not observed');await new Promise(resolve=>setTimeout(resolve,25));}
   await page.waitForFunction(()=>window.__FIXTURE_A74_OPTION_PENDING__?.()===false,null,{timeout:12000});
   retryVerified=true;
   if(a719){
    // Reopen only this disposable context with the verified synthetic local rows.
    // A genuine non-cold controller run is required, not a forced hold flag.
    const warmRead=reads,warmOptions=optionReads;
    await page.reload({waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__FIXTURE_COLD_INPUTS__?.some(x=>x.localRaw>0&&x.localPreview>0)&&window.__FIXTURE_A719_COLD__?.()===false&&window.__TASUN_R774_DATASET_ROUNDTRIP_STATE__?.verified===true&&window.__TASUN_R774_DATASET_ROUNDTRIP_STATE__?.pending===false,null,{timeout:30000});
    const warmDeadline=Date.now()+12000;
    while(reads<=warmRead||optionReads<=warmOptions||optionReadsCompleted<optionReads){assert.ok(Date.now()<warmDeadline,'warm document/option read required');await new Promise(resolve=>setTimeout(resolve,25));}
    await page.waitForFunction(()=>window.__FIXTURE_A74_OPTION_PENDING__?.()===false&&window.__TASUN_R880_OPTION_SYNC_DIAGNOSTIC__?.ok===true,null,{timeout:12000});
    assert.equal(merges,0);assert.equal(optionMerges,0,'warm equal empty option store must not merge');
    warmVerified=true;
    const pending=await page.evaluate(()=>window.__FIXTURE_A719_OPTION_TEST__());
    assert.deepEqual(pending,{ok:false,retained:true,optionRetained:true,deferred:true});
    pendingPreserved=true;
    console.log('A719_BROWSER warm no-op and pending option delta retained; zero merges');
   }
  }
  if(variant==='a2-rev-string'){
   const result=await page.evaluate(()=>{const key='tasun_official_documents_local_mutation_r1089_v1',marker='fictional-invalid-marker';localStorage.setItem(key,marker);window.dispatchEvent(new StorageEvent('storage',{key}));return {preview:!!document.getElementById('rOfficialA5Preview'),retained:localStorage.getItem(key)===marker};});
   assert.deepEqual(result,{preview:false,retained:true});assert.equal(merges,0);assert.equal(optionMerges,0);
   console.log('A5_TRANSITION late-unknown-marker PASS; preview withdrawn; marker retained; zero merge');
  }
 }finally{
  await context.close();
  // Fail closed on the final counts, not the earlier verified DOM observation.
  console.log('A74_FINAL '+JSON.stringify({retryVerified,reads,optionReads,optionReadsCompleted,documentMergeAttempts:merges,optionMergeAttempts:optionMerges,otherMergeAttempts:otherMerges,realNetworkRequests:0}));
  assert.equal(merges,0,'final document merge count');
  assert.equal(optionMerges,0,'final option merge count including delayed traffic');
  assert.equal(otherMerges,0,'final other merge count');
  if(a719){console.log('A719_FINAL '+JSON.stringify({warmVerified,pendingPreserved,otherWrites,documentMerges:merges,optionMerges,otherMerges,pageErrors:errors.length,realNetwork:0}));assert.equal(otherWrites,0);assert.equal(errors.length,0);}
 }
 if(!a712)assert.equal(retryVerified,true,'retry plus option settlement required');
 if(a719){assert.equal(warmVerified,true);assert.equal(pendingPreserved,true);}
}

(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const seedState={rows:null},failures=[];
  const variants=process.argv.includes('--a712')?['a712-stage-deleted']:['a2-sparse'];
  for(const variant of variants){
   try{await a3Diagnostic(browser,variant,seedState);}catch(e){failures.push(variant);console.error('A5_FAILURE '+variant+': '+e.message);}
  }
  // Preserve zero-write safety assertions, even for the known sparse failure.
  assert.deepEqual(failures,[],'A5 fixture or zero-write safety failures');
 }finally{await browser.close();}
})().catch(e=>{console.error('A5 final: '+e.message);process.exitCode=1;});

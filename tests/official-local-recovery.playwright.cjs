'use strict';
// Real Chromium, isolated fixture using exact recovery code from the detail
// page. Only the surrounding session, cloud transport and rendering are mocked.
// Every browser request is intercepted. No production credentials or API.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const src=fs.readFileSync(path.resolve(__dirname,'..','汐東收發文明細表.html'),'utf8');
function cut(a,b){const start=src.indexOf(a),end=src.indexOf(b,start);assert.ok(start>=0&&end>start,'missing source: '+a);return src.slice(start,end);}
const helpers=[
 cut('function rOfficialSyncComputedProjectionEqual(','\n// R1258 local-only recovery'),
 cut('function rOfficialRecoveryStable(','\nfunction r837PersistCanonicalLocalGeneration'),
 cut('function rOfficialDuplicateReplayAttachmentSafe(','\nfunction rOfficialTryDuplicateReplay'),
 cut('function r859ResolutionIndex(','\nfunction r859ResolutionEntryFromOccurrence'),
 cut('function r859ReadResolutionJournal(','\nfunction r859WriteResolutionJournal'),
 cut('function r859RowResolutionEntries(','\nfunction r859CollectResolutionEntries'),
 cut('function r635ActionAllowed(','\nfunction preserveR636CommandNodesBeforeR635Render')
].join('\n');
const button=src.match(/<button\b[^>]*id="btnOfficialLocalRecovery"[^>]*>[\s\S]*?<\/button>/)?.[0];
assert.ok(button);
const origin='https://tasun-recovery-fixture.invalid';
const primary='tasun_official_documents_rows_v1',journalKey='tasun_duplicate_resolution_journal_v1';
const attachmentKey='tasun:official-documents:attachment-journal:v1:fixture-user';
const backupPrefix='tasun:official-documents:local-recovery-backup:v1:';
const makeEntry=(i,uid)=>({key:'fixture-'+uid+'-'+String(i).padStart(4,'0'),rowUid:uid,rowKey:'',docNo:'fixture-doc-'+i,docKey:'fixture-doc-'+i,stageLabel:'',sourcePath:'',locator:{kind:'legacy',stageUid:'',index:'',field:'展延實際提送文號',dateField:''},resolvedAt:i+1,resolvedBy:'fixture-user',source:'r859'});
const entries=Array.from({length:460},(_,i)=>makeEntry(i,'target'));
const ledger=[...entries].reverse().concat([makeEntry(0,'other')]);
const cloud=[{uid:'target',文號:'fixture-A',rev:1000,updatedAt:1000,deleted:false,主旨:'fixture original',文號URL:'https://example.invalid/attachment',__tasunDuplicateResolutionV1:entries.slice(-128),展延歷程:[{展延紀錄UID:'ext',rev:1000,deleted:false}]},{uid:'other',文號:'fixture-B',rev:1000,updatedAt:1000,deleted:false,主旨:'keep this row',__tasunDuplicateResolutionV1:[ledger.at(-1)]}];
const local=structuredClone(cloud);local[0].rev=local[0].updatedAt=1996;local[1].rev=local[1].updatedAt=1003;
const bootstrap=String.raw`const LOCAL_KEY="tasun_official_documents_rows_v1",LOCAL_MIRROR_KEYS=[LOCAL_KEY,"fixture-mirror"],DB_NAME="fixture-recovery-db",R891_IDB_STORE="rows",RESOURCE_KEY="official-documents",R859_DUPLICATE_ROW_MAX=128,R859_DUPLICATE_JOURNAL_MAX=1024,R859_DUPLICATE_RESOLUTION_FIELD="__tasunDuplicateResolutionV1",R859_DUPLICATE_JOURNAL_KEY="tasun_duplicate_resolution_journal_v1";
let rows=[],unsaved=false,r706StageDirty=false,r710AuthoritySyncPromise=null,actor={user:"fixture-user",role:"write"},mutation=null,roundTrip=null,editGrant=true;
const $=s=>document.querySelector(s),normalizeText=v=>String(v??"").trim(),r635CanAddDocument=()=>false,closeR635Dropdowns=()=>{},ensureR635DropdownOutsideListener=()=>{};
function makeR635DropdownButton(id,label){const b=document.createElement("button");b.id=id;b.textContent=label;b.onclick=()=>{const panel=document.getElementById("r635FunctionMenuPanel");panel.hidden=!panel.hidden;};return b;}
window.__TASUN_R709_ACTION_ALLOWED__=id=>id==="btnEditDetail"&&editGrant&&["admin","write"].includes(actor.role);
const notices=[],writes=[];
const r706Text=v=>v===undefined||v===null?"":String(v).trim(),r777DocKey=v=>r706Text(v).toLowerCase(),r774Boolean=v=>v===true||v===1||v==="1"||v==="true";
const canWrite=()=>["admin","write"].includes(actor.role),readSession=()=>({...actor}),r1092ReadLocalMutation=()=>mutation,r862SyncCurrentlyPending=()=>false;
const r701CurrentProcessingDocSource=()=>null,cloudPayloadR508=x=>x,r865PureWorkerRows=r=>r,r865PureWorkerLogicalKey=r=>r.文號?"doc::"+r.文號.toLowerCase():"uid::"+r.uid;
const r774FetchJson=async(method,url,body,name,mode,opts)=>{if(method!=="POST"||url!=="/api/tasun/read"||mode!=="read"||opts?.officialAttachmentRead!==true)throw Error("fixture unexpected request");const response=await fetch(url,{method,headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});if(!response.ok)throw Error("fixture read failed");return {data:await response.json()};};
const toast=x=>notices.push(x),r774ClearFalseConfirmedMarkers=()=>{},r1129CancelTransientRetry=()=>{},r774SetRoundTripState=x=>{roundTrip=x;},setStatus=()=>{};
`;
async function run(browser,mode,viewport){
 const context=await browser.newContext({serviceWorkers:'block',acceptDownloads:true,viewport});
 let reads=0,unexpected=0,confirmations=0,dialogs=[],messages=[],errors=[];
 try{
  const baseline=structuredClone(local),cloudFixture=structuredClone(cloud),runLedger=structuredClone(ledger);
  if(mode==='zero-candidates')Object.assign(baseline[0],cloudFixture[0]),Object.assign(baseline[1],cloudFixture[1]);
  if(mode==='one-candidate')Object.assign(baseline[1],cloudFixture[1]);
  if(mode==='time-only')baseline[0].rev=cloudFixture[0].rev;
  if(mode==='duplicate-uid')cloudFixture.push(structuredClone(cloudFixture[0]));
  if(mode==='duplicate-logical')cloudFixture.push({...structuredClone(cloudFixture[0]),uid:'duplicate-logical'});
  if(['extra-candidate','fingerprint-collision'].includes(mode)){
   const extra={uid:'extra',文號:'fixture-C',rev:1000,updatedAt:1000,deleted:false,主旨:'preserve extra'};
   cloudFixture.push(extra);baseline.push({...extra,rev:1003,updatedAt:1003});
   if(mode==='fingerprint-collision')runLedger.push(makeEntry(0,'extra'));
  }
  if(mode==='human-edit')baseline[0].主旨='human edit';
  if(mode==='attachment-edit')baseline[0].文號URL='https://example.invalid/other';
  if(mode==='nested-edit')baseline[0].展延歷程[0].rev++;
  await context.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url());
   if(u.origin===origin&&u.pathname==='/'&&req.method()==='GET')return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><style>.r635LegacyActionButtons{display:none}</style><section id="detailSection"><div class="toolbar"><div class="right">'+button+'</div></div></section>'});
   if(u.origin===origin&&u.pathname==='/api/tasun/read'&&req.method()==='POST'&&req.postDataJSON().resourceKey==='official-documents'){
    reads++;const snapshot=structuredClone(cloudFixture);if(mode==='changed-cloud'&&reads===2)snapshot[0].rev++;
    return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,resourceKey:'official-documents',rows:snapshot})});
   }
   unexpected++;return route.abort();
  });
  const page=await context.newPage();
  page.on('pageerror',e=>errors.push(e.message));
  page.on('dialog',async dialog=>{if(dialog.type()==='confirm')confirmations++;dialogs.push(dialog.type());messages.push(dialog.message());if(mode==='cancel'&&dialog.type()==='confirm')await dialog.dismiss();else await dialog.accept();});
  await page.goto(origin+'/');
  await page.addScriptTag({content:bootstrap+'\n'+helpers});
  await page.evaluate(async ({baseline,ledger,mode,attachmentKey})=>{
   rows=structuredClone(baseline);
   sessionStorage.setItem(LOCAL_KEY,JSON.stringify(rows));
   localStorage.setItem(R859_DUPLICATE_JOURNAL_KEY,JSON.stringify(ledger));
   if(mode==='pending-attachment')localStorage.setItem(attachmentKey,JSON.stringify({owner:actor.user,base:{target:{rowUid:'target'}}}));
   if(mode==='mirror')localStorage.setItem('fixture-mirror','[]');
   if(mode==='mutation')mutation={uid:'target'};
   if(mode==='read-role')actor.role='read';
   if(mode==='denied-edit')editGrant=false;
   if(mode==='auth-blocked')window.__TASUN_AUTH_BLOCKED__=true;
   if(mode==='idb-conflict')await new Promise((resolve,reject)=>{
    const req=indexedDB.open(DB_NAME,1);
    req.onupgradeneeded=()=>req.result.createObjectStore(R891_IDB_STORE,{keyPath:'uid'});
    req.onerror=()=>reject(req.error);
    req.onsuccess=()=>{const db=req.result,tx=db.transaction(R891_IDB_STORE,'readwrite');tx.objectStore(R891_IDB_STORE).put(rows[0]);tx.oncomplete=()=>{db.close();resolve();};tx.onerror=()=>reject(tx.error);};
   });
   const set=Storage.prototype.setItem;
   Storage.prototype.setItem=function(k,v){
    if(this===sessionStorage&&k.includes('local-recovery-backup')&&mode==='quota')throw new DOMException('fixture quota','QuotaExceededError');
    if(this===sessionStorage)writes.push(k.startsWith('tasun:official-documents:local-recovery-backup:')?'backup':k===LOCAL_KEY?'primary':'other');
    return set.call(this,k,v);
   };
   setupR635FunctionMenu();
   document.getElementById('r635FunctionMenuPanel').hidden=true;
   if(mode!=='no-conflict')rOfficialShowLocalRecovery();
  },{baseline,ledger:runLedger,mode,attachmentKey});
  const btn=page.locator('#r635FunctionRecovery');
  await page.locator('#btnEditFunctionMenuR635').click();
  assert.equal(await page.locator('#btnOfficialLocalRecovery').isVisible(),false,'legacy toolbar remains hidden');
  if(['read-role','denied-edit','auth-blocked','no-conflict'].includes(mode)){
   assert.equal(await btn.isVisible(),false);
   await page.evaluate(()=>rOfficialLocalRecoveryReview());
  }else{
   await btn.click();
   await page.waitForFunction(()=>!rOfficialLocalRecoveryBusy);
  }
  const result=await page.evaluate(({attachmentKey,backupPrefix})=>({
   rows:JSON.parse(sessionStorage.getItem(LOCAL_KEY)),journal:JSON.parse(localStorage.getItem(R859_DUPLICATE_JOURNAL_KEY)),attachment:localStorage.getItem(attachmentKey),backups:Object.keys(sessionStorage).filter(k=>k.startsWith(backupPrefix)).map(k=>JSON.parse(sessionStorage.getItem(k))),writes:[...writes],hold:rOfficialLocalRecoveryHold,roundTrip,notices:[...notices]
  }),{attachmentKey,backupPrefix});
  assert.equal(unexpected,0,'unexpected network request');
  assert.deepEqual(errors,[]);
  assert.deepEqual(result.journal,runLedger);
  assert.deepEqual(result.rows[1],baseline[1]);
  if(mode==='success'||mode==='extra-candidate'){
   assert.deepEqual(result.rows,[cloud[0],...baseline.slice(1)]);
   assert.deepEqual(result.writes,['backup','primary']);
   assert.equal(result.backups.length,1);
   assert.deepEqual(result.backups[0].originals,[baseline[0]]);
   assert.deepEqual(result.backups[0].cloud,[cloud[0]]);
   assert.equal(result.hold,true);
   assert.equal(result.roundTrip.verified,false);
   assert.equal(reads,2);assert.deepEqual(dialogs,['confirm']);
   await page.waitForFunction(()=>document.getElementById('r635FunctionRecovery').textContent==='下載復原備份');
   const [download]=await Promise.all([page.waitForEvent('download'),btn.click()]);
   assert.deepEqual(JSON.parse(fs.readFileSync(await download.path(),'utf8')),result.backups[0]);
  }else{
   assert.deepEqual(result.rows,baseline);
   assert.deepEqual(result.writes,[]);
   assert.deepEqual(result.backups,[]);
   if(mode==='pending-attachment')assert.deepEqual(JSON.parse(result.attachment),{owner:'fixture-user',base:{target:{rowUid:'target'}}});
   const expected={cancel:[1,1], 'changed-cloud':[2,1], 'human-edit':[1,0], 'attachment-edit':[1,0], 'nested-edit':[1,0], 'pending-attachment':[1,0],mirror:[0,0],mutation:[0,0],'read-role':[0,0],'denied-edit':[0,0],'auth-blocked':[0,0],'no-conflict':[0,0],'idb-conflict':[1,0],quota:[2,1],'zero-candidates':[1,0],'one-candidate':[1,0],'time-only':[1,0],'duplicate-uid':[1,0],'duplicate-logical':[1,0],'fingerprint-collision':[1,0]}[mode];
   assert.deepEqual([reads,confirmations],expected);
   if(['zero-candidates','one-candidate','time-only','duplicate-uid','duplicate-logical','fingerprint-collision','human-edit','attachment-edit','nested-edit','pending-attachment'].includes(mode)){
    assert.deepEqual(dialogs,['alert']);
    assert.match(messages[0],/唯讀核對結果（未寫入）/);
    assert.match(messages[0],/嚴格復原證明：0 筆/);
    assert.doesNotMatch(messages[0],/fixture-A|fixture-B|https:\/\/|fixture original|fixture-user/);
    if(mode==='zero-candidates')assert.match(messages[0],/雙版本較新：0/);
    if(mode==='one-candidate')assert.match(messages[0],/雙版本較新：1/);
    if(mode==='time-only')assert.match(messages[0],/僅時間較新：1/);
    if(mode==='duplicate-uid'||mode==='duplicate-logical')assert.match(messages[0],/身分歧義：1/);
    if(mode==='fingerprint-collision')assert.match(messages[0],/雙版本較新：3/);
   }
  }
  console.log('PASS isolated Chromium recovery '+mode+' '+viewport.width+'x'+viewport.height+'; mock reads='+reads+'; primary writes='+result.writes.filter(x=>x==='primary').length+'; external requests=0');
 }finally{await context.close();}
}

// Cold startup diagnostic: serve the entire actual detail HTML and local assets
// in a fresh Chromium context. Instrument only the disposable served copy;
// no comparator result, authorization rule or application data is modified.
// Synthetic data only; every request is fulfilled or aborted, never continued.
async function coldDetailDiagnostic(browser,variant){
 const root=path.resolve(__dirname,'..'),origin='https://tasun-cold-fixture.invalid';
 const file='汐東收發文明細表.html',context=await browser.newContext({serviceWorkers:'block',viewport:{width:1280,height:800}});
 const input=Array.from({length:8},(_,i)=>({
  uid:'cold-fixture-'+i,pk:'cold-fixture-'+i,resourceKey:'official-documents',項次:String(i+1),文號:'COLD-QA-'+i,主旨:'synthetic document',專案:'汐東','收/發文':'收文',rev:1000,updatedAt:1000,deleted:false,
  '處理期限(日)\n(監造)':'14','來/發文\n日期':'2026-11-01','到期日期 (監造)':'2026-11-15','距今日天數 (監造)':'1天',
  備註:'',文件處理歷程:[{階段UID:'cold-stage-'+i,階段類型:'起始文件',階段序號:1,文號:'COLD-QA-'+i,主旨:'synthetic document',rev:1000,deleted:false}],展延歷程:[]
 }));
 if(variant==='legacy')for(let i=0;i<4;i++){delete input[i].備註;delete input[i].文件處理歷程[0].rev;}
 const target='function rOfficialReadOnlyProjectionAuthority(plan,candidate,localIntent,remote,raw,emptyLocalProven=false){';
 assert.equal(src.split(target).length,2,'projection authority anchor');
 // The diagnostic contains only counts and schema field names. Even though
 // all rows are invented, never output identifiers, values, URLs or headers.
 const probe=String.raw`
 try{
  const base=rOfficialExactDeltaRows(raw),cand=rOfficialExactDeltaRows(candidate),lookup=new Map(base.map(x=>[x.uid,x]));
  const known=new Set([...R706_BASE_FIELDS,...R706_SUPERVISOR_FIELDS,...R706_CONTRACTOR_FIELDS,"uid","pk","rev","updatedAt","deleted","resourceKey","dbName","tableId","文件處理歷程","展延歷程","監造回覆明細清單","階段UID","階段類型","階段序號","回覆明細UID","展延紀錄UID"]);
  const counts=new Map();let unknown=0,missingRows=0;
  const diff=(a,b,p=[],depth=0)=>{
   if(a===b)return;
   if(depth<12&&a&&b&&typeof a==="object"&&typeof b==="object"&&Array.isArray(a)===Array.isArray(b)){
    if(Array.isArray(a)){if(a.length!==b.length){const k=p.join("/")+"/length";counts.set(k,(counts.get(k)||0)+1);}for(let i=0;i<Math.min(a.length,b.length);i++)diff(a[i],b[i],p.concat("*"),depth+1);return;}
    for(const k of new Set([...Object.keys(a),...Object.keys(b)])){
     if(!known.has(k)){if(JSON.stringify(a[k])!==JSON.stringify(b[k]))unknown++;continue;}
     diff(a[k],b[k],p.concat(k),depth+1);
    }return;
   }
   const k=p.join("/")||"row";counts.set(k,(counts.get(k)||0)+1);
  };
  for(const x of cand){const y=lookup.get(x.uid);if(!y){missingRows++;continue;}if(!rOfficialSyncComputedProjectionEqual([x],[y],false))diff(x,y);}
  (window.__FIXTURE_COLD_PROFILES__||=[]).push({candidate:cand.length,baseline:base.length,localIntent:Array.isArray(localIntent)?localIntent.length:-1,emptyLocalProven,projection:plan?.reasons?.projection??null,merge:plan?.mergeCount??null,missingRows,unknown,fields:[...counts].sort()});
 }catch(_){window.__FIXTURE_COLD_PROBE_ERROR__=true;}
 `;
 const html=src.replace(target,target+'\n'+probe);
 let reads=0,merges=0,optionMerges=0,otherMerges=0;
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
    if(key==='official-documents')reads++;
    const data={ok:true,resourceKey:key,rows:key==='official-documents'?input:[],officialDocumentItemNumbers:true,officialDocumentAttachmentEnabled:true,officialDocumentAttachmentProtected:true,officialDocumentAttachmentWriteHold:false};
    return route.fulfill({status:200,headers:cors,contentType:'application/json',body:JSON.stringify(data)});
   }
   if(apiHost&&u.pathname==='/api/tasun/merge'){
    let key;try{key=JSON.parse(req.postData()||'{}').resourceKey;}catch(_){}
    if(key==='official-documents')merges++;else if(key==='official-documents-dropdown-options')optionMerges++;else otherMerges++;
   }
   return route.abort();
  });
  const page=await context.newPage();page.on('pageerror',()=>errors.push('pageerror'));page.on('dialog',d=>d.dismiss());
  const build=src.match(/"BUILD":"([^"]+)"/)?.[1];assert.ok(build);
  await page.goto(origin+'/'+encodeURIComponent(file)+'?v='+encodeURIComponent(build)+'&_from=xidong-doc-manager',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>{
   const s=window.__TASUN_R774_DATASET_ROUNDTRIP_STATE__,d=window.__TASUN_OFFICIAL_DOCS_R792_SYNC_DIAGNOSTICS__||[];
   return s&&!s.pending&&d.some(x=>x.stage==='r865-read-only-fast-path'||x.stage==='r865-read-only-projection-proof'||x.stage==='r865-roundtrips-exhausted'||x.stage==='official-delta-scope-blocked');
  },null,{timeout:60000}).catch(()=>{});
  const result=await page.evaluate(()=>{
   const s=window.__TASUN_R774_DATASET_ROUNDTRIP_STATE__||{},d=window.__TASUN_OFFICIAL_DOCS_R792_SYNC_DIAGNOSTICS__||[],l=window.__TASUN_OFFICIAL_DOCS_R774_KNOWN_LOCAL_UNION__||{};
   return {emptyStart:window.__FIXTURE_EMPTY_START__===true,initialRows:l.rows??null,verified:s.verified??null,pending:s.pending??null,local:s.localActive??null,cloud:s.remoteActive??null,transport:s.transportCount??null,stages:d.map(x=>x.stage),rejects:d.filter(x=>x.stage==='r865-read-only-projection-rejected').map(x=>x.reason),profiles:window.__FIXTURE_COLD_PROFILES__||[],probeError:!!window.__FIXTURE_COLD_PROBE_ERROR__};
  });
  console.log('COLD_START_DIAGNOSTIC '+JSON.stringify({variant,...result,reads,blockedDetailMerges:merges,blockedOptionMerges:optionMerges,blockedOtherMerges:otherMerges,pageErrors:errors.length,realNetworkRequests:0}));
  assert.equal(result.emptyStart,true,'fixture start must be empty');
  assert.ok(reads>0,'full page must perform mock read');
  assert.ok(result.stages.includes('read-selected'),'full page must select authoritative read');
  assert.ok(result.stages.some(x=>['r865-read-only-fast-path','r865-read-only-projection-proof','r865-roundtrips-exhausted','official-delta-scope-blocked'].includes(x)),'must reach sync decision');
  assert.equal(result.probeError,false,'diagnostic probe must run safely');
  assert.equal(merges,0,'cold startup must not attempt document writes');
  if(result.rejects.includes('candidate-mismatch'))assert.ok(result.profiles.length,'candidate mismatch requires actual field profile');
 }finally{await context.close();}
}

(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  for(const mode of ['success','cancel','changed-cloud','human-edit','attachment-edit','nested-edit','pending-attachment','mirror','mutation','read-role','denied-edit','auth-blocked','no-conflict','idb-conflict','quota','zero-candidates','one-candidate','time-only','duplicate-uid','duplicate-logical','fingerprint-collision','extra-candidate'])await run(browser,mode,{width:1280,height:800});
  await run(browser,'success',{width:390,height:844});
  for(const variant of ['standard','legacy'])await coldDetailDiagnostic(browser,variant);
 }finally{await browser.close();}
})().catch(error=>{console.error('Isolated recovery Chromium fixture failed:',error.message);process.exitCode=1;});

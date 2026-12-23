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
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  for(const mode of ['success','cancel','changed-cloud','human-edit','attachment-edit','nested-edit','pending-attachment','mirror','mutation','read-role','denied-edit','auth-blocked','no-conflict','idb-conflict','quota','zero-candidates','one-candidate','time-only','duplicate-uid','duplicate-logical','fingerprint-collision','extra-candidate'])await run(browser,mode,{width:1280,height:800});
  await run(browser,'success',{width:390,height:844});
 }finally{await browser.close();}
})().catch(error=>{console.error('Isolated recovery Chromium fixture failed:',error.message);process.exitCode=1;});

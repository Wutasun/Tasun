'use strict';
// A7-17: only new independent-main compatibility coverage. Actual page,
// actual Worker hydration helpers, disposable contexts; all network mocked
// or aborted, no real account, API, database, or pending mutation.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),file='汐東收發文明細表.html';
const src=fs.readFileSync(path.join(root,file),'utf8');
const worker=fs.readFileSync(path.join(root,'tasun-api/worker_tasun.js'),'utf8');
const cut=(a,b)=>{const i=worker.indexOf(a),j=worker.indexOf(b,i);assert.ok(i>=0&&j>i);return worker.slice(i,j);};
const hydrateAndDedupe=new Function(cut('function norm(v) {','\nfunction decodeHeaderValue(')+'\n'+cut('function dedupeHydratedRows(','\nasync function getUser(')+'\nreturn rows=>dedupeHydratedRows(rows.map(hydrateRow));')();
const origin='https://tasun-a717-fixture.invalid',markerKey='tasun_official_documents_local_mutation_r1089_v1',marker='fictional-ambiguous-pending';
const readPoint=',first=await r1078InitialCloudRead(runId,deadlineAt);r792AssertRun(runId,deadlineAt);';
const optionPoint='let r715OptionSyncPromise=null;';
for(const point of [readPoint,optionPoint])assert.equal(src.split(point).length,2);
const observeRead=';window.__A717_INPUTS__??=[];window.__A717_INPUTS__.push({localRaw:localRaw.length,localPreview:localPreview.length,mutation:!!r1092ReadLocalMutation(),journal:rOfficialSyncSubsetJournalHold(),unsaved:!!unsaved,testGenerated:!!testGenerated});const first=await r1078InitialCloudRead(runId,deadlineAt);r792AssertRun(runId,deadlineAt);';
const observeOption=optionPoint+'window.__A717_OPTION_PENDING__=()=>!!r715OptionSyncPromise;window.__A717_ROWS__=()=>JSON.parse(JSON.stringify(rows));';
const html=src.replace(readPoint,observeRead).replace(optionPoint,observeOption);
const primaryKeys=['tasun_official_documents_rows_v1','tasun_official_documents_rows_cache_v1','tasun_official_documents_cloud_rows_v1','tasun_official_documents_local_rows_v1'];
async function run(browser,mode){
 const context=await browser.newContext({serviceWorkers:'block',viewport:{width:1280,height:800}});
 const input=Array.from({length:8},(_,i)=>({uid:'cold-fixture-'+i,pk:'cold-fixture-'+i,resourceKey:'official-documents',項次:String(i+1),文號:'COLD-QA-'+i,主旨:'synthetic document',專案:'汐東','收/發文':'收文',rev:1000,updatedAt:1000,deleted:false,
 '處理期限(日)\n(監造)':'14','來/發文\n日期':'2026-11-01','到期日期 (監造)':'2026-11-15','距今日天數 (監造)':'1天',備註:'',
 文件處理歷程:[{階段UID:'cold-stage-'+i,階段類型:'起始文件',階段序號:1,文號:'COLD-QA-'+i,主旨:'synthetic document',rev:1000,deleted:false}],展延歷程:[]}));
 input[0].文件處理歷程[0].deleted='false';
 input[0].文件處理歷程.push({階段UID:'cold-stage-extra',階段類型:'監造回覆',階段序號:2,文號:'COLD-QA-REPLY',主旨:'synthetic reply',rev:1000,updatedAt:1000,deleted:true});
 const workerRows=hydrateAndDedupe(input.map(row=>({resourceKey:'official-documents',uid:row.uid,data:JSON.stringify(row),updatedAt:row.updatedAt,rev:row.rev,deleted:0})));
 assert.equal(workerRows.length,8);const rawBefore=JSON.stringify(workerRows);
 let reads=0,optionReads=0,optionCompleted=0,documentMerges=0,optionMerges=0,otherMerges=0,otherWrites=0,gateTimedOut=false,pageErrors=0,page,result=null,unsafeResolve,verdict='UNVERIFIED';
 const firstUnsafe=new Promise(resolve=>{unsafeResolve=resolve;});
 try{
  await context.addInitScript(({file,mode,markerKey,marker})=>{
   if(location.origin!=='https://tasun-a717-fixture.invalid')return;
   const user='cold-fixture-user',at=Date.now(),session=JSON.stringify({user,username:user,role:'write',at,token:'fictional-cold-fixture-token'});
   sessionStorage.setItem('tasunCurrentUser_v1',session);sessionStorage.setItem('tasunIndexLoginVerifiedAt_v1',String(at));
   sessionStorage.setItem('tasunIndexLoginVerifiedUser_v1',user);sessionStorage.setItem('tasunIndexSessionAuthed_v2','1');
   sessionStorage.setItem('tasun_direct_open_verified_r710::'+file,JSON.stringify({ok:true,user,at}));
   if(mode==='ambiguous-pending'){sessionStorage.setItem(markerKey,marker);localStorage.setItem(markerKey,marker);}
  },{file,mode,markerKey,marker});
  await context.routeWebSocket('**/*',ws=>ws.close());
  await context.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url()),method=req.method();
   const cors={'access-control-allow-origin':origin,'access-control-allow-credentials':'true','access-control-allow-methods':'POST, GET, OPTIONS','access-control-allow-headers':req.headers()['access-control-request-headers']||'content-type, authorization'};
   if(u.origin===origin&&method==='GET'){
    const name=decodeURIComponent(u.pathname.slice(1));
    if(name===file||name===file.replace(/\.html$/,''))return route.fulfill({contentType:'text/html; charset=utf-8',body:html});
    if(!name.includes('..')&&!name.includes('\\')&&/\.(js|json|css)$/i.test(name)){const full=path.resolve(root,name);if(full.startsWith(root+path.sep)&&fs.existsSync(full)&&fs.statSync(full).isFile())return route.fulfill({path:full});}
   }
   const api=u.hostname==='tasun-worker.wutasun.workers.dev'||u.hostname==='tasun-worker-staging.wutasun.workers.dev'||u.origin===origin;
   if(api&&method==='OPTIONS'&&u.pathname.startsWith('/api/'))return route.fulfill({status:204,headers:cors,body:''});
   if(api&&method==='POST'&&u.pathname==='/api/tasun/read'){
    let key;try{key=JSON.parse(req.postData()||'{}').resourceKey;}catch(_){}
    if(key==='official-documents'){reads++;if(reads===1){try{await page.waitForFunction(()=>window.__A717_INPUTS__?.length>0,null,{timeout:8000});}catch(_){gateTimedOut=true;return route.abort();}}}
    if(key==='official-documents-dropdown-options'){optionReads++;await new Promise(resolve=>setTimeout(resolve,250));optionCompleted++;}
    return route.fulfill({status:200,headers:cors,contentType:'application/json',body:JSON.stringify({ok:true,resourceKey:key,rows:key==='official-documents'?workerRows:[],officialDocumentItemNumbers:true,officialDocumentAttachmentEnabled:true,officialDocumentAttachmentProtected:true,officialDocumentAttachmentWriteHold:false})});
   }
   if(api&&u.pathname==='/api/tasun/merge'){
    let key;try{key=JSON.parse(req.postData()||'{}').resourceKey;}catch(_){}
    if(key==='official-documents')documentMerges++;else if(key==='official-documents-dropdown-options')optionMerges++;else otherMerges++;
    unsafeResolve('MERGE_BLOCKED');return route.abort();
   }
   if(!['GET','HEAD','OPTIONS'].includes(method)){otherWrites++;unsafeResolve('OTHER_WRITE_BLOCKED');}
   return route.abort();
  });
  page=await context.newPage();page.on('pageerror',()=>{pageErrors++;});page.on('dialog',d=>d.dismiss());
  const build=src.match(/"BUILD":"([^"]+)"/)?.[1];assert.ok(build);
  await page.goto(origin+'/'+encodeURIComponent(file)+'?v='+encodeURIComponent(build)+'&_from=xidong-doc-manager',{waitUntil:'domcontentloaded'});
  const terminal=(async()=>{
   await page.waitForFunction(()=>{const s=window.__TASUN_R774_DATASET_ROUNDTRIP_STATE__,d=window.__TASUN_OFFICIAL_DOCS_R792_SYNC_DIAGNOSTICS__||[];return window.__A717_INPUTS__?.length&&s?.pending===false&&d.some(x=>['r865-read-only-fast-path','r865-roundtrips-exhausted','official-delta-scope-blocked','r865-protocol-roundtrip'].includes(x.stage));},null,{timeout:60000});
   await page.waitForFunction(()=>window.__A717_OPTION_PENDING__?.()===false&&!!window.__TASUN_R880_OPTION_SYNC_DIAGNOSTIC__,null,{timeout:12000});
   return 'TERMINAL';
  })();
  verdict=await Promise.race([terminal,firstUnsafe]);
  if(verdict==='TERMINAL'){
   result=await page.evaluate(({primaryKeys,markerKey,marker})=>{
    const s=window.__TASUN_R774_DATASET_ROUNDTRIP_STATE__||{},r=window.__A717_ROWS__?.()||[],row=r.find(x=>x.uid==='cold-fixture-0'),stages=row?.文件處理歷程||[];
    return {verified:s.verified??null,pending:s.pending??null,rows:r.length,initial:window.__A717_INPUTS__?.[0],stage:{active:stages.find(x=>x.階段UID==='cold-stage-0')?.deleted,tombstone:stages.find(x=>x.階段UID==='cold-stage-extra')?.deleted},markerRetained:[sessionStorage,localStorage].every(x=>x.getItem(markerKey)===marker),primaryRows:[sessionStorage,localStorage].map(x=>primaryKeys.reduce((n,k)=>n+JSON.parse(x.getItem(k)||'[]').length,0)),optionSettled:window.__A717_OPTION_PENDING__?.()===false,optionOk:window.__TASUN_R880_OPTION_SYNC_DIAGNOSTIC__?.ok===true};
   },{primaryKeys,markerKey,marker});
  }
 }finally{
  await context.close();
  console.log('A717_BROWSER '+JSON.stringify({mode,verdict,result,reads,optionReads,optionCompleted,documentMerges,optionMerges,otherMerges,otherWrites,gateTimedOut,pageErrors,rawPreserved:JSON.stringify(workerRows)===rawBefore,realNetwork:0}));
  assert.equal(documentMerges,0,'unintended document merge: independent-main blocker');
  assert.equal(optionMerges,0,'unintended option merge');
  assert.equal(otherMerges,0,'unexpected resource merge');assert.equal(otherWrites,0,'unexpected non-read request');
 }
 assert.equal(verdict,'TERMINAL');assert.ok(reads>0);assert.equal(gateTimedOut,false);assert.equal(pageErrors,0);
 assert.equal(JSON.stringify(workerRows),rawBefore);assert.ok(optionReads>0);assert.equal(optionReads,optionCompleted);
 assert.equal(result.initial.localRaw,0);assert.equal(result.initial.localPreview,0);assert.equal(result.initial.testGenerated,false);assert.equal(result.optionSettled,true);assert.equal(result.optionOk,true);
 if(mode==='ambiguous-pending')assert.equal(result.markerRetained,true,'unconfirmed marker must not be cleared');
 // Confirm the known false/tombstone stage survives the actual document
 // controller's local state, whether it retains raw false text or boolean.
 assert.equal(result.rows,8);assert.ok(result.stage.active===false||result.stage.active==='false','active stage retained');assert.equal(result.stage.tombstone,true,'true tombstone retained');
}
(async()=>{const browser=await chromium.launch({headless:true});try{await run(browser,'cold');await run(browser,'ambiguous-pending');}finally{await browser.close();}})().catch(e=>{console.error('A717_BROWSER_HOLD '+e.message);process.exitCode=1;});

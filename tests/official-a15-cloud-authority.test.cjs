'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const pages=['汐東收發文明細表.html','汐東收發文登錄表.html'];
for(const page of pages){
 const src=fs.readFileSync(path.join(__dirname,'..',page),'utf8');
 test(page+' A15 cache-only authority must have explicit zero-write gate',()=>{
  assert.match(src,/function rA15AllowBusinessMerge\(/);
  const start=src.indexOf('function rA15AllowBusinessMerge('),end=src.indexOf('\n}',start);
  assert.ok(start>=0&&end>start);
  const gate=new Function(src.slice(start,end+2)+';return rA15AllowBusinessMerge;')();
  for(const n of [0,32,179,183,184]){
   assert.equal(gate({explicitMutation:false,localCount:32,remoteCount:n}),false);
   assert.equal(gate({explicitMutation:false,localCount:0,remoteCount:n}),false);
  }
  assert.equal(gate({explicitMutation:true}),true);
  assert.equal(gate({explicitMutation:true,pendingUnknown:true}),false);
  assert.equal(gate({explicitMutation:true,unsaved:true}),false);
 });
}

test('A15 production controllers gate merge branches, register passive read selects cloud or holds before persistence',()=>{const d=fs.readFileSync(path.join(__dirname,'..',pages[0]),'utf8'),r=fs.readFileSync(path.join(__dirname,'..',pages[1]),'utf8');assert.match(d,/if\(canWrite\(\)&&!selected&&rA15AllowBusinessMerge\(/);assert.match(r,/if\(a15Allow&&canWrite\(\)&&!selected\)/);assert.match(r,/cloudCoversLocal=!a15Allow\|\|/);assert.ok(r.indexOf('a15-readonly-hold')<r.indexOf('rows=expected.slice();persistRowsToLocal'));});

test('A15 partial cache proof requires same identity, item, protected data and strictly newer cloud version for subject differences',()=>{
 const src=fs.readFileSync(path.join(__dirname,'..',pages[0]),'utf8');
 const start=src.indexOf('function rA15ProvePartialCloudCache('),end=src.indexOf('function rA15RawLocalStamp(',start);
 assert.ok(start>=0&&end>start);
 const canonical=v=>JSON.stringify((function sort(x){return Array.isArray(x)?x.map(sort):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,sort(x[k])])):x;})(v));
 const exact=rows=>{if(!Array.isArray(rows)||new Set(rows.map(r=>r.uid)).size!==rows.length||new Set(rows.map(r=>r.文號)).size!==rows.length)throw Error('ambiguous');return structuredClone(rows);};
 const f=new Function('rOfficialExactDeltaRows','rOfficialRecoveryStable','rOfficialItemNumber','rOfficialItemText','r865PureWorkerLogicalKey','r774Boolean','rOfficialDuplicateReplayAttachmentSafe','rOfficialSyncComputedProjectionEqual','r792PrepareSyncRows','ensureRow','RESOURCE_KEY',src.slice(start,end)+';return {prove:rA15ProvePartialCloudCache,same:rA15SameRawGeneration};')(exact,canonical,r=>Number(r.項次),r=>String(r.項次),r=>r.文號,Boolean,(a,b)=>canonical(a.附件)===canonical(b.附件),(a,b)=>canonical(a)===canonical(b),x=>x,x=>({...x,viewOnly:'computed'}),'official-documents');
 const row=(uid,n)=>({uid,pk:uid,resourceKey:'official-documents',文號:uid,項次:String(n),主旨:'new',rev:10,updatedAt:10,deleted:false,附件:'fictional-link',文件處理歷程:[{uid:'h',主旨:'retained'}]});
 const cloud=[row('u1',1),row('u2',2)],old={...cloud[0],主旨:'old',rev:9,updatedAt:9};
 assert.equal(f.prove([old],cloud),true);
 assert.equal(f.prove([old,cloud[1]],cloud),true);
 assert.equal(f.prove([{...old,附件:'other'},cloud[1]],cloud),false);
 assert.equal(f.prove([cloud[0]],cloud),true);
 assert.equal(f.prove([{...old,viewOnly:'computed'}],cloud),true);
 assert.equal(f.prove([{...old,viewOnly:'edited'}],cloud),false);
 for(const altered of [{...old,附件:'other'},{...old,文件處理歷程:[]},{...old,rev:10},{...old,updatedAt:11},{...old,項次:'9'},{...old,uid:'missing'},{...old,deleted:true},{...old,resourceKey:'other'},{...cloud[0],主旨:'conflict'}])assert.equal(f.prove([altered],cloud),false);
 assert.equal(f.prove([old],[cloud[0],{...cloud[1],項次:'1'}]),false);
 assert.equal(f.same(cloud,[cloud[1],cloud[0]]),true);
 assert.equal(f.same(cloud,[cloud[0],{...cloud[1],rev:11}]),false);
 assert.equal(f.same(cloud,[cloud[0],cloud[0]]),false);
});

test('A15 raw local guard is stable and detects changes in every unnormalized mirror and memory',()=>{
 const src=fs.readFileSync(path.join(__dirname,'..',pages[0]),'utf8');
 const start=src.indexOf('function rA15RawLocalStamp('),end=src.indexOf('async function authoritySyncCoreR710(',start);
 assert.ok(start>=0&&end>start);
 const stamp=new Function('rOfficialRecoveryStable',src.slice(start,end)+';return rA15RawLocalStamp;')(JSON.stringify);
 const m=[{uid:'u1',rev:1,文件處理歷程:[{主旨:'raw'}]}],a=new Map([['p','[{"uid":"u1"}]']]),b=new Map(),stores=[a,b].map(store=>({getItem:key=>store.get(key)??null})),keys=['p','mirror'];
 const before=JSON.stringify(m),first=stamp(m,stores,keys);
 assert.equal(stamp(m,stores,keys),first);assert.equal(JSON.stringify(m),before);
 b.set('mirror','[]');assert.notEqual(stamp(m,stores,keys),first);b.delete('mirror');
 a.set('p','[{"uid":"u2"}]');assert.notEqual(stamp(m,stores,keys),first);a.set('p','[{"uid":"u1"}]');
 m[0].文件處理歷程[0].主旨='changed';assert.notEqual(stamp(m,stores,keys),first);
 assert.match(src,/const localStamp=\(\)=>rA15RawLocalStamp\(rows,\[localStorage,sessionStorage\],LOCAL_MIRROR_KEYS\)/);
 assert.match(src,/r835CollapseKnownLocalRows\(JSON\.parse\(JSON\.stringify\(localRaw\)\)/);
});

 test('A15 register ordinary edit uses existing modal close handler after local save',()=>{const src=fs.readFileSync(path.join(__dirname,'..',pages[1]),'utf8');assert.match(src,/function closeEdit\(\)/);assert.match(src,/saveLocal\(\);closeEdit\(\);renderAll\(\);const ok=await authoritySync\("r706-base-edit"\);toast\(ok\?[^;]+\);return ok===true;/);});

test('A16 register raw patch preserves unknown original fields and untouched projected defaults',()=>{
 const src=fs.readFileSync(path.join(__dirname,'..',pages[1]),'utf8');
 const start=src.indexOf('function rA16RegisterApplyChanges('),end=src.indexOf('function rA16RegisterArm(',start);assert.ok(start>=0&&end>start);
 const stable=v=>JSON.stringify((function sort(x){return Array.isArray(x)?x.map(sort):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,sort(x[k])])):x;})(v));
 const apply=new Function('rA15RegisterStable','rA16RegisterClone',src.slice(start,end)+';return rA16RegisterApplyChanges;')(stable,structuredClone);
 const raw={uid:'u1',pk:'u1',項次:'7',主旨:'old',rev:10,updatedAt:10,deleted:false,unknown:'retain',文號__url:'https://fixture.invalid/file',文件處理歷程:[{階段UID:'s1',主旨:'old',deleted:false,unknown:'stage-retain'}],展延歷程:[{uid:'e1',rev:2,deleted:true}]};
 const before={...structuredClone(raw),computedDefault:'',文件處理歷程:[{...raw.文件處理歷程[0],viewDefault:''}]};
 const after=structuredClone(before);after.主旨='new';after.rev=11;after.updatedAt=11;after.文件處理歷程[0].主旨='new';delete after.unknown;
 const result=apply(raw,before,after);
 assert.deepEqual(result,{...raw,主旨:'new',rev:11,updatedAt:11,文件處理歷程:[{...raw.文件處理歷程[0],主旨:'new'}]});
 assert.throws(()=>apply(raw,before,{...after,文件處理歷程:[]}),/A16_HISTORY_SCOPE/);
 assert.equal(raw.主旨,'old');assert.equal(raw.文件處理歷程[0].主旨,'old');
 assert.match(src,/if\(rA16RegisterReasons\.has\(why\)\)return await rA16RegisterRoundTrip/);
 assert.match(src,/if\(!rA15RegisterSameRaw\(intent\.raw,baseline\)\)return hold\("original-generation-changed"\)/);
 assert.match(src,/await cloudMerge\(\[intent\.target\],\{deadlineAt,runId,rawWorkerConfirmation:true,a16SingleMutation:true\}\)/);
 assert.match(src,/if\(!rA15RegisterSameRaw\(expected,actual\)\)return hold\("readback-difference"\)/);
});

test('A17 mismatched or pending receipt cannot confirm either page',()=>{
 for(const [index,page] of pages.entries()){
  const src=fs.readFileSync(path.join(__dirname,'..',page),'utf8'),name=index===0?'r1092ReusableVerifiedReceipt':'r1090ReusableVerifiedReceipt',read=index===0?'r1092ReadLocalMutation':'r1089ReadLocalMutation',key=index===0?'R1092_LOCAL_MUTATION_KEY':'R1089_LOCAL_MUTATION_KEY';
  const start=src.indexOf('function '+name+'('),end=src.indexOf('\n}',start);assert.ok(start>=0&&end>start);
  let receipt={at:100,build:'fixture',rows:1,remoteRows:1},pending=null;
  const store={getItem:()=>pending};
  const get=new Function('getR519ExternalCloudConfirmed',read,'rows','BUILD','r865PureWorkerDigest','window','sessionStorage','localStorage',key,src.slice(start,end+2)+';return '+name+';')(()=>receipt,()=>null,[{uid:'u1',deleted:false}], 'fixture',()=> 'digest',{},store,store,'marker');
  assert.ok(get(),'matching receipt accepted');
  for(const r of [{rows:999,remoteRows:999},{rows:1,remoteRows:999},{rows:0,remoteRows:0},{rows:undefined,remoteRows:undefined}]){receipt={at:100,build:'fixture',...r};assert.equal(get(),null);}
  receipt={at:100,build:'fixture',rows:1,remoteRows:1};pending='malformed';assert.equal(get(),null);
 }
});

function a19StartupPersistFixture(src,mode){
 const cut=(a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i);if(i<0||j<=i)throw Error(a);return src.slice(i,j);};
 const code=cut('function rOfficialRecoveryStable(','function rOfficialRecoveryPlanRow(')+cut('function rA15RawLocalStamp(','// A16 ordinary edit/delete')+cut('function r710SchedulePersist(','function r710ScheduleStatistics(')+cut('function r915PersistSharedPrimaryRows(','let r1058DetailIdbReconcileScheduled')+cut('function persistRowsToLocal(','function r710StorageHasKey(')+cut('function rOfficialPendingStop(','function rOfficialMirrorRows(')+cut('function rOfficialMutationSnapshot(','function rOfficialSyncExactCloudSubset(')+cut('function rOfficialSyncSubsetJournalHold(','function rOfficialSyncSameProjection(');
 return new Function('mode',code+`
 const LOCAL_KEY="primary",LOCAL_MIRROR_KEYS=["primary","mirror"],PAGE_FILE="fixture",PAGE_KEY="detail",RESOURCE_KEY="official-documents",BUILD="fixture";
 const R1092_LOCAL_MUTATION_KEY="marker",R859_DUPLICATE_JOURNAL_KEY="duplicate-journal";
 const rows=[{uid:"fixture-1",pk:"fixture-1",rev:1,updatedAt:1,deleted:false,主旨:"unchanged",附件:"fixture-link",文件處理歷程:[{uid:"stage-1",rev:1}]}];
 const fakeStore=()=>{const data=new Map();return {get length(){return data.size;},key:i=>Array.from(data.keys())[i]??null,getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)}};
 const localStorage=fakeStore(),sessionStorage=fakeStore(),window={};
 let r710DeferredPersistScheduled=false,r710CloudOpenStarted=false,active=false,unsaved=false,job=null;
 const r862SyncCurrentlyPending=()=>active,dedupe=x=>x,parseCloudRows=x=>x,safeJson=(x,f)=>{try{return JSON.parse(x)}catch{return f}},rOfficialMutationScope=x=>x&&x.uid?x:null,r710AfterPaint=f=>f(),r710Idle=f=>{job=f};
 sessionStorage.setItem("primary",JSON.stringify(rows,null,2));localStorage.setItem("mirror",JSON.stringify(rows));
 r710SchedulePersist("fixture-startup");
 // The competing event occurs after the callback is queued but before it runs.
 if(mode==="active")active=true;
 if(mode==="open-owned")r710CloudOpenStarted=true;
 if(mode==="dirty")unsaved=true;
 if(mode==="auth")window.__TASUN_AUTH_BLOCKED__=true;
 if(mode==="preview")window.__TASUN_A5_PREVIEW_ACTIVE__=true;
 if(mode==="marker")localStorage.setItem("marker",JSON.stringify({uid:"fixture-1"}));
 if(mode==="malformed")localStorage.setItem("marker","invalid");
 if(mode==="unstored")window.__TASUN_DETAIL_UNSTORED_MUTATION__={uid:"fixture-1"};
 if(mode==="attachment")sessionStorage.setItem("tasun:official-documents:attachment-journal:v1:fixture","keep");
 if(mode==="duplicate")localStorage.setItem("duplicate-journal","keep");
 if(mode==="cloud-authority")window.__TASUN_R887_CLOUD_SNAPSHOT_MEMORY_AUTHORITY__=true;
 const stamp=()=>rA15RawLocalStamp(rows,[localStorage,sessionStorage],LOCAL_MIRROR_KEYS);
 const snapshot=()=>[localStorage,sessionStorage].map(s=>Array.from({length:s.length},(_,i)=>{const k=s.key(i);return [k,s.getItem(k)]}));
 const before=stamp(),storageBefore=JSON.stringify(snapshot()),memoryBefore=JSON.stringify(rows);
 job();
 const after=stamp(),sameStorage=storageBefore===JSON.stringify(snapshot()),sameMemory=memoryBefore===JSON.stringify(rows);
 // Real field, attachment, history, UID, revision and mirror changes still
 // must be detected by the original raw guard, not treated as cosmetic.
 const changes=[];
 for(const [k,v] of [["主旨","edited"],["uid","other"],["rev",2],["附件","other-link"],["文件處理歷程",[]]]){
  const prev=rows[0][k];rows[0][k]=v;changes.push(stamp()!==after);rows[0][k]=prev;
 }
 localStorage.setItem("mirror","external-drift");changes.push(stamp()!==after);
 return {guardWouldHold:before!==after,sameStorage,sameMemory,reason:window.__TASUN_A19_STARTUP_CACHE_PERSIST_SKIPPED__?.reason??null,actualPersist:window.__TASUN_R710_PRIMARY_WRITE_AFTER_FIRST_PAINT__===true,scheduled:r710DeferredPersistScheduled||window.__TASUN_R710_PRIMARY_WRITE_SCHEDULED__,driftDetected:changes.every(Boolean)};
 `)(mode);
}
test('A19-1 delayed startup persistence cannot disturb active or cloud-owned generation and never clears held storage',()=>{
 const src=fs.readFileSync(path.join(__dirname,'..',pages[0]),'utf8');
 for(const mode of ['active','open-owned','dirty','auth','preview','marker','malformed','unstored','attachment','duplicate','cloud-authority','normal']){
  const r=a19StartupPersistFixture(src,mode);
  assert.equal(r.sameMemory,true,mode);assert.equal(r.scheduled,false,mode);
  assert.equal(r.driftDetected,true,mode+' original guard must still detect external changes');
  if(mode==='normal'){assert.equal(r.guardWouldHold,true);assert.equal(r.actualPersist,true);}
  else {assert.equal(r.guardWouldHold,false,mode);assert.equal(r.sameStorage,true,mode);}
  if(mode==='active'||mode==='open-owned')assert.equal(r.reason,'cloud-generation-owned');
  if(mode==='malformed'||mode==='unstored')assert.equal(r.reason,'local-state-unproven');
 }
 assert.match(src,/if\(stamp!==localStamp\(\)\)fail\("local-stamp-changed"\)/);
 assert.match(src,/a15-initial-read-returned[^\n]+guard\(\)/);
});

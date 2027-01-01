'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'..','汐東收發文明細表.html'),'utf8');
const start=source.indexOf('function rOfficialSyncExactCloudSubset('),end=source.indexOf('function rOfficialSyncSubsetJournalHold(',start);
assert.ok(start>=0&&end>start);
const stableStart=source.indexOf('function rOfficialRecoveryStable('),stableEnd=source.indexOf('function rOfficialRecoveryPlanRow(',stableStart);
assert.ok(stableStart>=0&&stableEnd>stableStart);
const proof=new Function('r865PureWorkerLogicalKey','r835MetadataEquivalent','r774Boolean',source.slice(stableStart,stableEnd)+source.slice(start,end)+'return rOfficialSyncExactCloudSubset;')(x=>String(x.文號).toLowerCase(),(a,b)=>a.uid===b.uid&&a.rev===b.rev&&a.updatedAt===b.updatedAt,Boolean);
const cloud=Array.from({length:7},(_,i)=>({uid:'fictional-'+i,文號:'QA-'+i,rev:10,updatedAt:10,deleted:false,項次:i+1,主旨:'fictional'}));
test('partial preview: exact existing one of seven is covered',()=>assert.equal(proof([{...cloud[0]}],cloud,false),true));
test('pending mutation cannot use subset proof',()=>assert.equal(proof([cloud[0]],cloud,true),false));
test('changed item is not covered',()=>assert.equal(proof([{...cloud[0],項次:7}],cloud,false),false));
test('changed business fields are not covered',()=>assert.equal(proof([{...cloud[0],主旨:'edit'}],cloud,false),false));
test('duplicate cloud UID is not covered',()=>assert.equal(proof([cloud[0]],[...cloud,cloud[0]],false),false));
test('partial preview is not a complete persisted generation',()=>assert.equal(proof([cloud[0]],cloud,false,true),false));
test('complete exact generation is covered',()=>assert.equal(proof(cloud,cloud,false,true),true));
test('changed revision is not covered',()=>assert.equal(proof([{...cloud[0],rev:11}],cloud,false),false));
test('changed attachment or tombstone is not covered',()=>{assert.equal(proof([{...cloud[0],附件:'fictional-attachment'}],cloud,false),false);assert.equal(proof([{...cloud[0],deleted:true}],cloud,false),false);});
test('duplicate logical key or local UID is not covered',()=>{assert.equal(proof([cloud[0]],[...cloud,{...cloud[0],uid:'other'}],false),false);assert.equal(proof([cloud[0],cloud[0]],cloud,false),false);});

const full=Array.from({length:183},(_,i)=>({...cloud[0],uid:'u'+i,文號:'D'+i,項次:i+1,附件:'fixture',歷程:[{rev:2}],deleted:i===50}));
const preview=full.slice(0,51);
const legacy={reason:'detail-save-local',uid:'',rows:50,at:10,mutationRevision:10,resourceKey:'docs',pageKey:'detail'};
function recover(local=preview,second=full,marker=legacy,hold=false){
 const code=source.slice(source.indexOf('function rOfficialMutationScope('),source.indexOf('function rOfficialSyncExactCloudSubset('));
 return new Function('RESOURCE_KEY','PAGE_KEY','rOfficialSyncSubsetJournalHold','r774Boolean','r865PureWorkerLogicalKey','rOfficialItemNumber',source.slice(stableStart,stableEnd)+code+'return rOfficialPendingConfirmed;')('docs','detail',()=>hold,Boolean,x=>x.文號,x=>x.項次)(marker,local,[...local,...local],full,second);
}
test('51/183 legacy dataset requires two complete identical reads',()=>{
 assert.equal(recover(),true);
 assert.equal(recover(preview,full.slice(1)),false);
 assert.equal(recover(preview,full,legacy,true),false);
 for(const patch of [{uid:'unknown'},{scope:'row'},{reason:'unknown'},{rows:51},{pageKey:'elsewhere'},{uid:'u0',pk:'u1'}])assert.equal(recover(preview,full,{...legacy,...patch}),false);
 assert.equal(recover(preview,full,{...legacy,uid:'u0'}),true);
});
test('pending proof rejects local drift and changes outside preview',()=>{
 for(const patch of [{rev:11},{updatedAt:12},{附件:''},{歷程:[]},{項次:999},{deleted:true},{uid:'other'}]){
  assert.equal(recover([{...preview[0],...patch},...preview.slice(1)]),false);
  assert.equal(recover(preview,[...full.slice(0,-1),{...full.at(-1),...patch}]),false);
 }
});
test('no speculative or failed generation persistence',()=>{
 const core=source.slice(source.indexOf('async function authoritySyncCoreR710('));
 assert.doesNotMatch(core.slice(0,core.indexOf('if(!finalCheck.verified)')),/saveLocal\(|r837PersistCanonicalLocalGeneration\(/);
});

// Exercise the actual sync controller with isolated storage and transport.
const vm=require('node:vm');
const cut=(a,b)=>{
 const from=source.indexOf(a),to=source.indexOf(b,from);
 assert.ok(from>=0&&to>from,'missing page code: '+a);
 return source.slice(from,to);
};
async function runPending(mode){
 const marker=JSON.stringify(legacy),events=[],noop=()=>{},identity=x=>x;
 const storage=()=>{const data=new Map([['marker',marker],['primary',JSON.stringify(preview)]]);
  return {getItem:k=>data.get(k)??null,setItem(k,v){if(mode==='quota')throw Error('quota');events.push('save');data.set(k,v);},
   removeItem(k){events.push('clear');data.delete(k);}};};
 const sessionStorage=storage(),localStorage=storage();
 const packet=()=>({rows:structuredClone(full),protocolId:'test',snapshots:[{rawRows:structuredClone(full)}]});
 const first=packet(),ctx={sessionStorage,localStorage,window:{},rows:structuredClone(preview),unsaved:false,
  RESOURCE_KEY:'docs',PAGE_KEY:'detail',LOCAL_KEY:'primary',LOCAL_MIRROR_KEYS:['primary'],parseCloudRows:identity,R1092_LOCAL_MUTATION_KEY:'marker',
  R792_SYNC_DEADLINE_MS:30000,R876_DETAIL_INITIAL_READBACK_HANDOFF:false,
  safeJson:JSON.parse,r1092ReadLocalMutation:()=>JSON.parse(sessionStorage.getItem('marker')||localStorage.getItem('marker')),
  readSession:()=>({user:'fixture',role:'write'}),canWrite:()=>true,
  r1058TargetVisible:(rows,target)=>rows.some(x=>x.文號===target.docNo),
  r835MetadataEquivalent:(a,b)=>a.uid===b.uid&&a.rev===b.rev&&a.updatedAt===b.updatedAt,
  r774CollectKnownLocalRows:()=>structuredClone(preview),r774ActiveCount:a=>a.filter(x=>!x.deleted).length,
  r774Boolean:Boolean,r865PureWorkerLogicalKey:x=>x.文號,rOfficialItemNumber:x=>x.項次,
  r1078InitialCloudRead:async()=>{events.push('first');return first;},
  cloudRead:async()=>{events.push('second');first.snapshots[0].rawRows.length=0;
   if(mode==='timeout')throw Error('timeout');
   if(mode==='race')localStorage.setItem('marker',JSON.stringify({...legacy,at:11}));
   const next=packet();if(mode==='drift')next.snapshots[0].rawRows[182].歷程=[];return next;},
  r793VerifyExpectedSubset:()=>({verified:true}),r877VerifyPureWorkerSnapshot:()=>({verified:true,missing:[],contentMismatch:[],deletedMismatch:[],metadataOnly:[],extra:[]}),
  cloudMerge:()=>events.push('merge'),r792AttemptAuthoritativeRoundTrip:()=>events.push('attempt'),
  r865FormalizeVerifiedWorkerRows:a=>mode==='projection'?a.slice(1):a};
 for(const name of 'r865PureWorkerRows r792PrepareSyncRows r835CollapseKnownLocalRows'.split(' '))ctx[name]=identity;
 ctx.r835CollapseKnownLocalRows=a=>[...new Map(a.map(row=>[row.uid,row])).values()];
 for(const name of ('r774DatasetDigest r894ReadVerifiedDigest r1092ReusableVerifiedReceipt r894BackgroundReason r858SetDuplicateCloudAuthoritative r774ClearDeviceCloudEndpointOverrides r774ClearFalseConfirmedMarkers r774SetRoundTripState r792SetStatusForRun r792AssertRun r865LooksLikeR506ConcatenatedGeneration r836FindTestHydrationMarker r876DetailTestInvocationMarker rOfficialSyncSubsetJournalHold rOfficialSyncExtensionSummaryCovered rOfficialSyncSameProjection rOfficialSyncComputedProjectionEqual rOfficialSyncRawAuthorityEligible r792RecordSyncDiagnostic rOfficialAssertNoDeferredReplay r865PureWorkerDigest r894WriteVerifiedDigest r1070NeedsTerminalRender r861DisarmSyncTerminalLease r1129CancelTransientRetry rOfficialSyncBaseRejected').split(' '))ctx[name]=noop;
 let receipt=null;
 ctx.r774DatasetDigest=JSON.stringify;
 ctx.r894ReadVerifiedDigest=()=>receipt;
 ctx.r894WriteVerifiedDigest=digest=>{receipt={digest};};
 const code=source.slice(stableStart,stableEnd)+cut('function r1092ClearLocalMutation(','function r519CloudConfirmStorageKey(')+
  cut('function r710ReadOne(','function r710AfterPaint(')+
  cut('function rOfficialMutationScope(','function rOfficialSyncSubsetJournalHold(')+
  cut('let rOfficialColdReadOnlyHold=false;','async function r792AttemptAuthoritativeRoundTrip(')+
  cut('function rA15RawLocalStamp(','function r837EnsureTerminalSyncState(');
 const ok=await vm.runInNewContext(code+'\nauthoritySyncCoreR710("open",1)',ctx);
 if(mode==='reload'){
  assert.equal(ok,true);
  assert.equal(sessionStorage.getItem('marker'),null);
  assert.equal(localStorage.getItem('primary'),JSON.stringify(preview));
  for(const target of [null,{docNo:'D0'}]){
   assert.equal(ctx.r710ReadFastLocal(target).rows.length,183);
  }
  const verifiedReceipt=receipt;
  receipt=null;
  assert.deepEqual(ctx.r710ReadFastLocal().rows,preview);
  receipt=verifiedReceipt;
  for(const patch of [{rev:42},{uid:'changed'},{附件:''},{項次:999},{歷程:[]},{deleted:true}]){
   sessionStorage.setItem('primary',JSON.stringify([{...full[0],...patch},...full.slice(1)]));
   receipt={digest:sessionStorage.getItem('primary')};
   assert.deepEqual(ctx.r710ReadFastLocal().rows,preview);
  }
  sessionStorage.setItem('primary',JSON.stringify(full));
  receipt=verifiedReceipt;
  localStorage.setItem('marker',marker);
  assert.deepEqual(ctx.r710ReadFastLocal().rows,preview);
 }
 return {ok,events,rows:JSON.parse(sessionStorage.getItem('primary')).length,marker:sessionStorage.getItem('marker')};
}
test('controller commits only after independent read, never merges a legacy marker',async()=>{
 assert.deepEqual(await runPending('ok'),{ok:true,events:['first','second','save','clear','clear'],rows:183,marker:null});
});
test('reload and document handoff prefer the verified session superset only with exact coverage',async()=>{
 await runPending('reload');
});
for(const failure of ['quota','silent'])test('failed marker write ('+failure+') blocks ordinary synchronization',()=>{
 const store=()=>({getItem:()=>null,setItem(){
  if(failure==='quota')throw new DOMException('fixture','QuotaExceededError');
 }});
 const ctx={localStorage:store(),sessionStorage:store(),rows:structuredClone(preview),window:{},
  readSession:()=>({user:'fixture',role:'write'}),RESOURCE_KEY:'docs',PAGE_KEY:'detail',BUILD:'fixture',
  safeJson:JSON.parse,r1113MarkLocalMutationRevision(){},r774ClearFalseConfirmedMarkers(){}};
 vm.runInNewContext(cut('const R1092_LOCAL_MUTATION_KEY=','function r519CloudConfirmStorageKey(')+
   cut('function rOfficialMutationScope(','function rOfficialSyncExactCloudSubset('),ctx);
 let marked;
 try{marked=ctx.r1092MarkLocalMutation({reason:'detail-save-local',uid:'u0'});}
 catch(error){assert.equal(error.code,'OFFICIAL_PENDING_UNCONFIRMED');}
 assert.ok(!marked);
 let pending;
 try{pending=ctx.rOfficialMutationSnapshot();}
 catch(error){assert.equal(error.code,'OFFICIAL_PENDING_UNCONFIRMED');return;}
 assert.ok(pending);
});
for(const mode of ['quota','timeout','drift','race','projection'])test('controller preserves pending 51 on '+mode,async()=>{
 const result=await runPending(mode);
 assert.equal(result.ok,false);assert.equal(result.rows,51);assert.ok(result.marker);
 assert.deepEqual(result.events,mode==='race'?['first','second','save']:['first','second']);
});
test('register marker needs its original document and UID',()=>{
 const marker={...legacy,pageKey:'xidong-official-doc-register',reason:'r1063-application-committed',uid:'u0',docNo:'D0',mutationRevision:undefined};
 assert.equal(recover(preview,full,marker),true);
 for(const patch of [{docNo:'D1'},{uid:''},{uid:'u1'}])assert.equal(recover(preview,full,{...marker,...patch}),false);
});

for(const failPrimary of [true,false])test('save starts with a durable hold and confirms it only after the primary readback, failure='+failPrimary,()=>{
 const events=[],noop=()=>{};
 const store=name=>{
  const data=new Map([['primary',JSON.stringify(preview)]]);
  return {getItem:key=>data.get(key)??null,removeItem:key=>data.delete(key),setItem(key,text){
   if(key==='primary'){
    events.push('primary');
    if(failPrimary)throw Error('quota');
   }else events.push(name+':'+(JSON.parse(text).phase||'ready'));
   data.set(key,text);
  }};
 };
 const ctx={sessionStorage:store('session'),localStorage:store('local'),window:{},rows:structuredClone(preview),
  readSession:()=>({user:'fixture',role:'write'}),RESOURCE_KEY:'docs',PAGE_KEY:'detail',BUILD:'fixture',LOCAL_KEY:'primary',
  R894_VERIFIED_DIGEST_KEY:'verified',safeJson:JSON.parse,r1113MarkLocalMutationRevision:noop,r774ClearFalseConfirmedMarkers:noop,
  r829AuditBlankPrimaryRows:rows=>({rows}),dedupe:x=>x,r774SetRoundTripState:noop,r774ActiveCount:a=>a.length,
  setStatus:noop,updateStatus:noop,publishR680SentStatisticsSummary:noop};
 const code=cut('const R1092_LOCAL_MUTATION_KEY=','function r519CloudConfirmStorageKey(')+
   cut('function rOfficialMutationScope(','function rOfficialSyncExactCloudSubset(')+
   cut('function saveLocal(mark=true','function r915CommitVerifiedSharedSnapshot(');
 vm.runInNewContext(code,ctx);
 ctx.rows[0].rev++;
 if(failPrimary){
  assert.throws(()=>ctx.saveLocal(true,ctx.rows[0]),{code:'OFFICIAL_PENDING_UNCONFIRMED'});
  assert.equal(ctx.sessionStorage.getItem('primary'),JSON.stringify(preview));
  const reopened={...ctx,window:{}};vm.runInNewContext(code,reopened);
  assert.throws(()=>reopened.rOfficialMutationSnapshot(),{code:'OFFICIAL_PENDING_UNCONFIRMED'});
 }else{
  ctx.saveLocal(true,ctx.rows[0]);
  const marker=JSON.parse(ctx.rOfficialMutationSnapshot());
  assert.equal(marker.scope,'row');assert.equal(marker.uid,'u0');
  assert.equal(ctx.sessionStorage.getItem('primary'),JSON.stringify(ctx.rows));
 }
 assert.deepEqual(events.slice(0,3),['local:preparing','session:preparing','primary']);
 assert.equal(ctx.localStorage.getItem('primary'),JSON.stringify(preview));
});

// P1: a failed initial read is not a write attempt, and pending edits must
// never reach mutable rows before the existing journal is checked.
test('P1 initial cloud read failure preserves same-session first-send eligibility',async()=>{
 const marker=JSON.stringify(legacy),noop=()=>{},identity=x=>x;
 const store=()=>({getItem:k=>k==='marker'?marker:k==='primary'?JSON.stringify(preview):null});
 const ctx={sessionStorage:store(),localStorage:store(),window:{},rows:structuredClone(preview),unsaved:false,
  RESOURCE_KEY:'docs',PAGE_KEY:'detail',LOCAL_KEY:'primary',LOCAL_MIRROR_KEYS:['primary'],parseCloudRows:identity,R1092_LOCAL_MUTATION_KEY:'marker',
  R792_SYNC_DEADLINE_MS:30000,R876_DETAIL_INITIAL_READBACK_HANDOFF:false,safeJson:JSON.parse,
  r1092ReadLocalMutation:()=>legacy,readSession:()=>({user:'fixture',role:'write'}),canWrite:()=>true,
  r774CollectKnownLocalRows:()=>structuredClone(preview),r774ActiveCount:a=>a.length,
  r865PureWorkerRows:identity,r792PrepareSyncRows:identity,r835CollapseKnownLocalRows:identity,
  r1078InitialCloudRead:async()=>{throw Error('fixture offline before send');}};
 for(const name of 'r774DatasetDigest r894ReadVerifiedDigest r1092ReusableVerifiedReceipt r894BackgroundReason r858SetDuplicateCloudAuthoritative r774ClearDeviceCloudEndpointOverrides r774ClearFalseConfirmedMarkers r774SetRoundTripState r792SetStatusForRun r792AssertRun r865LooksLikeR506ConcatenatedGeneration r836FindTestHydrationMarker r876DetailTestInvocationMarker rOfficialSyncBaseRejected r792RecordSyncDiagnostic'.split(' '))ctx[name]=noop;
 const code=source.slice(stableStart,stableEnd)+cut('function r1092ClearLocalMutation(','function r519CloudConfirmStorageKey(')+
  cut('function r710ReadOne(','function r710AfterPaint(')+cut('function rOfficialMutationScope(','function rOfficialSyncExactCloudSubset(')+
  cut('let rOfficialColdReadOnlyHold=false;','async function r792AttemptAuthoritativeRoundTrip(')+
  cut('function rA15RawLocalStamp(','function r837EnsureTerminalSyncState(');
 vm.runInNewContext(code,ctx);
 await vm.runInNewContext('rOfficialFreshMutation={text:sessionStorage.getItem("marker"),user:"fixture",role:"write"};authoritySyncCoreR710("open",1)',ctx);
 assert.equal(vm.runInNewContext('rOfficialFreshMutation?.text',ctx),marker);
});
// No actual form or row operations are needed when pending.
for(const name of ['saveEdit','r696SaveExtension','r696DeleteExtension','deleteRow','r706SaveStage','r706DeleteLatest','r777DeleteSelectedDuplicates'])test('P1 pending marker blocks '+name+' before accessing live rows',async()=>{
  const start=source.indexOf('async function '+name+'(');
  assert.ok(start>=0,name);
  const lineEnd=source.indexOf('\n',start),line=source.slice(start,lineEnd),nextEnd=source.indexOf('\n',lineEnd+1),nextLine=source.slice(lineEnd+1,nextEnd);
  const end=line.endsWith('}')?lineEnd:nextLine.endsWith('}')?nextEnd:source.indexOf('\n}',start)+2;
  assert.ok(end>start,name);
  const fn=source.slice(start,end);
  const ctx={window:{},rOfficialMutationSnapshot:()=>JSON.stringify(legacy),toast:()=>{},
   canWrite:()=>true,canAdmin:()=>true,r1111EditSaveInFlight:false,editingUid:'u0',editingLogicalKeyR619:'',
   r696FeatureAllowed:()=>true,R696_EXTENSION_PERMISSION:{delete:true},r777DuplicateDeleting:false,r710AuthoritySyncPromise:null,r777CanDeleteDuplicates:()=>true,
   r696FindParent:()=>{throw Error('live data accessed before guard');},r696ExtensionParentUid:'u0',
   r706ActiveRows:()=>{throw Error('live data accessed before guard');},
   rows:new Proxy([],{get(){throw Error('live rows accessed before guard');}}),$:()=>{throw Error('form accessed before guard');},$$:()=>{throw Error('form accessed before guard');}};
  const helperStart=source.indexOf('function rOfficialCanStartLocalMutation(');
  if(helperStart>=0)vm.runInNewContext(cut('function rOfficialCanStartLocalMutation(','function rOfficialMarkPendingSend('),ctx);
  vm.runInNewContext(fn,ctx);
  await assert.doesNotReject(async()=>ctx[name]('u0'),name);
});

test('P1 first-send callback is invoked immediately before transport, not before preparation',async()=>{
 const events=[],noop=()=>{},ctx={
  getApiBase:()=> 'https://fixture.invalid',getBearer:()=>'',r792BuildRequestVariants:()=>[{name:'fixture',headers:{},credentials:'omit',body:'{}'}],
  r836OrderOperationVariants:(_mode,variants)=>variants,r867DetailOperationBudget:()=>10000,r867DetailVariantTimeout:()=>1000,
  R867_DETAIL_MIN_VARIANT_WINDOW_MS:1,R867_PLAIN_TRANSPORTS:[],
  r837FetchResponseJson:async()=>{events.push('transport');return {res:{ok:true,status:200},data:{ok:true,rows:[]}};},
  r834ValidCloudResponse:()=>true,parseCloudRows:()=>[],r836RememberOperationTransport:noop,r792RecordSyncDiagnostic:noop,
 };
 vm.runInNewContext(cut('async function r792FetchRawSpec(','function r792RecordSyncDiagnostic('),ctx);
 await ctx.r792FetchRawSpec({path:'/api/tasun/merge',body:{}},'merge',()=>events.push('consume'));
 assert.deepEqual(events,['consume','transport']);
});

test('P1 transport consumes eligibility only once, never authorizes historical or cross-account replay',()=>{
 let marker=JSON.stringify(legacy),actor={user:'fixture',role:'write'};
 const ctx={rOfficialMutationSnapshot:()=>marker,readSession:()=>actor,canWrite:()=>true,safeJson:JSON.parse,
  rOfficialMutationScope:m=>m.uid?{uid:m.uid}:{uid:''},rOfficialPendingStop:()=>{throw Object.assign(Error('pending'),{code:'OFFICIAL_PENDING_UNCONFIRMED'});}};
 vm.runInNewContext('let rOfficialFreshMutation="";'+cut('function rOfficialMarkPendingSend(','function r1092MarkLocalMutation('),ctx);
 const prepare=()=>vm.runInNewContext('rOfficialFreshMutation={text:'+JSON.stringify(marker)+',user:"fixture",role:"write"}',ctx);
 const state=()=>({marker,user:'fixture',role:'write',started:false});
 assert.throws(()=>ctx.rOfficialMarkPendingSend(state(),[preview[0]]),{code:'OFFICIAL_PENDING_UNCONFIRMED'});
 prepare();const run=state();
 assert.equal(ctx.rOfficialMarkPendingSend(run,[preview[0]]),true);
 assert.equal(vm.runInNewContext('rOfficialFreshMutation',ctx),'');
 assert.throws(()=>ctx.rOfficialMarkPendingSend(state(),[preview[0]]),{code:'OFFICIAL_PENDING_UNCONFIRMED'});
 // Distinct chunks may continue only in the same authorized operation.
 assert.equal(ctx.rOfficialMarkPendingSend(run,[preview[1]]),true);
 actor={user:'other',role:'write'};
 assert.throws(()=>ctx.rOfficialMarkPendingSend(run,[preview[2]]),{code:'OFFICIAL_PENDING_UNCONFIRMED'});
 actor={user:'fixture',role:'write'};marker='';
 assert.throws(()=>ctx.rOfficialMarkPendingSend(run,[preview[2]]),{code:'OFFICIAL_PENDING_UNCONFIRMED'});
 assert.equal(ctx.rOfficialMarkPendingSend(state(),[]),false);
});
test('P1 corrupt marker blocks mutation without removing the original record',()=>{
 const ctx={window:{},rOfficialMutationSnapshot:()=>{throw Error('invalid marker');},toast:()=>{}};
 vm.runInNewContext(cut('function rOfficialCanStartLocalMutation(','function rOfficialMarkPendingSend('),ctx);
 assert.equal(ctx.rOfficialCanStartLocalMutation(),false);
});

test('A5 active preview vetoes mutation even without an existing marker',()=>{
 const ctx={window:{__TASUN_A5_PREVIEW_ACTIVE__:true},rOfficialMutationSnapshot:()=>{throw Error('must not access mutation state');},toast:()=>{}};
 vm.runInNewContext(cut('function rOfficialCanStartLocalMutation(','function rOfficialMarkPendingSend('),ctx);
 assert.equal(ctx.rOfficialCanStartLocalMutation(),false);
});

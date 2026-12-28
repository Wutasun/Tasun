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
async function runPending(mode){
 const marker=JSON.stringify(legacy),events=[],noop=()=>{},identity=x=>x;
 const storage=()=>{const data=new Map([['marker',marker],['primary',JSON.stringify(preview)]]);
  return {getItem:k=>data.get(k)??null,setItem(k,v){if(mode==='quota')throw Error('quota');events.push('save');data.set(k,v);},
   removeItem(k){events.push('clear');data.delete(k);}};};
 const sessionStorage=storage(),localStorage=storage();
 const packet=()=>({rows:structuredClone(full),protocolId:'test',snapshots:[{rawRows:structuredClone(full)}]});
 const first=packet(),ctx={sessionStorage,localStorage,window:{},rows:structuredClone(preview),unsaved:false,
  RESOURCE_KEY:'docs',PAGE_KEY:'detail',LOCAL_KEY:'primary',LOCAL_MIRROR_KEYS:['primary'],parseCloudRows:identity,R1092_LOCAL_MUTATION_KEY:'marker',
  R792_SYNC_DEADLINE_MS:30000,R876_DETAIL_INITIAL_READBACK_HANDOFF:false,rOfficialFreshMutation:'',
  safeJson:JSON.parse,r1092ReadLocalMutation:()=>JSON.parse(sessionStorage.getItem('marker')),
  readSession:()=>({user:'fixture',role:'write'}),canWrite:()=>true,r710ReadFastLocal:()=>({rows:preview}),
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
 const cut=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)));
 const code=source.slice(stableStart,stableEnd)+cut('function r1092ClearLocalMutation(','let rOfficialFreshMutation')+
  cut('function rOfficialMutationScope(','function rOfficialSyncSubsetJournalHold(')+
  cut('async function authoritySyncCoreR710(','function r837EnsureTerminalSyncState(');
 const ok=await vm.runInNewContext(code+'\nauthoritySyncCoreR710("open",1)',ctx);
 return {ok,events,rows:JSON.parse(sessionStorage.getItem('primary')).length,marker:sessionStorage.getItem('marker')};
}
test('controller commits only after independent read, never merges a legacy marker',async()=>{
 assert.deepEqual(await runPending('ok'),{ok:true,events:['first','second','save','clear','clear'],rows:183,marker:null});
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

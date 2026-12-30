'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const src=fs.readFileSync(path.resolve(__dirname,'..','汐東收發文明細表.html'),'utf8');
const cut=(a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i);assert.ok(i>=0&&j>i,'source anchor');return src.slice(i,j);};
const policy=cut('let rOfficialColdReadOnlyHold=false;','async function r792AttemptAuthoritativeRoundTrip(');
const comparator=cut('function rOfficialSyncComputedProjectionEqual(','\n// R1258 local-only recovery');
const stable=cut('function rOfficialRecoveryStable(','\nfunction rOfficialRecoveryPlanRow(');
const exact=cut('function rOfficialExactDeltaRows(','\n// Diagnostic only:');
const subset=cut('function rOfficialSyncExactCloudSubset(','\nfunction rOfficialSyncSubsetJournalHold(');
const clone=x=>JSON.parse(JSON.stringify(x));
function harness(){
 const env={journal:false,mirror:[],invalidMirror:false,marker:'',unsaved:false};
 const code=String.raw`
 let unsaved=false;
 function rOfficialPendingStop(){throw Error('pending');}
 function rOfficialSyncSubsetJournalHold(){return env.journal;}
 function rOfficialMirrorRows(){if(env.invalidMirror)throw Error('mirror');return env.mirror;}
 function rOfficialMutationSnapshot(){return env.marker;}
 function r865PureWorkerLogicalKey(row){return 'doc::'+row.文號;}
 function r835MetadataEquivalent(a,b){return a.rev===b.rev&&a.updatedAt===b.updatedAt;}
 function r774Boolean(v){return !!v;}
 `;
 return {env,...new Function('env',code+comparator+stable+exact+subset+policy+'\nreturn {run:rOfficialColdReadOnlyForRun,proof:(...args)=>{unsaved=env.unsaved;return rOfficialColdReadOnlyFastProof(...args)}};')(env)};
}
const row=(id='a')=>({uid:id,文號:'fixture-'+id,rev:7,updatedAt:8,deleted:false,項次:'1',備註:'',文件處理歷程:[{階段UID:'s-'+id,rev:1,文號:'fixture-'+id,文號URL:'https://example.invalid/a'}]});
test('cold observation restricts retries, not existing authenticated mutation or other local runs',()=>{
 const h=harness();
 assert.equal(h.run(false,'',[row()],[row()]),false);
 assert.equal(h.run(true,'',[],[]),false);
 assert.equal(h.run(false,'',[],[]),true);
 assert.equal(h.run(false,'',[row()],[row()]),true);
 assert.equal(h.run(false,'validated-mutation',[row()],[row()]),false);
 assert.equal(h.run(false,'',[row()],[row()]),true);
});
test('journal or malformed/hidden mirror stops before read/merge',()=>{
 for(const condition of ['journal','invalidMirror','mirror']){
  const h=harness();h.env[condition]=condition==='mirror'?[row()]:true;
  assert.throws(()=>h.run(false,'',[],[]),/pending|mirror/);
 }
});
test('strict fast proof vetoes raw change, identity, item, attachment, history and pending intent',()=>{
 const h=harness(),raw=[row()];
 const yes=()=>[clone(raw),clone(raw),[],clone(raw),clone(raw)];
 assert.equal(h.proof(...yes()),true);
 const days=yes();days[1][0]['距今日天數(監造)']='7天';assert.equal(h.proof(...days),true);
 for(const [index,change] of [[0,r=>r.rev++],[1,r=>r.項次='2'],[1,r=>r.文件處理歷程[0].rev='1'],[1,r=>r.文件處理歷程[0].文號URL='https://example.invalid/b'],[1,r=>r.uid='other'],[1,r=>r.deleted=true],[3,r=>r.備註='changed'],[4,r=>r.文件處理歷程[0].rev=2]]){
  const args=yes();change(args[index][0]);assert.equal(h.proof(...args),false);
 }
 const bad=yes();bad[2]=[row('b')];assert.equal(h.proof(...bad),false);
 const dup=yes();dup[4].push(clone(dup[4][0]));assert.equal(h.proof(...dup),false);
 for(const flag of ['journal','marker','unsaved']){h.env[flag]=true;assert.equal(h.proof(...yes()),false);h.env[flag]=false;}
});
const roundtrip=cut('async function r792AttemptAuthoritativeRoundTrip(','\nfunction r865LooksLikeR506ConcatenatedGeneration(');
function roundtripHarness(proof,cold,empty,mutation=false){
 const raw=[row()],events=[],env={merges:0,semantic:0};
 const deps=String.raw`
 const RESOURCE_KEY='official-documents',window={};let r792PreferredProtocolId='',rOfficialItemCapability=null;
 const r792OrderProtocolIds=x=>x,r792AssertRun=()=>{},r865PureWorkerRows=x=>x,
 r859ApplyDuplicateResolutionJournal=x=>x,r793EnsureUidLogicalKeyUniqueness=(_r,x)=>x,r792PrepareSyncRows=x=>x,
 r837BuildMergePlan=()=>({rows:proof?[]:raw,mergeCount:proof?0:1,deltaCount:proof?0:1,reasons:{projection:proof?1:0}}),
 rOfficialReadOnlyProjectionAuthority=()=>proof?raw:null,r877VerifyPureWorkerSnapshot=()=>({exact:true,verified:true}),
 r792RecordSyncDiagnostic=(stage)=>events.push(stage),rOfficialPendingStop=()=>{throw Error('pending');},
 r793VerifyExpectedSubset=()=>{env.semantic++;return {verified:env.merges>0,missing:[],contentMismatch:[],deletedMismatch:[],metadataOnly:[],extra:[],remoteActive:1};},
 r1092ReadLocalMutation=()=>mutation?{uid:'a'}:null,rOfficialMutationScope=m=>m,
 rOfficialNewItemUids=()=>[],rOfficialAssertItemAssignments=()=>{},rOfficialAssertNoDeferredReplay=()=>{},
 cloudMerge=async()=>{env.merges++;},cloudRead=async()=>({rows:raw}),r774ActiveCount=x=>x.length,r865PureWorkerDigest=()=>'',rOfficialSyncBaseRejected=()=>false;
 `;
 return new Function('proof','cold','empty','mutation','raw','events','env',deps+roundtrip+'\nreturn r792AttemptAuthoritativeRoundTrip(raw,["stable"],1,1,1,"stable",raw,"",raw,[],empty,cold);')(proof,cold,empty,mutation,raw,events,env).then(result=>({result,events,...env}));
}
test('cold roundtrip reaches existing strict proof or stops before semantic/merge; valid mutation unaffected',async()=>{
 for(const [cold,empty] of [[true,true],[true,false],[false,true]]){
  const r=await roundtripHarness(false,cold,empty);assert.equal(r.result,null);assert.equal(r.merges,0);assert.equal(r.semantic,0);assert.ok(r.events.includes('official-cold-readonly-hold'));
 }
 const good=await roundtripHarness(true,true,true);assert.equal(good.result.rawReadOnlyAuthority,true);assert.equal(good.merges,0);
 const edit=await roundtripHarness(false,false,false,true);assert.equal(edit.result.check.verified,true);assert.equal(edit.merges,1);
});

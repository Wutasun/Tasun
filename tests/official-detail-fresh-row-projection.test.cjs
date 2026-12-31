'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const src=fs.readFileSync(path.join(__dirname,'..','汐東收發文明細表.html'),'utf8');
const cut=(a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i);assert.ok(i>=0&&j>i,a);return src.slice(i,j)};
const raw=Array.from({length:8},(_,i)=>({uid:'u'+i,文號:'QA-'+i,項次:i+1,rev:1,updatedAt:1,deleted:false,主旨:'fixture',文件處理歷程:[{階段UID:'stage-'+i,文號:'QA-'+i,主旨:'fixture',統包需回覆距今天數:'1天',監造回覆明細清單:[{回覆明細UID:'reply-'+i,統包需回覆距今天數:'1天'}]}]}));
const local=structuredClone(raw);
for(let i=0;i<3;i++){local[i]['距今日天數(監造)']='2天';local[i]['距今日天數\\n(監造)']='2天';}
local[3].主旨='edited';local[3].文件處理歷程[0].主旨='edited';local[3].rev=2;local[3].updatedAt=2;
local[4].文件處理歷程[0].統包需回覆距今天數='2天';local[4].文件處理歷程[0].監造回覆明細清單[0].統包需回覆距今天數='2天';
const marker={uid:'u3',scope:'row',reason:'detail-save-local',pageKey:'detail',resourceKey:'official-documents',rows:8,at:2,mutationRevision:2};
function fixture(changeAfter=()=>{},activeMarker=marker,journalHold=false){
 const sent=[],cloud=structuredClone(raw),diagnostics=[];
 const build=Function('marker','sent','cloud','changeAfter','journalHold','diagnostics',[
 'const RESOURCE_KEY="official-documents",PAGE_KEY="detail",window={},unsaved=false,rOfficialItemCapability=true;let r792PreferredProtocolId="";',
 'const r1092ReadLocalMutation=()=>marker,rOfficialMutationSnapshot=()=>marker?JSON.stringify(marker):"",r792RecordSyncDiagnostic=(stage,detail)=>diagnostics.push({stage,...detail}),logicalKey=r=>r.文號,r865PureWorkerLogicalKey=logicalKey,r865PureWorkerRows=r=>r,r774Boolean=Boolean,dedupe=r=>r,r774ActiveCount=r=>r.length,r865PureWorkerDigest=()=>"fixture",r774HashText=()=>"fixture",normalizeText=v=>String(v??"").trim(),r835MetadataEquivalent=(a,b)=>a.uid===b.uid&&a.rev===b.rev&&a.updatedAt===b.updatedAt;',
 'const rOfficialSyncSubsetJournalHold=()=>journalHold,rOfficialItemNumber=r=>r.項次,r792OrderProtocolIds=x=>x,r792AssertRun=()=>{},r859ApplyDuplicateResolutionJournal=x=>x,r793EnsureUidLogicalKeyUniqueness=(_a,b)=>b,r792PrepareSyncRows=x=>structuredClone(x),rOfficialNewItemUids=()=>[],rOfficialAssertItemAssignments=()=>{},rOfficialAssertNoDeferredReplay=()=>{},rOfficialSyncBaseRejected=()=>false;',
 'const cloudMerge=async rows=>{sent.push(structuredClone(rows));for(const row of rows)cloud[cloud.findIndex(x=>x.uid===row.uid)]=structuredClone(row);},cloudRead=async()=>{changeAfter(cloud);return {rows:structuredClone(cloud),snapshots:[{rawRows:structuredClone(cloud)}]};};',
 cut('const R836_SEMANTIC_METADATA_KEYS=new Set(', ';')+';',
 cut('function r865ComparableBusinessSignature(', '\nfunction r865PureWorkerDigest('),
 cut('function rOfficialMutationScope(', '\nfunction rOfficialMirrorRows('),
 cut('function rOfficialRecoveryStable(', '\nfunction rOfficialRecoveryPlanRow('),
 cut('function rOfficialSyncComputedProjectionEqual(','\n// R1258 local-only recovery'),
 cut('function rOfficialDuplicateReplayAttachmentSafe(','\nfunction rOfficialTryDuplicateReplay'),
 cut('const rOfficialPreparedDeltaRows=new WeakSet();','\nfunction r836SemanticDatasetDigest'),
 cut('function r793VerifyExpectedSubset(','\n// Compare the actual local display projection'),
 cut('async function r792AttemptAuthoritativeRoundTrip(','\nfunction r865LooksLikeR506ConcatenatedGeneration'),
 'return {plan:r837BuildMergePlan,readonly:typeof rOfficialReadOnlyProjectionAuthority==="function"?rOfficialReadOnlyProjectionAuthority:null,base:rOfficialFreshRowProjectionBase,roundtrip:r792AttemptAuthoritativeRoundTrip,proof:rOfficialPendingConfirmed,verify:r793VerifyExpectedSubset};'
 ].join('\n'));
 return {...build(activeMarker,sent,cloud,changeAfter,journalHold,diagnostics),sent,cloud,diagnostics};
}
const run=(f,rows=local,uid='u3',baseline=raw)=>f.roundtrip(rows,['stable-v4'],1,10000,1,'stable-v4',raw,uid,baseline);
test('fresh existing single edit: four computed-only non-target rows do not travel; independent raw readback and formal proof succeed',async()=>{
 const f=fixture(),before=structuredClone(local),out=await run(f);
 assert.equal(out.check.verified,true);assert.equal(out.freshProjection,true);assert.deepEqual(f.sent,[[local[3]]]);
 assert.deepEqual(local,before);assert.equal(f.proof(marker,local,local,f.cloud,local,true),true);
 assert.equal(f.proof(marker,local,local,f.cloud,local),false,'old recovery proof remains strict');
});
test('historical pending edit cannot enter scoped roundtrip',async()=>{const f=fixture();await assert.rejects(run(f,local,''),/OFFICIAL_PENDING_UNCONFIRMED/);assert.equal(f.sent.length,0);});
test('non-target real content, identity, history, attachment, item, rev, tombstone changes block before send',async()=>{
 for(const change of [r=>r.主旨='other',r=>r.uid='other',r=>r.文件處理歷程.push({階段UID:'extra'}),r=>r.文件處理歷程[0].監造回覆明細清單[0].回覆明細UID='other',r=>r.文件處理歷程[0].文號__url='https://example.invalid/other',r=>r.項次=99,r=>r.rev=99,r=>r.deleted=true,r=>r.現行處理文號URL='https://example.invalid/file']){
  const f=fixture(),v=structuredClone(local);change(v[4]);await assert.rejects(run(f,v));assert.equal(f.sent.length,0);
 }
});
test('partial or duplicate raw baseline cannot authorize send',async()=>{for(const v of [raw.slice(1),[...raw.slice(0,-1),raw[0]]]){const f=fixture();await assert.rejects(run(f,local,'u3',v));assert.equal(f.sent.length,0);}});
test('readback must preserve every unrelated raw row and retain pending if server changes other data',async()=>{const f=fixture(rows=>{rows[4].rev++;});await assert.rejects(run(f),/OFFICIAL_PENDING_UNCONFIRMED/);assert.equal(f.sent.length,1);});
test('target real history/attachment/revision mismatch cannot clear marker',()=>{const f=fixture(),after=structuredClone(raw);after[3]=structuredClone(local[3]);for(const change of [r=>r.主旨='old',r=>r.文件處理歷程[0].階段UID='other',r=>r.文件處理歷程[0].文號__url='https://example.invalid/other',r=>r.rev=99]){const v=structuredClone(after);change(v[3]);assert.equal(f.proof(marker,local,local,v,local,true),false);}});
test('readback release of the first raw array does not invalidate its frozen baseline',async()=>{const baseline=structuredClone(raw),f=fixture(()=>{baseline.length=0;});const out=await run(f,local,'u3',baseline);assert.equal(out.check.verified,true);assert.equal(f.sent.length,1);});
test('a genuine unrelated local intent cannot be hidden by preparing a cloud-owned candidate',async()=>{const f=fixture(),intent=structuredClone(local);intent[4].主旨='unresolved';await assert.rejects(f.roundtrip(local,['stable-v4'],1,10000,1,'stable-v4',raw,'u3',raw,intent),/OFFICIAL_PENDING_UNCONFIRMED/);assert.equal(f.sent.length,0);});

test('fresh edit with absent legacy note on unrelated raw row',async()=>{
 const f=fixture(),intent=structuredClone(local),baseline=structuredClone(raw);intent[4]["備註"]="";
 const out=await run(f,intent,'u3',baseline);assert.equal(out.check.verified,true);assert.equal(out.freshProjection,true);assert.deepEqual(f.sent,[[intent[3]]]);assert.equal(Object.hasOwn(f.cloud[4],"備註"),false);assert.equal(f.proof(marker,intent,intent,f.cloud,intent,true),true);assert.equal(f.proof(marker,intent,intent,f.cloud,intent,false),false);
});
test('reject actual or unrelated blank changes before write',async()=>{
 for(const change of [r=>r["備註"]="real note",r=>r["unknown"]="",r=>r["主旨URL"]="",r=>r.文件處理歷程[0]["備註"]=""]){const f=fixture(),intent=structuredClone(local);change(intent[4]);await assert.rejects(run(f,intent));assert.equal(f.sent.length,0);}
});
test('server writes blank note to unrelated row: independent exact readback rejects',async()=>{
 const f=fixture(rows=>{rows[4]["備註"]="";});const intent=structuredClone(local);intent[4]["備註"]="";await assert.rejects(run(f,intent));assert.equal(f.sent.length,1);
});

const projectionOnly=structuredClone(local);
projectionOnly[3]=structuredClone(raw[3]);
const readOnlyRun=(f,rows=projectionOnly,baseline=raw,intent=rows)=>f.roundtrip(rows,['stable-v4'],1,10000,1,'stable-v4',raw,'',baseline,intent);
test('no mutation: four projection differences and zero merge must verify the raw authority',async()=>{
 const f=fixture(undefined,null),before=structuredClone(projectionOnly);
 const plan=f.plan(projectionOnly,raw,'fixture');
 assert.equal(plan.reasons.content,4);assert.equal(plan.reasons.projection,4);assert.equal(plan.mergeCount,0);
 assert.equal(f.verify(projectionOnly,raw).verified,false);
 const out=await readOnlyRun(f);
 assert.equal(out.rawReadOnlyAuthority,true);assert.equal(out.check.exact,true);assert.equal(f.sent.length,0);
 assert.deepEqual(out.expected,raw);assert.deepEqual(projectionOnly,before);assert.deepEqual(f.cloud,raw);
});
test('read-only projection must fail closed on partial, duplicate, or mismatched raw baseline',async()=>{
 for(const baseline of [raw.slice(1),[...raw.slice(0,-1),raw[0]],raw.map((r,i)=>i? r:{...r,rev:2})]){
  const f=fixture(undefined,null);await assert.rejects(readOnlyRun(f,projectionOnly,baseline));assert.equal(f.sent.length,0);
 }
});
test('projection cannot mask actual local intent or bypass journal hold',async()=>{
 for(const change of [r=>r.主旨='new',r=>r.rev=2,r=>r.項次=99,r=>r.deleted=true,r=>r.文號__url='https://example.invalid/file',r=>r.文件處理歷程[0].階段UID='changed']){
  const f=fixture(undefined,null),intent=structuredClone(projectionOnly);change(intent[0]);
  await assert.rejects(readOnlyRun(f,projectionOnly,raw,intent));assert.equal(f.sent.length,0);
 }
 const f=fixture(undefined,null,true);await assert.rejects(readOnlyRun(f));assert.equal(f.sent.length,0);
});

test('cloud-only startup: explicitly proven empty local input permits complete zero-write projection',async()=>{
 const f=fixture(undefined,null);
 const out=await f.roundtrip(projectionOnly,['stable-v4'],1,10000,1,'stable-v4',raw,'',raw,[],true);
 assert.equal(out.rawReadOnlyAuthority,true);assert.equal(out.check.exact,true);assert.equal(f.sent.length,0);assert.deepEqual(out.expected,raw);assert.deepEqual(f.cloud,raw);
});
test('empty projection without original local emptiness proof must reject',async()=>{
 const f=fixture(undefined,null);await assert.rejects(f.roundtrip(projectionOnly,['stable-v4'],1,10000,1,'stable-v4',raw,'',raw,[],false));assert.equal(f.sent.length,0);
});
test('empty local proof does not waive pending, journal, nonempty intent or raw coverage checks',async()=>{
 for(const [mark,journal,base,intent] of [[marker,false,raw,[]],[null,true,raw,[]],[null,false,raw.slice(1),[]],[null,false,raw,projectionOnly.slice(1)],[null,false,raw,null]]){
  const f=fixture(undefined,mark,journal);const result=await f.roundtrip(projectionOnly,['stable-v4'],1,10000,1,'stable-v4',raw,'',base,intent,true);assert.equal(result,null,'unproven cold authority must return an explicit hold, not a verified result');assert.equal(f.sent.length,0);
 }
});

// R1263 evidence-shaped synthetic reproduction. This proves the classifier's
// behavior, not the actual production attachment field or cause.
const r1263Cloud=Array.from({length:179},(_,i)=>({uid:'fictional-r1263-'+i,文號:'QA-R1263-'+i,項次:i+1,rev:10,updatedAt:10,deleted:i>=32,主旨:'fixture',文號URL:'https://example.invalid/file-'+i}));
function r1263Candidate(){const v=structuredClone(r1263Cloud);for(let i=0;i<15;i++)v[i]['距今日天數(監造)']='2天';return v;}
test('R1263 synthetic 15 projection plus one attachment difference: all blocked without merge',()=>{
 for(const change of [r=>r.文號URL='https://example.invalid/other',r=>delete r.文號URL,r=>r.附件='https://example.invalid/extra']){
  const f=fixture(undefined,null),v=r1263Candidate();change(v[15]);const before=JSON.stringify([v,r1263Cloud]);
  assert.throws(()=>f.plan(v,r1263Cloud,'fixture'),e=>e.code==='OFFICIAL_DELTA_SCOPE_UNCONFIRMED'&&e.status===409);
  const hit=f.diagnostics.findLast(x=>x.stage==='official-delta-scope-blocked');
  assert.ok(hit);assert.equal(hit.expectedTotal,179);assert.equal(hit.remoteTotal,179);assert.equal(hit.mergeCount,0);
  assert.deepEqual(hit.reasons,{missing:0,deleted:0,content:16,metadata:0,metadataAdopted:0,projection:15,attachment:1,identity:0});
  assert.equal(f.sent.length,0);assert.equal(JSON.stringify([v,r1263Cloud]),before);
 }
});
test('R1263 synthetic counter-only control: zero merge plan is not itself authority',()=>{
 const f=fixture(undefined,null),v=r1263Candidate(),plan=f.plan(v,r1263Cloud,'fixture');
 assert.equal(plan.reasons.content,15);assert.equal(plan.reasons.projection,15);assert.equal(plan.reasons.attachment,0);assert.equal(plan.mergeCount,0);assert.equal(f.sent.length,0);
});

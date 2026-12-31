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

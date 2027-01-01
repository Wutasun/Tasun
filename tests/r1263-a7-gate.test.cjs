'use strict';
const {test}=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const {prepare,consume,executePrepared}=require('../tools/r1263-a7-gate.cjs');
const account='a'.repeat(32),db='ecb1ff1d-eb3d-4fe8-ba2c-8b7cc884bd84';
const rows=Array.from({length:179},(_,i)=>({uid:'fixture-'+i,resourceKey:'official-documents',rev:1,updatedAt:2,deleted:i>=32}));
const bytes=Buffer.from(JSON.stringify({format:'r1263-local-capture-v1',resource:'official-documents',copyCount:8,exactCopies:true,journalCount:478,mutationAbsent:true,rows:rows.slice(0,32)}));
const plan={format:'r1263-a7-local-plan-v1',account,database:db,resource:'official-documents',captureBytes:bytes.length,captureSha256:crypto.createHash('sha256').update(bytes).digest('hex')};
const packet={success:true,result:[{success:true,meta:{rows_written:0,changes:0},results:rows.map(r=>({...r,deleted:Number(r.deleted),data:JSON.stringify(r)}))}]};
test('A7 pinned local plan rejects wrong account, database, resource, length and digest',()=>{
 a.equal(prepare(plan,bytes,account).length,32);
 for(const patch of [{account:'b'.repeat(32)},{database:'wrong'},{resource:'other'},{captureBytes:0},{captureSha256:'0'.repeat(64)}])a.throws(()=>prepare({...plan,...patch},bytes,account));
 const bad=Buffer.from(bytes);bad[0]^=1;a.throws(()=>prepare(plan,bad,account));
});
test('A7 exclusive marker survives process-level repeated attempts',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'a7-fixture-'));try{consume(dir);a.throws(()=>consume(dir));}finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('A7 fixture-only request labels overlap and blocks reuse',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'a7-fixture-'));let n=0;
 try{
 const opts={plan,bytes,account,directory:dir,tokenProvider:async()=> 'fixture-token',fetchImpl:async()=>{n++;return new Response(JSON.stringify(packet));}};
 const r=await executePrepared(opts);a.equal(r.status,'PARTIAL_OBSERVATION_ONLY');a.equal(r.fullCandidateCompared,false);a.equal(r.authorizesSync,false);a.equal(r.comparison.matched,32);a.equal(r.comparison.cloudOnly,147);a.doesNotMatch(JSON.stringify(r),/fixture-token|fixture-0/);
 a.equal((await executePrepared(opts)).status,'A7_PRECHECK_STOP');a.equal(n,1);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('A7 default real transport is disabled before credential prompt',async()=>{
 let n=0;const r=await executePrepared({plan,bytes,account,tokenProvider:async()=>{n++;},fetchImpl:globalThis.fetch});a.equal(r.status,'A7_PRECHECK_STOP');a.equal(n,0);
});
test('A7 changed cloud count stops and consumes authorization without retry',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'a7-fixture-'));let n=0;try{
 const p=structuredClone(packet);p.result[0].results.pop();
 const opts={plan,bytes,account,directory:dir,tokenProvider:async()=> 'fixture-token',fetchImpl:async()=>{n++;return new Response(JSON.stringify(p));}};
 a.equal((await executePrepared(opts)).status,'A7_SCOPE_STOP');a.equal((await executePrepared(opts)).status,'A7_PRECHECK_STOP');a.equal(n,1);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

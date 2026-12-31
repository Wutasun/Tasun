'use strict';
const {test}=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto'),{spawnSync}=require('node:child_process');
const {preflight,executeFixture}=require('../tools/r1263-a11-diagnostic.cjs');
const account='a'.repeat(32);
const cloud=Array.from({length:179},(_,i)=>({uid:'fixture-'+i,resourceKey:'official-documents',rev:1,updatedAt:2,deleted:i>=32}));
async function fixture(fn){
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'a11-fixture-'));
 try{
 const bytes=Buffer.from(JSON.stringify({format:'r1263-local-capture-v1',resource:'official-documents',copyCount:8,exactCopies:true,journalCount:478,mutationAbsent:true,rows:cloud.slice(0,32)}).padEnd(347451,' '));
 const baseline=crypto.createHash('sha256').update(bytes).digest('hex');
 fs.writeFileSync(path.join(directory,'A6-local-capture.json'),bytes);
 fs.writeFileSync(path.join(directory,'A7-local-plan.json'),JSON.stringify({format:'r1263-a7-local-plan-v1',account,database:'ecb1ff1d-eb3d-4fe8-ba2c-8b7cc884bd84',resource:'official-documents',captureBytes:bytes.length,captureSha256:baseline}));
 const prior=path.join(directory,'A7-read-once.consumed'),next=path.join(directory,'A11-read-once.consumed');
 fs.writeFileSync(prior,'CONSUMED\n');
 await fn({directory,account,baseline,approval:'A11_FIXTURE_ONLY',tokenProvider:async()=> 'fictional-token'},prior,next);
 }finally{fs.rmSync(directory,{recursive:true,force:true});}
}
const packet=()=>({success:true,result:[{success:true,meta:{rows_written:0,changes:0},results:cloud.map(r=>({...r,deleted:Number(r.deleted),data:JSON.stringify(r)}))}]});
test('A11 preflight requires existing A9 marker and never consumes either marker',()=>fixture(async(o,prior,next)=>{
 const stat=fs.statSync(prior);const r=preflight(o.directory,o.account,o.baseline);
 a.equal(r.status,'A11_LOCAL_PREFLIGHT_PASS');a.equal(r.networkEnabled,false);a.equal(fs.existsSync(next),false);a.equal(fs.statSync(prior).mtimeMs,stat.mtimeMs);
 fs.unlinkSync(prior);a.throws(()=>preflight(o.directory,o.account,o.baseline));
}));
test('A11 scope stop outputs sanitized statistics and consumes only its own marker',()=>fixture(async(o,prior,next)=>{
 const stat=fs.statSync(prior);let calls=0,prompts=0;
 const p=packet();p.result[0].results.pop();p.result[0].results[1].data=JSON.stringify({...cloud[1],文號URL:'https://example.invalid/private'});
 const opts={...o,tokenProvider:async()=>{prompts++;return 'fictional-token';},transport:async()=>{calls++;return new Response(JSON.stringify(p));}};
 const r=await executeFixture(opts);a.equal(r.status,'A11_SCOPE_STOP');a.deepEqual(r.scopeMismatch,['CLOUD_TOTAL','CLOUD_ONLY']);a.equal(r.comparison.cloudTotal,178);a.equal(r.comparison.attachmentTypes.added,1);a.equal(r.rowsWritten,0);a.equal(r.authorizesSync,false);a.equal(r.fullCandidateCompared,false);a.doesNotMatch(JSON.stringify(r),/example\.invalid|fictional-token|fixture-/);
 a.equal(fs.readFileSync(prior,'utf8'),'CONSUMED\n');a.equal(fs.statSync(prior).mtimeMs,stat.mtimeMs);a.equal(fs.readFileSync(next,'utf8'),'CONSUMED\n');
 a.equal((await executeFixture(opts)).status,'A11_STOP');a.equal(calls,1);a.equal(prompts,1);
}));
test('A11 wrong approval, account, digest and default transport block before marker and prompt',()=>fixture(async(o,prior,next)=>{
 let n=0;const opts={...o,tokenProvider:async()=>{n++;},transport:async()=>{n++;}};
 for(const x of [{approval:''},{account:'b'.repeat(32)},{baseline:'0'.repeat(64)},{transport:globalThis.fetch}])a.equal((await executeFixture({...opts,...x})).status,'A11_STOP');
 a.equal(n,0);a.equal(fs.existsSync(next),false);
}));
test('A11 nonzero writes and request error retain marker without leaking comparison',async()=>{
 for(const kind of ['write','error'])await fixture(async(o,prior,next)=>{
 let n=0;const p=packet();p.result[0].meta.rows_written=1;
 const opts={...o,transport:async()=>{n++;if(kind==='error')throw Error('fictional-token');return new Response(JSON.stringify(p));}};
 const r=await executeFixture(opts);a.equal(r.status,'A11_READ_STOP');a.equal(Object.hasOwn(r,'comparison'),false);a.equal(r.markerConsumed,true);await executeFixture(opts);a.equal(n,1);a.equal(fs.readFileSync(prior,'utf8'),'CONSUMED\n');a.equal(fs.existsSync(next),true);
 });
});
test('A11 normal scope still reports partial only and live CLI stays disabled',()=>fixture(async(o)=>{
 const r=await executeFixture({...o,transport:async()=>new Response(JSON.stringify(packet()))});a.equal(r.status,'PARTIAL_OBSERVATION_ONLY');a.equal(r.fullCandidateCompared,false);a.equal(r.authorizesSync,false);
 const p=spawnSync(process.execPath,[require.resolve('../tools/r1263-a11-diagnostic.cjs'),'--owner-approved-a11-single-read'],{encoding:'utf8',timeout:3000});a.equal(p.status,1);a.match(p.stdout,/A11_LIVE_DISABLED/);
}));

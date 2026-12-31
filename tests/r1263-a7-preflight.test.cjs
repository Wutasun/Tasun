'use strict';
const {test}=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto'),{spawnSync}=require('node:child_process');
const {preflight}=require('../tools/r1263-a7-preflight.cjs');
const {runOnce}=require('../tools/r1263-d1-read-once.cjs');
function fixture(fn){
 const d=fs.mkdtempSync(path.join(os.tmpdir(),'a7-preflight-'));
 try{
 const account='a'.repeat(32),rows=Array.from({length:32},(_,i)=>({uid:'synthetic-'+i,rev:1,updatedAt:2,deleted:false}));
 const bundle=JSON.stringify({format:'r1263-local-capture-v1',resource:'official-documents',copyCount:8,exactCopies:true,journalCount:478,mutationAbsent:true,rows});
 const bytes=Buffer.from(bundle.padEnd(347451,' '));
 const baseline=crypto.createHash('sha256').update(bytes).digest('hex');
 const plan={format:'r1263-a7-local-plan-v1',account,database:'ecb1ff1d-eb3d-4fe8-ba2c-8b7cc884bd84',resource:'official-documents',captureBytes:bytes.length,captureSha256:baseline};
 fs.writeFileSync(path.join(d,'A6-local-capture.json'),bytes);
 fs.writeFileSync(path.join(d,'A7-local-plan.json'),JSON.stringify(plan));
 fn(d,account,baseline,plan);
 }finally{fs.rmSync(d,{recursive:true,force:true});}
}
test('A7 local preflight pins independently supplied digest and account, never consumes marker',()=>fixture((d,account,baseline)=>{
 const r=preflight(d,account,baseline,347451);a.equal(r.status,'A7_LOCAL_PREFLIGHT_PASS');a.equal(r.networkEnabled,false);a.equal(r.fullCandidateCompared,false);a.equal(r.markerConsumed,false);
 a.equal(fs.existsSync(path.join(d,'A7-read-once.consumed')),false);
 a.throws(()=>preflight(d,'b'.repeat(32),baseline,347451));
 a.throws(()=>preflight(d,account,'0'.repeat(64),347451));
 a.doesNotMatch(JSON.stringify(r),/synthetic-/);
}));
test('A7 preflight stops when prior marker exists or capture changes',()=>fixture((d,account,baseline)=>{
 const f=path.join(d,'A6-local-capture.json');fs.appendFileSync(f,' ');a.throws(()=>preflight(d,account,baseline,347451));fs.truncateSync(f,347451);
 fs.writeFileSync(path.join(d,'A7-read-once.consumed'),'CONSUMED');a.throws(()=>preflight(d,account,baseline,347451));
}));
test('A7 old command line entry is disabled and no implicit live fetch exists',async()=>{
 const p=spawnSync(process.execPath,[require.resolve('../tools/r1263-d1-read-once.cjs'),'--owner-approved-once','a'.repeat(32),'unused'],{encoding:'utf8',timeout:3000});a.equal(p.status,1);a.match(p.stdout,/A7_ENTRY_REQUIRED/);
 const r=await runOnce({account:'a'.repeat(32),token:'fictional',local:[{uid:'fixture',rev:1,updatedAt:2}]});a.equal(r.status,'PRECHECK_STOP');
});

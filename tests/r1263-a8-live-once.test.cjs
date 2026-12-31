'use strict';
const {test}=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto'),{spawnSync}=require('node:child_process');
const {execute}=require('../tools/r1263-a8-live-once.cjs');
const account='a'.repeat(32),approval='OWNER_APPROVED_A8_SINGLE_READ';
const cloud=Array.from({length:179},(_,i)=>({uid:'fixture-'+i,resourceKey:'official-documents',rev:1,updatedAt:2,deleted:i>=32}));
async function fixture(fn){
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'a8-fixture-'));
 try{
 const bytes=Buffer.from(JSON.stringify({format:'r1263-local-capture-v1',resource:'official-documents',copyCount:8,exactCopies:true,journalCount:478,mutationAbsent:true,rows:cloud.slice(0,32)}).padEnd(347451,' '));
 const baseline=crypto.createHash('sha256').update(bytes).digest('hex');
 fs.writeFileSync(path.join(directory,'A6-local-capture.json'),bytes);
 fs.writeFileSync(path.join(directory,'A7-local-plan.json'),JSON.stringify({format:'r1263-a7-local-plan-v1',account,database:'ecb1ff1d-eb3d-4fe8-ba2c-8b7cc884bd84',resource:'official-documents',captureBytes:bytes.length,captureSha256:baseline}));
 await fn({directory,account,baseline,approval,tokenProvider:async()=> 'fictional-token'});
 }finally{fs.rmSync(directory,{recursive:true,force:true});}
}
const packet=()=>({success:true,result:[{success:true,meta:{rows_written:0,changes:0},results:cloud.map(r=>({...r,deleted:Number(r.deleted),data:JSON.stringify(r)}))}]});
test('A8 exact request and partial output, prior marker blocks prompt and retry',()=>fixture(async opts=>{
 let calls=0,prompts=0;
 const input={...opts,tokenProvider:async()=>{prompts++;return 'fictional-token';},transport:async(url,o)=>{calls++;a.equal(url,'https://api.cloudflare.com/client/v4/accounts/'+account+'/d1/database/ecb1ff1d-eb3d-4fe8-ba2c-8b7cc884bd84/query');a.equal(o.redirect,'error');a.equal(o.method,'POST');a.deepEqual(JSON.parse(o.body),{sql:'SELECT resourceKey, uid, data, updatedAt, rev, deleted FROM tasun_rows WHERE resourceKey = ? ORDER BY uid LIMIT 5001',params:['official-documents']});return new Response(JSON.stringify(packet()));}};
 const r=await execute(input);a.equal(r.status,'PARTIAL_OBSERVATION_ONLY');a.equal(r.requests,1);a.equal(r.rowsWritten,0);a.equal(r.fullCandidateCompared,false);a.equal(r.authorizesSync,false);a.doesNotMatch(JSON.stringify(r),/fictional-token|fixture-0/);
 a.equal((await execute(input)).status,'A8_STOP');a.equal(calls,1);a.equal(prompts,1);
}));
test('A8 missing approval, wrong account or hash prevent prompt and request',()=>fixture(async opts=>{
 let n=0;const base={...opts,tokenProvider:async()=>{n++;},transport:async()=>{n++;}};
 for(const x of [{approval:''},{account:'b'.repeat(32)},{baseline:'0'.repeat(64)}])a.equal((await execute({...base,...x})).status,'A8_STOP');
 a.equal(n,0);a.equal(fs.existsSync(path.join(opts.directory,'A7-read-once.consumed')),false);
}));
test('A8 failed request retains marker and suppresses error content',()=>fixture(async opts=>{
 let n=0;const input={...opts,transport:async()=>{n++;throw Error('fictional-token');}};
 const r=await execute(input);a.equal(r.status,'A8_READ_STOP');a.equal(r.markerConsumed,true);a.doesNotMatch(JSON.stringify(r),/fictional-token/);await execute(input);a.equal(n,1);
}));
test('A8 rejects nonzero writes and wrong cloud scope',async()=>{
 for(const kind of ['write','scope'])await fixture(async opts=>{
 const p=packet();if(kind==='write')p.result[0].meta.rows_written=1;else p.result[0].results.pop();
 const r=await execute({...opts,transport:async()=>new Response(JSON.stringify(p))});a.equal(r.status,kind==='write'?'A8_READ_STOP':'A8_SCOPE_STOP');a.equal(r.markerConsumed,true);a.equal(r.authorizesSync,false);
 });
});
test('A8 CLI without approval refuses before any prompt',()=>{
 const p=spawnSync(process.execPath,[require.resolve('../tools/r1263-a8-live-once.cjs')],{encoding:'utf8',timeout:3000});a.equal(p.status,1);a.match(p.stdout,/A8_STOP/);
});

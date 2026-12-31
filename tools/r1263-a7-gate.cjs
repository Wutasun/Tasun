'use strict';
// A7 preparation only. No production account ID or private capture digest
// is committed. A separately reviewed local plan must pin both before use.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {validateBundle}=require('./r1263-local-capture.cjs');
const {runOnce}=require('./r1263-d1-read-once.cjs');
const DB='ecb1ff1d-eb3d-4fe8-ba2c-8b7cc884bd84',RESOURCE='official-documents';
const stop=()=>{throw Error('A7_PRECHECK_STOP');};
const digest=b=>crypto.createHash('sha256').update(b).digest('hex');
function prepare(plan,bytes,account){
 if(!plan||plan.format!=='r1263-a7-local-plan-v1'||plan.database!==DB||plan.resource!==RESOURCE||plan.account!==account||!/^[a-f0-9]{32}$/.test(account||'')||!/^[a-f0-9]{64}$/.test(plan.captureSha256||'')||!Buffer.isBuffer(bytes)||plan.captureBytes!==bytes.length||bytes.length>16*1024*1024||digest(bytes)!==plan.captureSha256)stop();
 const bundle=JSON.parse(bytes.toString('utf8')),rows=validateBundle(bundle);
 if(rows.length!==32||bundle.journalCount!==478||rows.some(r=>r.deleted===true||r.deleted===1))stop();
 return rows;
}
// Atomic create, no reset/retry; marker contains no secret or business data.
function consume(directory){
 const marker=path.join(directory,'A7-read-once.consumed');
 const fd=fs.openSync(marker,'wx',0o600);
 try{fs.writeFileSync(fd,'CONSUMED\n');fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
}
async function executePrepared({plan,bytes,account,directory,tokenProvider,fetchImpl}){
 try{
  const rows=prepare(plan,bytes,account);
  if(typeof fetchImpl!=='function'||fetchImpl===globalThis.fetch||typeof tokenProvider!=='function')stop();
  // This candidate deliberately permits only injected fixture transport.
  // Real transport remains disabled until separate approval and account pin.
  const token=await tokenProvider();
  consume(directory);
  let calls=0;
  const result=await runOnce({account,token,local:rows,fetchImpl:(...args)=>{
   if(++calls!==1)stop();
   return fetchImpl(...args);
  }});
  if(result.status!=='OBSERVATION_ONLY')return {status:'A7_READ_STOP',authorizesSync:false};
  const c=result.comparison;
  if(c.cloudTotal!==179||c.matched!==32||c.localOnly!==0||c.cloudOnly!==147||c.completeUidCoverage!==false)return {status:'A7_SCOPE_STOP',authorizesSync:false};
  return {status:'PARTIAL_OBSERVATION_ONLY',fixtureTransport:true,authorizesSync:false,fullCandidateCompared:false,comparison:c};
 }catch(_){return {status:'A7_PRECHECK_STOP',authorizesSync:false};}
}
module.exports={prepare,consume,executePrepared};

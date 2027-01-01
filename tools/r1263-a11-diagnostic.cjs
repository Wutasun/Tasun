'use strict';
// A12: live CLI requires separate explicit owner approval; never run in CI.
// A9 evidence must already exist and is never modified. A11 consumes a distinct
// marker in the same local capture directory, before any credential callback.
const fs=require('node:fs'),path=require('node:path');
const {prepare}=require('./r1263-a7-gate.cjs');
const {runOnce,windowsHiddenToken,hiddenToken}=require('./r1263-d1-read-once.cjs');
const https=require('node:https'),{Readable}=require('node:stream');
const DB='ecb1ff1d-eb3d-4fe8-ba2c-8b7cc884bd84';
const SQL='SELECT resourceKey, uid, data, updatedAt, rev, deleted FROM tasun_rows WHERE resourceKey = ? ORDER BY uid LIMIT 5001';
const stop=()=>{throw Error('A11_STOP');};
function readRegular(file,max){
 const before=fs.lstatSync(file);
 if(!before.isFile()||before.isSymbolicLink()||before.size<1||before.size>max)stop();
 const bytes=fs.readFileSync(file),after=fs.lstatSync(file);
 if(!after.isFile()||after.isSymbolicLink()||bytes.length!==before.size||after.size!==before.size||after.mtimeMs!==before.mtimeMs||after.ino!==before.ino)stop();
 return bytes;
}
function load(directory,account,baseline){
 if(typeof directory!=='string'||!path.isAbsolute(directory)||!/^[a-f0-9]{64}$/.test(baseline||''))stop();
 const d=fs.lstatSync(directory);if(!d.isDirectory()||d.isSymbolicLink())stop();
 const prior=path.join(directory,'A7-read-once.consumed');
 if(!readRegular(prior,64).equals(Buffer.from('CONSUMED\n')))stop();
 const marker=path.join(directory,'A11-read-once.consumed');
 try{fs.lstatSync(marker);stop();}catch(e){if(e.code!=='ENOENT')throw e;}
 const plan=JSON.parse(readRegular(path.join(directory,'A7-local-plan.json'),8192).toString('utf8'));
 const bytes=readRegular(path.join(directory,'A6-local-capture.json'),347451);
 if(plan.captureSha256!==baseline||plan.captureBytes!==347451||bytes.length!==347451)stop();
 return {rows:prepare(plan,bytes,account),marker};
}
function consume(marker){
 const fd=fs.openSync(marker,'wx',0o600);
 try{fs.writeFileSync(fd,'CONSUMED\n');fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
}
function preflight(directory,account,baseline){
 const {rows}=load(directory,account,baseline);
 return {status:'A11_LOCAL_PREFLIGHT_PASS',rows:rows.length,priorMarkerPreserved:true,markerConsumed:false,networkEnabled:false,authorizesSync:false};
}
async function executeInternal({directory,account,baseline,approval,tokenProvider,transport}={},live=false){
 let token='',consumed=false,calls=0;
 try{
  if(typeof tokenProvider!=='function'||typeof transport!=='function'||transport===globalThis.fetch)stop();
  if(live){if(approval!=='OWNER_APPROVED_A12_SINGLE_READ'||account==='a'.repeat(32)||transport!==nativeOnce)stop();}
  else if(approval!=='A11_FIXTURE_ONLY'||account!=='a'.repeat(32))stop();
  const {rows,marker}=load(directory,account,baseline);
  consume(marker);consumed=true;
  token=await tokenProvider();
  if(live?token==='fictional-token':token!=='fictional-token')stop();
  const result=await runOnce({account,token,local:rows,fetchImpl:(url,opt)=>{
   if(calls!==0||url!=='https://api.cloudflare.com/client/v4/accounts/'+account+'/d1/database/'+DB+'/query'||opt.method!=='POST'||opt.redirect!=='error'||opt.body!==JSON.stringify({sql:SQL,params:['official-documents']}))stop();
   calls++;
   return transport(url,opt);
  }});
  if(result.status!=='OBSERVATION_ONLY'||result.rowsWritten!==0||calls!==1)return {status:'A11_READ_STOP',markerConsumed:consumed,requests:calls,authorizesSync:false};
  return formatObservation(result.comparison,consumed,calls);
 }catch(_){return {status:'A11_STOP',markerConsumed:consumed,requests:calls,authorizesSync:false};}
 finally{token='';}
}
function formatObservation(c,consumed,calls){
  const scopeMismatch=[];
  if(c.cloudTotal!==179)scopeMismatch.push('CLOUD_TOTAL');
  if(c.matched!==32)scopeMismatch.push('MATCHED');
  if(c.localOnly!==0)scopeMismatch.push('LOCAL_ONLY');
  if(c.cloudOnly!==147)scopeMismatch.push('CLOUD_ONLY');
  if(c.completeUidCoverage!==false)scopeMismatch.push('COMPLETE_UID_COVERAGE');
  {
   const comparison={};
   for(const k of ['localTotal','cloudTotal','matched','localOnly','cloudOnly','exact','counterOnly','attachmentGuardDifference','versionDifference','identityDifference','deletedDifference','historyDifference','otherDifference']){
    if(!Number.isSafeInteger(c[k])||c[k]<0)stop();comparison[k]=c[k];
   }
   comparison.completeUidCoverage=c.completeUidCoverage===true;
   comparison.attachmentTypes={};
   for(const k of ['added','removed','changed','documentBindingChanged','activityChanged','ambiguous','invalid']){
    const n=c.attachmentTypes?.[k];if(!Number.isSafeInteger(n)||n<0)stop();comparison.attachmentTypes[k]=n;
   }
   return {status:scopeMismatch.length?'A11_SCOPE_STOP':'PARTIAL_OBSERVATION_ONLY',markerConsumed:consumed,requests:calls,rowsWritten:0,fullCandidateCompared:false,authorizesSync:false,scopeMismatch,comparison};
  }
}
// Native HTTPS sends exactly one request; HTTP redirects are rejected, never followed.
function nativeOnce(url,opt,requestImpl=https.request){
 return new Promise((resolve,reject)=>{
  const req=requestImpl(url,{method:'POST',headers:opt.headers,agent:false,signal:opt.signal,rejectUnauthorized:true},res=>{
   if(res.statusCode!==200){res.destroy();reject(Error('HTTP_STOP'));return;}
   resolve({ok:true,body:Readable.toWeb(res)});
  });
  req.once('error',reject);req.end(opt.body);
 });
}
function executeFixture(opts){return executeInternal(opts,false);}
async function main(){
 const [flag,directory,account,baseline]=process.argv.slice(2);
 try{
  if(process.argv.length!==6)stop();
  if(flag==='--preflight-only'){console.log(JSON.stringify(preflight(directory,account,baseline)));return;}
  if(flag!=='--owner-approved-a12-single-read'||!process.stdin.isTTY)stop();
  const result=await executeInternal({directory,account,baseline,approval:'OWNER_APPROVED_A12_SINGLE_READ',tokenProvider:()=>process.platform==='win32'?windowsHiddenToken():hiddenToken(),transport:nativeOnce},true);
  console.log(JSON.stringify(result));if(result.status!=='PARTIAL_OBSERVATION_ONLY')process.exitCode=1;
 }catch(_){console.log(JSON.stringify({status:'A11_LIVE_DISABLED',authorizesSync:false}));process.exitCode=1;}
}
module.exports={preflight,executeFixture,nativeOnce};
if(require.main===module)main();

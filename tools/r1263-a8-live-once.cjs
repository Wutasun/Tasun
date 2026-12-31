'use strict';
// A8: separate owner approval is required for real execution.
// No production account or capture hash is stored in GitHub.
const fs=require('node:fs'),path=require('node:path'),https=require('node:https'),{Readable}=require('node:stream');
const {prepare,consume}=require('./r1263-a7-gate.cjs');
const {runOnce,windowsHiddenToken,hiddenToken}=require('./r1263-d1-read-once.cjs');
const {preflight}=require('./r1263-a7-preflight.cjs');
const stop=()=>{throw Error('A8_STOP');};
const DB='ecb1ff1d-eb3d-4fe8-ba2c-8b7cc884bd84';
const SQL='SELECT resourceKey, uid, data, updatedAt, rev, deleted FROM tasun_rows WHERE resourceKey = ? ORDER BY uid LIMIT 5001';
// One native HTTPS request, no redirect or retry agent, bounded by caller signal.
function nativeOnce(url,opt){
 return new Promise((resolve,reject)=>{
  const req=https.request(url,{method:'POST',headers:opt.headers,agent:false,signal:opt.signal,rejectUnauthorized:true},res=>{
   if(res.statusCode!==200){res.destroy();reject(Error('HTTP_STOP'));return;}
   resolve({ok:true,body:Readable.toWeb(res)});
  });
  req.once('error',reject);req.end(opt.body);
 });
}
function load(directory,account,baseline){
 preflight(directory,account,baseline,347451);
 const plan=JSON.parse(fs.readFileSync(path.join(directory,'A7-local-plan.json'),'utf8'));
 const bytes=fs.readFileSync(path.join(directory,'A6-local-capture.json'));
 if(plan.captureSha256!==baseline||plan.captureBytes!==347451)stop();
 const rows=prepare(plan,bytes,account);
 return {rows,plan};
}
async function execute({directory,account,baseline,approval,tokenProvider,transport}={}){
 let token='',consumed=false,calls=0;
 try{
  if(approval!=='OWNER_APPROVED_A8_SINGLE_READ'||typeof tokenProvider!=='function'||typeof transport!=='function')stop();
  const {rows}=load(directory,account,baseline);
  consume(directory);consumed=true;
  token=await tokenProvider();
  const result=await runOnce({account,token,local:rows,fetchImpl:(url,opt)=>{
   if(calls!==0||url!=='https://api.cloudflare.com/client/v4/accounts/'+account+'/d1/database/'+DB+'/query'||opt.method!=='POST'||opt.redirect!=='error'||opt.body!==JSON.stringify({sql:SQL,params:['official-documents']}))stop();
   calls++;
   return transport(url,opt);
  }});
  if(result.status!=='OBSERVATION_ONLY'||result.rowsWritten!==0||calls!==1)return {status:'A8_READ_STOP',markerConsumed:consumed,requests:calls,authorizesSync:false};
  const c=result.comparison;
  if(c.cloudTotal!==179||c.matched!==32||c.localOnly!==0||c.cloudOnly!==147||c.completeUidCoverage!==false)return {status:'A8_SCOPE_STOP',markerConsumed:consumed,requests:calls,authorizesSync:false};
  return {status:'PARTIAL_OBSERVATION_ONLY',markerConsumed:consumed,requests:calls,rowsWritten:0,fullCandidateCompared:false,authorizesSync:false,comparison:c};
 }catch(_){return {status:'A8_STOP',markerConsumed:consumed,requests:calls,authorizesSync:false};}
 finally{token='';}
}
async function main(){
 const [flag,directory,account,baseline]=process.argv.slice(2);
 if(process.argv.length!==6||flag!=='--owner-approved-a8-single-read'||!process.stdin.isTTY){console.log(JSON.stringify({status:'A8_STOP',authorizesSync:false}));process.exitCode=1;return;}
 const result=await execute({directory,account,baseline,approval:'OWNER_APPROVED_A8_SINGLE_READ',tokenProvider:()=>process.platform==='win32'?windowsHiddenToken():hiddenToken(),transport:nativeOnce});
 console.log(JSON.stringify(result));if(result.status!=='PARTIAL_OBSERVATION_ONLY')process.exitCode=1;
}
module.exports={execute};
if(require.main===module)main();

'use strict';
// A7 local preflight. This executable cannot make a network request, prompt
// for a token, or consume the live one-attempt marker. Future live activation
// requires a separately approved, reviewed candidate.
const fs=require('node:fs'),path=require('node:path');
const {prepare}=require('./r1263-a7-gate.cjs');
const stop=()=>{throw Error('A7_LOCAL_STOP');};
function readRegular(file,max){
 const before=fs.lstatSync(file);
 if(!before.isFile()||before.isSymbolicLink()||before.size<1||before.size>max)stop();
 const bytes=fs.readFileSync(file);
 const after=fs.lstatSync(file);
 if(!after.isFile()||after.isSymbolicLink()||before.size!==bytes.length||after.size!==before.size||after.mtimeMs!==before.mtimeMs||after.ino!==before.ino)stop();
 return bytes;
}
function preflight(directory,account,baseline,expectedBytes){
 if(typeof directory!=='string'||!path.isAbsolute(directory)||typeof baseline!=='string'||!/^[a-f0-9]{64}$/.test(baseline)||expectedBytes!==347451)stop();
 const d=fs.lstatSync(directory);
 if(!d.isDirectory()||d.isSymbolicLink())stop();
 const marker=path.join(directory,'A7-read-once.consumed');
 try{fs.lstatSync(marker);stop();}catch(e){if(e.code!=='ENOENT')throw e;}
 const plan=JSON.parse(readRegular(path.join(directory,'A7-local-plan.json'),8192).toString('utf8'));
 if(plan.captureSha256!==baseline||plan.captureBytes!==expectedBytes)stop();
 const bytes=readRegular(path.join(directory,'A6-local-capture.json'),16*1024*1024);
 const rows=prepare(plan,bytes,account);
 return {status:'A7_LOCAL_PREFLIGHT_PASS',rows:rows.length,copyCount:8,journalCount:478,expectedCloudTotal:179,expectedOverlap:32,fullCandidateCompared:false,authorizesSync:false,networkEnabled:false,markerConsumed:false};
}
if(require.main===module){
 try{
  const [flag,dir,account,baseline,size]=process.argv.slice(2);
  if(process.argv.length!==7||flag!=='--preflight-only')stop();
  console.log(JSON.stringify(preflight(dir,account,baseline,Number(size))));
 }catch(_){console.log(JSON.stringify({status:'A7_LOCAL_STOP',authorizesSync:false,networkEnabled:false}));process.exitCode=1;}
}
module.exports={preflight};

'use strict';
// A5: local operator only. No automatic execution on import, no secrets on disk.
// A separate explicit owner approval is required before any real request.
const {compareOffline}=require('./r1263-offline-diff.cjs');
const {validateBundle}=require('./r1263-local-capture.cjs');
const DB='ecb1ff1d-eb3d-4fe8-ba2c-8b7cc884bd84',RESOURCE='official-documents';
const SQL='SELECT resourceKey, uid, data, updatedAt, rev, deleted FROM tasun_rows WHERE resourceKey = ? ORDER BY uid LIMIT 5001';
const MAX_BYTES=16*1024*1024;
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const version=x=>Number.isSafeInteger(x)&&x>0;
const stop=()=>{throw Error('INVALID_INPUT');};
function adaptRows(rows){
 if(!Array.isArray(rows)||rows.length===0||rows.length>5000)stop();
 const seen=new Set();
 return rows.map(r=>{
  if(!object(r)||r.resourceKey!==RESOURCE||typeof r.uid!=='string'||!r.uid.trim()||seen.has(r.uid)||!version(r.rev)||!version(r.updatedAt)||![0,1].includes(r.deleted)||typeof r.data!=='string')stop();
  const d=JSON.parse(r.data);
  if(!object(d)||Object.hasOwn(d,'uid')&&d.uid!==r.uid||Object.hasOwn(d,'resourceKey')&&d.resourceKey!==RESOURCE||Object.hasOwn(d,'rev')&&d.rev!==r.rev||Object.hasOwn(d,'updatedAt')&&d.updatedAt!==r.updatedAt||Object.hasOwn(d,'deleted')&&d.deleted!==Boolean(r.deleted))stop();
  seen.add(r.uid);
  return {...d,resourceKey:RESOURCE,uid:r.uid,rev:r.rev,updatedAt:r.updatedAt,deleted:Boolean(r.deleted)};
 });
}
function validateLocal(local){
 if(!Array.isArray(local)||!local.length||local.length>5000)return false;
 const seen=new Set();
 for(const r of local){
  if(!object(r)||typeof r.uid!=='string'||!r.uid.trim()||seen.has(r.uid)||!version(r.rev)||!version(r.updatedAt)||Object.hasOwn(r,'resourceKey')&&r.resourceKey!==RESOURCE)return false;
  seen.add(r.uid);
 }
 return true;
}
async function readBounded(res){
 if(!res.body)stop();
 const reader=res.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});
 let size=0,text='';
 try{
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_BYTES)stop();text+=decoder.decode(value,{stream:true});}
  return JSON.parse(text+decoder.decode());
 }finally{try{await reader.cancel();}catch(_){}reader.releaseLock();}
}
async function runOnce({account,token,local,fetchImpl=globalThis.fetch}={}){
 const denied={status:'PRECHECK_STOP',authorizesSync:false};
 if(typeof account!=='string'||!/^[a-f0-9]{32}$/i.test(account)||typeof token!=='string'||!token||token.length>512||!/^[A-Za-z0-9_-]+$/.test(token)||!validateLocal(local)||typeof fetchImpl!=='function')return denied;
 let header='Bearer '+token;token='';
 try{
  const response=await fetchImpl('https://api.cloudflare.com/client/v4/accounts/'+account+'/d1/database/'+DB+'/query',{
   method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(30000),
   headers:{Authorization:header,'Content-Type':'application/json'},
   body:JSON.stringify({sql:SQL,params:[RESOURCE]})
  });
  if(!response.ok){try{await response.body?.cancel();}catch(_){}stop();}
  const p=await readBounded(response);
  if(p?.success!==true||!Array.isArray(p.result)||p.result.length!==1)stop();
  const result=p.result[0];
  if(result?.success!==true||result.meta?.rows_written!==0||result.meta?.changes!==0)stop();
  const cloud=adaptRows(result.results);
  const comparison=compareOffline(local,cloud);
  if(comparison.status!=='OBSERVATION_ONLY'||comparison.invalid)stop();
  return {status:'OBSERVATION_ONLY',rowsWritten:0,authorizesSync:false,comparison};
 }catch(_){return {status:'READ_STOP',authorizesSync:false};}
 finally{header='';}
}
// Interactive secret input requires a real terminal. No argv/env secret fallback.
function hiddenToken(input=process.stdin,output=process.stderr,timeoutMs=60000){
 return new Promise((resolve,reject)=>{
  if(!input.isTTY||typeof input.setRawMode!=='function'){reject(Error('TTY_REQUIRED'));return;}
  let chars=[],done=false,previous=input.isRaw;
  const finish=(ok)=>{
   if(done)return;done=true;clearTimeout(timer);input.removeListener('data',onData);input.removeListener('end',cancel);input.removeListener('error',cancel);
   try{input.setRawMode(Boolean(previous));}catch(_){}input.pause();output.write('\n');
   const token=ok?chars.join(''):'';chars.fill('');chars=[];
   if(ok&&token)resolve(token);else reject(Error('INPUT_STOP'));
  };
  const cancel=()=>finish(false);
  const onData=chunk=>{
   for(const c of chunk.toString('utf8')){
    if(c==='\u0003'||c==='\u0004'||c==='\u001b'){finish(false);return;}
    if(c==='\r'||c==='\n'){finish(true);return;}
    if(c==='\b'||c==='\u007f'){chars.pop();continue;}
    if(!/^[A-Za-z0-9_-]$/.test(c)||chars.length>=512){finish(false);return;}chars.push(c);
   }
  };
  const timer=setTimeout(cancel,timeoutMs);
  try{output.write('D1 Read token (hidden): ');input.setRawMode(true);input.on('data',onData);input.once('end',cancel);input.once('error',cancel);input.resume();}catch(_){finish(false);}
 });
}
// Windows native prompt: the secret is entered into Read-Host -AsSecureString.
// Only the child stdout pipe carries the converted token. No argv/env/file
// secret transfer, no shell, and no retry or fallback on cancellation.
function windowsHiddenToken(spawnImpl=require('node:child_process').spawn,timeoutMs=60000){
 return new Promise((resolve,reject)=>{
  let child,done=false,buf=Buffer.alloc(0),timer;
  const finish=(ok)=>{
   if(done)return;done=true;clearTimeout(timer);
   let value='';
   if(ok){value=buf.toString('ascii').trim();ok=/^[A-Za-z0-9_-]{1,512}$/.test(value);}
   buf.fill(0);buf=Buffer.alloc(0);
   if(ok)resolve(value);else reject(Error('INPUT_STOP'));
  };
  const script="$ErrorActionPreference='Stop'; $s=$null; $p=[IntPtr]::Zero; try { $s=Read-Host 'D1 Read token (hidden)' -AsSecureString; $p=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($s); [Console]::Out.Write([Runtime.InteropServices.Marshal]::PtrToStringBSTR($p)) } finally { if($p -ne [IntPtr]::Zero){[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($p)}; if($null -ne $s){$s.Dispose()} }";
  try{
   const exe=require('node:path').join(process.env.SystemRoot||'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe');
   child=spawnImpl(exe,['-NoLogo','-NoProfile','-Command',script],{shell:false,stdio:['inherit','pipe','inherit'],windowsHide:false});
   timer=setTimeout(()=>{try{child.kill();}catch(_){}finish(false);},timeoutMs);
   child.stdout.on('data',chunk=>{if(done)return;const next=Buffer.concat([buf,chunk]);buf.fill(0);buf=next;if(buf.length>1024){try{child.kill();}catch(_){}finish(false);}});
   child.once('error',()=>finish(false));child.once('close',c=>finish(c===0));
  }catch(_){finish(false);}
 });
}
async function main(){
 // No default run, no shell/environment credential support. Read only an
 // operator-provided private local JSON array; do not create a snapshot here.
 let token='',local=null;
 try{
  const [flag,account,file]=process.argv.slice(2);
  if(process.argv.length!==5||flag!=='--owner-approved-once'||!/^[a-f0-9]{32}$/i.test(account||'')||!file||!process.stdin.isTTY)stop();
  const fs=require('node:fs');const stat=fs.statSync(file);if(!stat.isFile()||stat.size>MAX_BYTES)stop();
  local=validateBundle(JSON.parse(fs.readFileSync(file,'utf8')));if(!validateLocal(local))stop();
  token=await (process.platform==='win32'?windowsHiddenToken():hiddenToken());
  const result=await runOnce({account,token,local});
  token='';local=null;console.log(JSON.stringify(result));
  if(result.status!=='OBSERVATION_ONLY')process.exitCode=1;
 }catch(_){console.log(JSON.stringify({status:'PRECHECK_STOP',authorizesSync:false}));process.exitCode=1;}
 finally{token='';local=null;}
}
module.exports={runOnce,adaptRows,hiddenToken,windowsHiddenToken};
if(require.main===module)main();

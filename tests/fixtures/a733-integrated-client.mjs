// A-7-33 end-to-end Windows PowerShell 5.1 -> Python -> curl, loopback only.
import assert from 'node:assert/strict';
import http from 'node:http';
import {readFileSync} from 'node:fs';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const exec=promisify(execFile);
const token='fictional.fixture.only';
const poison='NEVER_PRINT_FIXTURE_RAW_734';
const path='/api/tasun/official-documents/dataset-readonly';
const origin='https://tasun-auth-roster-preview.tasun-g3-pr104-preview.pages.dev';
const baseline='4dc9480c-fe99-4e6a-b0ca-a05f27f62389';
const newVersion='12345678-1234-1234-1234-123456789abc';
const counts=Object.fromEntries('documents activeDocuments deletedDocuments optionRows activeOptionRows optionRecords deletedOptionRecords stages deletedStages legacyFalseStages projectedDocuments projectedOptionRows'.split(' ').map(k=>[k,0]));
Object.assign(counts,{documents:2,activeDocuments:2,projectedDocuments:2});
const anomalies=Object.fromEntries('invalidRows duplicateUid identityMismatch invalidVersion invalidDeleted invalidItem duplicateItem invalidStage duplicateStageUid invalidStageVersion invalidOption projectionLoss'.split(' ').map(k=>[k,0]));
let mode='success', hits=[], redirectHits=0;
const server=http.createServer((req,res)=>{
 const chunks=[];
 req.on('data',x=>chunks.push(x));
 req.on('end',()=>{
  if(req.url==='/forbidden-redirect'){redirectHits++;res.end();return;}
  hits.push({method:req.method,url:req.url,origin:req.headers.origin,tokenMatch:req.headers.authorization==='Bearer '+token,cl:req.headers['content-length'],te:req.headers['transfer-encoding'],bodyBytes:Buffer.concat(chunks).length});
  let status=200, cache='no-store', body={ok:true,readOnly:true,scope:'STAGING_CLOUD_SNAPSHOT_ONLY',snapshotsEqual:true,counts,anomalies,raw:poison};
  if(mode==='disabled'){status=503;body={ok:false,error:'DIAGNOSTIC_DISABLED'};}
  if(mode==='authority'){status=403;body={ok:false,error:'AUTHORITY_UNCONFIRMED'};}
  if(mode==='review'){status=409;body={...body,ok:false,anomalies:{...anomalies,duplicateItem:1}};}
  if(mode==='unknown'){status=400;body={ok:false,error:poison};}
  if(mode==='bad-json'){body=poison;}
  if(mode==='bad-cache'){cache='public, max-age=60';}
  if(mode==='bad-count'){body={...body,counts:{...counts,documents:poison}};}
  if(mode==='redirect'){status=302;res.setHeader('Location','/forbidden-redirect');body={error:poison};}
  if(mode==='disconnect'){req.socket.destroy();return;}
  res.writeHead(status,{'Content-Type':'application/json','Cache-Control':cache});
  res.end(typeof body==='string'?body:JSON.stringify(body));
 });
});
await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
const url='http://127.0.0.1:'+server.address().port+path;
const original=readFileSync('tools/tasun-a733-diagnostic-client.ps1','utf8');
const realUrl='https://tasun-worker-staging.wutasun.workers.dev'+path;
assert.equal(original.split(realUrl).length,2);
assert.equal(original.split("'--proto', '=https'").length,2);
const local=original.replace(realUrl,url).replace("'--proto', '=https'","'--proto', '=http'").replace("'--noproxy', 'tasun-worker-staging.wutasun.workers.dev'","'--noproxy', '127.0.0.1'");
assert.ok(!local.includes(realUrl));
assert.ok(local.includes("'--proto', '=http'"));
const ps=async(body,source=local)=>{
 const prelude=[
 "$ErrorActionPreference = 'Stop'",
 "$global:TasunA730Attempted = $true",
 "$global:TasunA732Attempted = $true",
 "function New-FictionalSecure([string]$value) { $secret=[Security.SecureString]::new(); foreach($ch in $value.ToCharArray()) { $secret.AppendChar($ch) }; $secret.MakeReadOnly(); return $secret }",
 "$global:TasunA729Session = @{Token=(New-FictionalSecure '"+token+"');ExpiresUtc=[datetime]::UtcNow.AddHours(3)}"
 ].join('\n');
 const trailer="\nWrite-Host ('ATTEMPTED: ' + [bool]$global:TasunA734Attempted)\nWrite-Host ('PRIOR_MARKS: ' + ($global:TasunA730Attempted -and $global:TasunA732Attempted))";
 let stdout,stderr;
 try { ({stdout,stderr}=await exec('powershell.exe',['-NoLogo','-NoProfile','-NonInteractive','-EncodedCommand',Buffer.from(prelude+'\n'+source+'\n'+body+trailer,'utf16le').toString('base64')],{timeout:65000,maxBuffer:1024*1024})); } catch { throw Error('WINDOWS_FIXTURE_PROCESS_FAILED'); }
 assert.ok(!stdout.includes(token)&&!stderr.includes(token)&&!stdout.includes(poison)&&!stderr.includes(poison),'no credential or raw body output');
 assert.match(stdout,/PRIOR_MARKS: True/);
 return stdout;
};
const prep="Initialize-TasunA734Client -IsolationConfirmation 'STAGING BASELINE DISABLED AND IDLE CONFIRMED'";
const invoke=v=>"$v = '"+v+"'\n$w = $global:TasunA734Prepared\n$confirm = 'CONFIRMED STAGING 100% FOUR FLAGS D1 ACCESS IDLE ' + $v + ' ' + $w.Start + ' ' + $w.End\nInvoke-TasunA734Client -EnabledVersion $v -Confirmation $confirm";
let passed=0;
const test=async(name,body,{expect,requests=0,response='success',attempted=requests>0}={})=>{
 mode=response;hits=[];
 const out=await ps(body);
 assert.match(out,expect,name);
 assert.match(out,new RegExp('ATTEMPTED: '+(attempted?'True':'False')),name);
 assert.equal(hits.length,requests,name);
 for(const hit of hits)assert.deepEqual(hit,{method:'POST',url:path,origin,tokenMatch:true,cl:undefined,te:undefined,bodyBytes:0});
 assert.equal(redirectHits,0);
 passed++;console.log('PASS',name,'requests='+requests);
};
try{
 // Definitions alone must never run a client.
 await test('definitions inert','',{expect:/ATTEMPTED: False/});
 await test('preparation rejects YES',"Initialize-TasunA734Client -IsolationConfirmation YES",{expect:/PREPARE_STOP: ISOLATION/});
 await test('preparation no network',prep,{expect:/PREPARED: PASS[\s\S]*NO HTTP REQUEST SENT/});
 await test('invoke without preparation',invoke(newVersion),{expect:/CLIENT_STOP_STAGE: PREPARED/});
 await test('early YES cannot send',prep+"\nInvoke-TasunA734Client -EnabledVersion '"+newVersion+"' -Confirmation YES",{expect:/CLIENT_STOP_STAGE: SETTINGS_EVIDENCE/});
 await test('baseline version rejected',prep+'\n'+invoke(baseline),{expect:/CLIENT_STOP_STAGE: SETTINGS_EVIDENCE/});
 await test('short version rejected',prep+'\n'+invoke('12345678'),{expect:/CLIENT_STOP_STAGE: SETTINGS_EVIDENCE/});
 await test('expired session rejected',prep+"\n$global:TasunA729Session.ExpiresUtc=[datetime]::UtcNow.AddMinutes(-1)\n"+invoke(newVersion),{expect:/CLIENT_STOP_STAGE: SESSION_WINDOW/});
 await test('bad token rejected',prep+"\n$global:TasunA729Session.Token=New-FictionalSecure 'invalid'\n"+invoke(newVersion),{expect:/CLIENT_STOP_STAGE: TOKEN_FORMAT/});
 await test('success one shot and second blocked',prep+'\n'+invoke(newVersion)+'\n'+invoke(newVersion),{expect:/HTTP_STATUS: 200[\s\S]*DATASET CHECK: PASS[\s\S]*CLIENT_STOP_STAGE: PREPARED/,requests:1});
 await test('disabled rejection preserves status',prep+'\n'+invoke(newVersion),{expect:/HTTP_STATUS: 503[\s\S]*ERROR_CODE: DIAGNOSTIC_DISABLED[\s\S]*PYTHON_STOP_STAGE: SERVER_REJECTION/,requests:1,response:'disabled'});
 await test('authority rejection preserves status',prep+'\n'+invoke(newVersion),{expect:/HTTP_STATUS: 403[\s\S]*ERROR_CODE: AUTHORITY_UNCONFIRMED/,requests:1,response:'authority'});
 await test('anomaly review',prep+'\n'+invoke(newVersion),{expect:/HTTP_STATUS: 409[\s\S]*TOTAL_ANOMALIES: 1[\s\S]*DATASET CHECK: REVIEW/,requests:1,response:'review'});
 await test('unrecognized error sanitized',prep+'\n'+invoke(newVersion),{expect:/HTTP_STATUS: 400[\s\S]*PYTHON_STOP_STAGE: SUMMARY/,requests:1,response:'unknown'});
 await test('non JSON sanitized',prep+'\n'+invoke(newVersion),{expect:/HTTP_STATUS: 200[\s\S]*PYTHON_STOP_STAGE: JSON/,requests:1,response:'bad-json'});
 await test('cache rejection',prep+'\n'+invoke(newVersion),{expect:/HTTP_STATUS: 200[\s\S]*PYTHON_STOP_STAGE: HTTP_HEADERS/,requests:1,response:'bad-cache'});
 await test('malformed count sanitized',prep+'\n'+invoke(newVersion),{expect:/HTTP_STATUS: 200[\s\S]*PYTHON_STOP_STAGE: SUMMARY/,requests:1,response:'bad-count'});
 await test('redirect not followed',prep+'\n'+invoke(newVersion),{expect:/HTTP_STATUS: 302[\s\S]*PYTHON_STOP_STAGE: SUMMARY/,requests:1,response:'redirect'});
 await test('connection drop no retry',prep+'\n'+invoke(newVersion),{expect:/HTTP_STATUS: 0[\s\S]*PYTHON_STOP_STAGE: CURL_EXIT/,requests:1,response:'disconnect'});
 console.log('A733_INTEGRATED_PASS '+passed+'/'+passed);
}finally{await new Promise(resolve=>server.close(resolve));}

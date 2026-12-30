// Windows PowerShell 5.1 and curl against the actual local workerd HTTP ingress.
import {createRequire} from 'node:module';
import {execFile,spawn} from 'node:child_process';
import {promisify} from 'node:util';
import assert from 'node:assert/strict';
import path from 'node:path';
import os from 'node:os';
import net from 'node:net';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
const exec=promisify(execFile);
const req=createRequire(path.join(process.env.A731_RUNTIME,'package.json'));
const localRequire=createRequire(req.resolve('wrangler/package.json'));
const {build}=localRequire('esbuild');
const workerd=localRequire.resolve('@cloudflare/workerd-windows-64/bin/workerd.exe');
const temp=mkdtempSync(path.join(os.tmpdir(),'a731-'));
await build({entryPoints:[path.resolve('tests/fixtures/a731-ingress-worker.mjs')],bundle:true,format:'esm',platform:'neutral',outfile:path.join(temp,'fixture.mjs')});
const reservation=net.createServer();
await new Promise((resolve,reject)=>{reservation.once('error',reject);reservation.listen(0,'127.0.0.1',resolve);});
const port=reservation.address().port;
await new Promise(resolve=>reservation.close(resolve));
writeFileSync(path.join(temp,'config.capnp'),`using Workerd = import "/workerd/workerd.capnp";
const config :Workerd.Config = (
 services = [(name="main",worker=(modules=[(name="fixture.mjs",esModule=embed "fixture.mjs")],compatibilityDate="2026-02-14"))],
 sockets = [(name="http",address="127.0.0.1:${port}",http=(),service="main")]
);`);
const server=spawn(workerd,['serve',path.join(temp,'config.capnp')],{stdio:['ignore','pipe','pipe'],windowsHide:true});
let serverError=null;
server.on('error',e=>{serverError=e;});
server.stdout.on('data',b=>process.stdout.write(b));
server.stderr.on('data',b=>process.stderr.write(b));
try{
 let ready=false;
 for(let i=0;i<100;i++){
  if(serverError||server.exitCode!==null)throw Error('LOCAL_WORKERD_START_FAILED');
  ready=await new Promise(resolve=>{const s=net.connect(port,'127.0.0.1');s.once('connect',()=>{s.destroy();resolve(true);});s.once('error',()=>{s.destroy();resolve(false);});});
  if(ready)break;
  await new Promise(resolve=>setTimeout(resolve,100));
 }
 assert.ok(ready,'loopback listener ready');
 const url='http://127.0.0.1:'+port+'/api/tasun/official-documents/dataset-readonly';
 const origin='https://tasun-auth-roster-preview.tasun-g3-pr104-preview.pages.dev';
 const ps=async(mode)=>{
  const script=`
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Net.Http
$handler = [System.Net.Http.HttpClientHandler]::new()
$handler.AllowAutoRedirect = $false
$handler.UseCookies = $false
$handler.UseDefaultCredentials = $false
$handler.UseProxy = $false
$client = [System.Net.Http.HttpClient]::new($handler)
$client.Timeout = [TimeSpan]::FromSeconds(15)
$request = [System.Net.Http.HttpRequestMessage]::new([System.Net.Http.HttpMethod]::Post, '${url}')
$request.Headers.Add('Origin', '${origin}')
if ('${mode}' -eq 'zero') { $request.Content = [System.Net.Http.ByteArrayContent]::new([byte[]]@()) }
if ('${mode}' -eq 'nonempty') { $request.Content = [System.Net.Http.StringContent]::new('{}') }
try { $res = $client.SendAsync($request).GetAwaiter().GetResult(); $res.Content.ReadAsStringAsync().GetAwaiter().GetResult() }
finally { $request.Dispose(); $client.Dispose() }
`;
  return JSON.parse((await exec('powershell.exe',['-NoLogo','-NoProfile','-NonInteractive','-EncodedCommand',Buffer.from(script,'utf16le').toString('base64')],{timeout:25000})).stdout.trim());
 };
 const curl=async(args=[])=>JSON.parse((await exec('curl.exe',['-q','--noproxy','*','-sS','--max-time','15','-X','POST','-H','Origin: '+origin,...args,url],{timeout:25000})).stdout);
 const curlStdin=async()=>{
  const script=`
$ErrorActionPreference = 'Stop'
$p = [System.Diagnostics.Process]::new()
$p.StartInfo.FileName = 'curl.exe'
$p.StartInfo.Arguments = '-q --noproxy 127.0.0.1 --http1.1 -sS --max-time 15 --config -'
$p.StartInfo.UseShellExecute = $false
$p.StartInfo.RedirectStandardInput = $true
$p.StartInfo.RedirectStandardOutput = $true
$p.StartInfo.RedirectStandardError = $true
$p.StartInfo.CreateNoWindow = $true
try {
    if (!$p.Start()) { throw 'START_FAILED' }
    $out = $p.StandardOutput.ReadToEndAsync()
    $err = $p.StandardError.ReadToEndAsync()
    $cfg = @(
      'url = "${url}"'
      'request = "POST"'
      'header = "Origin: ${origin}"'
      'header = "Authorization: Bearer fictional-a731-stdin-only"'
      'header = "Content-Length:"'
      'header = "Transfer-Encoding:"'
    ) -join [Environment]::NewLine
    $bytes = [Text.Encoding]::ASCII.GetBytes($cfg + [Environment]::NewLine)
    $p.StandardInput.BaseStream.Write($bytes, 0, $bytes.Length)
    $p.StandardInput.BaseStream.Flush()
    $p.StandardInput.BaseStream.Close()
    if (!$p.WaitForExit(20000)) { $p.Kill(); throw 'TIMEOUT' }
    if ($p.ExitCode -ne 0) { throw ('FICTIONAL_CURL_FAILED ' + $p.ExitCode + ': ' + $err.GetAwaiter().GetResult()) }
    $out.GetAwaiter().GetResult()
} finally { $p.Dispose() }
`;
  return JSON.parse((await exec('powershell.exe',['-NoLogo','-NoProfile','-NonInteractive','-EncodedCommand',Buffer.from(script,'utf16le').toString('base64')],{timeout:25000})).stdout.trim());
 };
 const report={powershellNull:await ps('null'),powershellZero:await ps('zero'),powershellNonempty:await ps('nonempty'),curlDefault:await curl(),curlZeroLength:await curl(['-H','Content-Length: 0']),curlNonempty:await curl(['--data-binary','{}']),curlStdin:await curlStdin()};
 assert.equal(report.powershellNull.status,400);
 assert.equal(report.powershellNull.meta.bodyNull,false);
 assert.equal(report.powershellNull.meta.length,'0');
 assert.equal(report.powershellZero.status,400);
 assert.equal(report.curlZeroLength.status,400);
 assert.equal(report.curlDefault.status,200);
 assert.equal(report.curlStdin.status,200);
 assert.equal(report.curlStdin.meta.bodyNull,true);
 assert.equal(report.curlStdin.meta.length,null);
 assert.equal(report.curlStdin.meta.transfer,null);
 assert.equal(report.curlStdin.meta.fictionalBearerMatched,true);
 for(const [key,v] of Object.entries(report)){
  assert.ok([200,400].includes(v.status),key);
  if(key.toLowerCase().includes('nonempty'))assert.equal(v.status,400,key);
  if(v.status===400){assert.equal(v.authCalls,0);assert.deepEqual(v.calls,[]);}
  else{assert.equal(v.authCalls,2);assert.deepEqual(v.calls,['grant','snapshot','snapshot','grant']);}
  console.log(key,JSON.stringify(v));
 }
 console.log('A731_TRANSPORT_PROBE_COMPLETE');
}finally{if(server.exitCode===null){server.kill();await new Promise(resolve=>{server.once('close',resolve);setTimeout(resolve,3000).unref();});}rmSync(temp,{recursive:true,force:true});}

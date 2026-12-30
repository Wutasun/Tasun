// Windows PowerShell 5.1 and curl against the actual local workerd HTTP ingress.
import {createRequire} from 'node:module';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import assert from 'node:assert/strict';
import path from 'node:path';
const exec=promisify(execFile);
const req=createRequire(path.join(process.env.A731_RUNTIME,'package.json'));
const {Miniflare}=createRequire(req.resolve('wrangler/package.json'))('miniflare');
const mf=new Miniflare({host:'127.0.0.1',port:0,cf:false,workers:[{name:'a731-local-only',modules:true,modulesRoot:process.cwd(),scriptPath:path.resolve('tests/fixtures/a731-ingress-worker.mjs'),compatibilityDate:'2026-02-14'}]});
try{
 const base=await mf.ready;
 assert.equal(base.hostname,'127.0.0.1');
 const url=new URL('/api/tasun/official-documents/dataset-readonly',base).href;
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
 const report={powershellNull:await ps('null'),powershellZero:await ps('zero'),powershellNonempty:await ps('nonempty'),curlDefault:await curl(),curlZeroLength:await curl(['-H','Content-Length: 0']),curlNonempty:await curl(['--data-binary','{}'])};
 for(const [key,v] of Object.entries(report)){
  assert.ok([200,400].includes(v.status),key);
  if(key.toLowerCase().includes('nonempty'))assert.equal(v.status,400,key);
  if(v.status===400){assert.equal(v.authCalls,0);assert.deepEqual(v.calls,[]);}
  else{assert.equal(v.authCalls,2);assert.deepEqual(v.calls,['grant','snapshot','snapshot','grant']);}
  console.log(key,JSON.stringify(v));
 }
 console.log('A731_TRANSPORT_PROBE_COMPLETE');
}finally{await mf.dispose();}

// A-19-9: preparation only; no deployment or data access.
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
export const BASE='de51ac6b9cab025f80a0858c1dd6e8ec9fa0aa88';
export const REF='refs/heads/test/a198-staging-worker-projection-20270101';
export const DEPLOYMENT='787506a6-4255-4b13-823b-7ca2c18da4d6';
export const VERSION='e13c044a-6113-4579-b156-8f23a00dee0e';
export const D1='ca30bb1d-314a-44e3-b889-08b30a0eba27';
const PROD_D1='ecb1ff1d-eb3d-4fe8-ba2c-8b7cc884bd84';
const paths=['.github/workflows/deploy-tasun-worker-staging.yml','.github/workflows/official-a198-staging-integration.yml','scripts/a199-staging-worker-preflight.mjs','tests/official-a199-staging-worker-preflight.test.mjs'];
// Only locally constructed errors may contribute codes or metadata to logs.
const failures=new WeakMap(),statuses=new WeakMap();
const stages=new Set(['checkout-clean','checkout-ancestry','checkout-delta','dispatch','credentials','deployment-list-initial','deployment-detail','rollback-list','version-detail','settings','deployment-list-final','release-approval','release-toolchain','release-ci','release-settings','release-deploy','release-postverify','unknown']);
const codes=new Set(['DISPATCH_SCOPE','CONFIRMATION','SHA_MISMATCH','APPROVED_DELTA','CONFIG_HASH','ROLLBACK_INPUT','API_RESPONSE','ACTIVE_BASELINE','BINDING_SCHEMA','D1_ISOLATION','DIAGNOSTIC_NOT_DISABLED','RUNTIME_CONFIG','DEPLOYMENT_LIST','ROLLBACK_NOT_LATEST_DEPLOYABLE','VERSION_MISMATCH','CREDENTIAL_UNAVAILABLE','PATH_SCOPE','HTTP_FAILURE','RESPONSE_LIMIT','DIRTY_CHECKOUT','MERGE_NOT_ALLOWED','GET_FAILED','BODY_READ_FAILED','JSON_INVALID','LOCAL_CHECK_FAILED','RELEASE_APPROVAL','NODE_VERSION_MISMATCH','WRANGLER_PACKAGE_MISMATCH','WRANGLER_PACKAGE_READ_FAILED','WRANGLER_PROBE_FAILED','WRANGLER_VERSION_MISMATCH','RELEASE_DELTA','RELEASE_CI','RELEASE_SETTINGS','RELEASE_SETTINGS_DRIFT','RELEASE_POST_ACTIVE','RELEASE_VERSION_OUTPUT','UNEXPECTED']);
const statusOf=x=>Number.isInteger(x)&&x>=100&&x<=599?x:null;
const typeOf=x=>x===undefined?'missing':x===null?'null':Array.isArray(x)?'array':typeof x==='object'?'object':typeof x==='string'?'string':typeof x==='number'?'number':typeof x==='boolean'?'boolean':'other';
const fields=(x,keys)=>Object.fromEntries(keys.map(k=>[k,typeOf(obj(x)&&Object.hasOwn(x,k)?x[k]:undefined)]));
const arr=(x,keys)=>({type:typeOf(x),count:Array.isArray(x)?x.length:null,first:fields(Array.isArray(x)?x[0]:undefined,keys)});
function shape(v){
 const r=obj(v)?v.result:undefined,resource=obj(r)?r.resources:undefined;
 const deploymentFields=['id','versions','created_on'];
 const deployment=Array.isArray(r?.deployments)?r.deployments[0]:undefined;
 const item=Array.isArray(r?.items)?r.items[0]:undefined;
 const bindingFields=['name','type','id','database_id','text'];
 return {envelope:typeOf(v),fields:fields(v,['success','errors','messages','result','result_info']),result:typeOf(r),
  resultFields:fields(r,['id','deployments','versions','items','resources','bindings','result_info']),
  resultArray:arr(r,['id','versions','resources','bindings']),
  deployments:arr(r?.deployments,deploymentFields),
  deploymentVersions:arr(deployment?.versions,['version_id','percentage']),
  versions:arr(r?.versions,['version_id','percentage','id']),
  items:arr(r?.items,['id','resources','created_on']),
  itemResources:fields(item?.resources,['bindings']),
  resourceFields:fields(resource,['bindings']),
  resourceBindings:arr(resource?.bindings,bindingFields),
  settingsBindings:arr(r?.bindings,bindingFields),
  errors:arr(v?.errors,['code','message'])};
}
function failure(code,{stage='unknown',httpStatus=null,responseShape=null}={}){
 const e=new Error('A19-11 preflight stopped');
 failures.set(e,{stage:stages.has(stage)?stage:'unknown',code:codes.has(code)?code:'UNEXPECTED',httpStatus:statusOf(httpStatus),responseShape});
 return e;
}
const check=(ok,code)=>{if(!ok)throw failure(code);};
export function formatFailure(e){
 const v=failures.get(e);
 return {ok:false,stage:v?.stage??'unknown',code:v?.code??'UNEXPECTED',httpStatus:v?.httpStatus??null,responseShape:v?.responseShape??null,deployAuthorized:false};
}
async function localStage(stage,fn){
 try{return await fn();}catch(e){const v=failures.get(e);throw failure(v?.code??'LOCAL_CHECK_FAILED',{stage});}
}
async function remoteStage(stage,get,path,validate){
 let response;
 try{response=await get(path);return validate(response);}
 catch(e){const v=failures.get(e);throw failure(v?.code??'GET_FAILED',{stage,httpStatus:v?.httpStatus??(obj(response)||Array.isArray(response)?statuses.get(response):null),responseShape:response===undefined?null:shape(response)});}
}
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
export function verifyDispatch(e,head,changes,hashes){
 check(e.GITHUB_EVENT_NAME==='workflow_dispatch'&&e.GITHUB_REF===REF&&e.GITHUB_REPOSITORY==='Wutasun/Tasun','DISPATCH_SCOPE');
 check(e.CONFIRM_STAGING==='true'&&e.CONFIRM_ISOLATION==='true','CONFIRMATION');
 check(/^[0-9a-f]{40}$/.test(e.EXPECTED_SHA||'')&&e.EXPECTED_SHA===e.GITHUB_SHA&&head===e.GITHUB_SHA,'SHA_MISMATCH');
 check(e.EXPECTED_SHA!==BASE&&changes.length===paths.length&&new Set(changes).size===paths.length&&changes.every(x=>paths.includes(x)),'APPROVED_DELTA');
 check(hashes.staging==='b14e05eeb0d82d029a91af7c44aabbd70559122b'&&hashes.production==='2a3093e134fcae8ae1e442d5bebd40ff639f34a8','CONFIG_HASH');
 check(e.EXPECTED_DEPLOYMENT===DEPLOYMENT&&e.EXPECTED_VERSION===VERSION,'ROLLBACK_INPUT');
}
function envelope(v){
 check(obj(v)&&v.success===true&&Array.isArray(v.errors)&&v.errors.length===0&&obj(v.result),'API_RESPONSE');
 return v.result;
}
function active(v){
 check(obj(v)&&v.id===DEPLOYMENT&&Array.isArray(v.versions)&&v.versions.length===1&&v.versions[0]?.version_id===VERSION&&v.versions[0]?.percentage===100,'ACTIVE_BASELINE');
}
function bindings(list){
 check(Array.isArray(list)&&list.length>0&&list.every(b=>obj(b)&&typeof b.name==='string'&&b.name.length>0&&typeof b.type==='string')&&new Set(list.map(b=>b.name)).size===list.length,'BINDING_SCHEMA');
 const db=list.filter(b=>b.type==='d1'),d=db[0];
 check(db.length===1&&d.name==='DB'&&(d.database_id??d.id)===D1&&D1!==PROD_D1&&(!Object.hasOwn(d,'id')||d.id===D1)&&(!Object.hasOwn(d,'database_id')||d.database_id===D1),'D1_ISOLATION');
 for(const b of list){
  if(b.name.startsWith('TASUN_OFFICIAL_DATASET_DIAGNOSTIC_')||b.name.startsWith('TASUN_A197_PROJECTION_')){
   check(['TASUN_OFFICIAL_DATASET_DIAGNOSTIC_ENABLED','TASUN_A197_PROJECTION_ENABLED'].includes(b.name)&&b.type==='plain_text'&&b.text==='0','DIAGNOSTIC_NOT_DISABLED');
  }
 }
 for(const [name,value] of [['TASUN_OFFICIAL_ITEM_NUMBERS','1'],['TASUN_ALLOW_BROWSER_SESSION_BRIDGE','0'],['TASUN_BROWSER_SESSION_BRIDGE_STRICT','1'],['STAGING_PREVIEW_CORS_PROJECT_DOMAIN','tasun-g3-pr104-preview.pages.dev']]){
  check(list.some(b=>b.name===name&&b.type==='plain_text'&&b.text===value),'RUNTIME_CONFIG');
 }
}
export async function verifyLive(get){
 const current=stage=>remoteStage(stage,get,'/deployments',v=>{const x=envelope(v);check(Array.isArray(x.deployments)&&x.deployments.length>0,'DEPLOYMENT_LIST');active(x.deployments[0]);});
 await current('deployment-list-initial');
 await remoteStage('deployment-detail',get,'/deployments/'+DEPLOYMENT,v=>active(envelope(v)));
 await remoteStage('rollback-list',get,'/versions?deployable=true&page=1&per_page=10',v=>{
  // A-19-12 #77: provider returns null errors/messages on this versions-list endpoint.
  // Normalize only the observed pair; explicit success, shape, exact first version and all subsequent guards stay mandatory.
  const normalized=obj(v)&&v.success===true&&Object.hasOwn(v,'errors')&&v.errors===null&&Object.hasOwn(v,'messages')&&v.messages===null?{...v,errors:[]}:v;
  const versions=envelope(normalized);check(Array.isArray(versions.items)&&versions.items[0]?.id===VERSION,'ROLLBACK_NOT_LATEST_DEPLOYABLE');
 });
 await remoteStage('version-detail',get,'/versions/'+VERSION,v=>{
  const version=envelope(v);check(version.id===VERSION&&obj(version.resources),'VERSION_MISMATCH');bindings(version.resources.bindings);
 });
 await remoteStage('settings',get,'/settings',v=>bindings(envelope(v).bindings));
 await current('deployment-list-final');
 return {ok:true,worker:'tasun-worker-staging',deployment:DEPLOYMENT,version:VERSION,traffic:100,diagnosticsDisabled:true,stagingBindingMatches:true,rollbackVersionVisible:true,readOnly:true,deployAuthorized:false};
}
export function makeGet(account,token,fetcher,newVersion=null){
 check(/^[0-9a-f]{32}$/.test(account||'')&&typeof token==='string'&&token.trim()===token&&token.length>0,'CREDENTIAL_UNAVAILABLE');
 const allowed=new Set(['/deployments','/deployments/'+DEPLOYMENT,'/versions?deployable=true&page=1&per_page=10','/versions/'+VERSION,'/settings']);
 if(newVersion!==null){check(uuid(newVersion)&&newVersion!==VERSION,'PATH_SCOPE');allowed.add('/versions/'+newVersion);}
 return async path=>{
  check(allowed.has(path),'PATH_SCOPE');
  const url='https://api.cloudflare.com/client/v4/accounts/'+account+'/workers/scripts/tasun-worker-staging'+path;
  let res;
  try{res=await fetcher(url,{method:'GET',headers:{Authorization:'Bearer '+token,Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(15000)});}catch{throw failure('GET_FAILED');}
  const httpStatus=statusOf(res?.status);
  if(httpStatus!==200)throw failure('HTTP_FAILURE',{httpStatus});
  let body;
  try{body=await res.text();}catch{throw failure('BODY_READ_FAILED',{httpStatus});}
  if(body.length>2*1024*1024)throw failure('RESPONSE_LIMIT',{httpStatus});
  let value;
  try{value=JSON.parse(body);}catch{throw failure('JSON_INVALID',{httpStatus});}
  if(obj(value)||Array.isArray(value))statuses.set(value,httpStatus);
  return value;
 };
}

export const RELEASE_BASE='92fcedcb0b653dc3df78daae5ee810a86174253e';
export const RELEASE_APPROVAL='A19-17/53146135934';
const releasePaths=['.github/workflows/deploy-tasun-worker-staging.yml','scripts/a199-staging-worker-preflight.mjs','tests/official-a199-staging-worker-preflight.test.mjs','.github/workflows/official-a198-staging-integration.yml'];
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
export function verifyReleaseApproval(e,delta){
 check(e.GITHUB_EVENT_NAME==='workflow_dispatch'&&e.GITHUB_REF===REF&&e.GITHUB_REPOSITORY==='Wutasun/Tasun','DISPATCH_SCOPE');
 check(e.CONFIRM_STAGING==='true'&&e.CONFIRM_ISOLATION==='true'&&e.CONFIRM_RELEASE==='true'&&e.RELEASE_APPROVAL===RELEASE_APPROVAL&&e.GITHUB_RUN_ATTEMPT==='1','RELEASE_APPROVAL');
 check(/^[0-9a-f]{40}$/.test(e.GITHUB_SHA||'')&&e.EXPECTED_SHA===e.GITHUB_SHA&&e.GITHUB_SHA!==RELEASE_BASE,'SHA_MISMATCH');
 check(delta.length===releasePaths.length&&new Set(delta).size===releasePaths.length&&delta.every(p=>releasePaths.includes(p)),'RELEASE_DELTA');
}
export function verifyReleaseCI(v,sha){
 check(obj(v)&&v.total_count===1&&Array.isArray(v.workflow_runs)&&v.workflow_runs.length===1,'RELEASE_CI');
 const run=v.workflow_runs[0];
 check(run?.head_sha===sha&&run.event==='pull_request'&&run.status==='completed'&&run.conclusion==='success'&&run.head_branch===REF.slice(11)&&run.path==='.github/workflows/official-a198-staging-integration.yml'&&run.repository?.full_name==='Wutasun/Tasun'&&run.head_repository?.full_name==='Wutasun/Tasun'&&run.pull_requests?.some(p=>p.number===252&&p.head?.sha===sha),'RELEASE_CI');
}

export const RELEASE_NODE='22.19.0';
export const RELEASE_WRANGLER='4.177.0';
export function verifyToolchain({nodeVersion,readPackage,probe}){
 check(nodeVersion===RELEASE_NODE,'NODE_VERSION_MISMATCH');
 let pkg;
 try{pkg=readPackage();}catch{throw failure('WRANGLER_PACKAGE_READ_FAILED');}
 check(obj(pkg)&&pkg.name==='wrangler'&&pkg.version===RELEASE_WRANGLER&&pkg.engines?.node==='>=22.19.0','WRANGLER_PACKAGE_MISMATCH');
 let output;
 try{output=probe();}catch{throw failure('WRANGLER_PROBE_FAILED');}
 check(typeof output==='string'&&/(?:^|\s)4\.177\.0(?:\s|$)/.test(output),'WRANGLER_VERSION_MISMATCH');
 return {ok:true,node:RELEASE_NODE,wrangler:RELEASE_WRANGLER,cloudCredentialsUsed:false,versionProbeOnly:true};
}
function runtimeToolchain(e){
 const root=e.RUNNER_TEMP+'/a1914-wrangler/node_modules/wrangler';
 // Never inherit tokens, proxy settings, NODE_OPTIONS, or user Wrangler config.
 const cleanEnv={PATH:e.PATH,HOME:e.RUNNER_TEMP+'/a1916-clean-home',CI:'true',NO_COLOR:'1',WRANGLER_SEND_METRICS:'false'};
 return verifyToolchain({
  nodeVersion:process.versions.node,
  readPackage:()=>JSON.parse(readFileSync(root+'/package.json','utf8')),
  probe:()=>execFileSync(process.execPath,[root+'/bin/wrangler.js','--version'],{encoding:'utf8',timeout:10000,maxBuffer:256*1024,stdio:['ignore','pipe','pipe'],env:cleanEnv,cwd:e.RUNNER_TEMP})
 });
}

function canonical(x){
 if(Array.isArray(x))return x.map(canonical);
 if(obj(x))return Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])]));
 return x;
}
const sameMetadata=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
function bindingSnapshot(list){
 bindings(list);
 return list.map(b=>{
  if(b.type==='d1')return {name:b.name,type:b.type,id:b.database_id??b.id};
  if(b.type==='plain_text'){check(typeof b.text==='string','RELEASE_SETTINGS');return {name:b.name,type:b.type,text:b.text};}
  if(b.type==='secret_text')return {name:b.name,type:b.type};
  throw failure('RELEASE_SETTINGS');
 }).sort((a,b)=>a.name.localeCompare(b.name));
}
function settingsSnapshot(s){
 check(obj(s)&&s.compatibility_date==='2026-02-14','RELEASE_SETTINGS');
 check(!Object.hasOwn(s,'preview_urls')||s.preview_urls===false,'RELEASE_SETTINGS');
 const volatile=new Set(['created_on','modified_on','last_deployed_from','etag','version_id','deployment_id']);
 return {settings:Object.fromEntries(Object.entries(s).filter(([k])=>!volatile.has(k)&&k!=='bindings')),bindings:bindingSnapshot(s.bindings)};
}
export function parseReleaseVersion(output){
 const ids=[...String(output).matchAll(/^Current Version ID:\s*([0-9a-f-]+)\s*$/gm)].map(m=>m[1]);
 check(ids.length===1&&uuid(ids[0])&&ids[0]!==VERSION,'RELEASE_VERSION_OUTPUT');
 return ids[0];
}
function newActive(v,version){
 const result=envelope(v),d=result.deployments?.[0];
 check(Array.isArray(result.deployments)&&uuid(d?.id)&&d.id!==DEPLOYMENT&&Array.isArray(d.versions)&&d.versions.length===1&&d.versions[0]?.version_id===version&&d.versions[0]?.percentage===100,'RELEASE_POST_ACTIVE');
 return d.id;
}
export async function runRelease({authorize,toolchain,ci,get,deploy,postGet}){
 await localStage('release-approval',authorize);
 await localStage('release-toolchain',toolchain);
 await localStage('release-ci',ci);
 let beforeSettings,beforeVersion;
 await verifyLive(async path=>{
  const v=await get(path);
  if(path==='/settings')beforeSettings=v;
  if(path==='/versions/'+VERSION)beforeVersion=v;
  return v;
 });
 let snapshot,versionBindings;
 await localStage('release-settings',()=>{
  snapshot=settingsSnapshot(envelope(beforeSettings));
  versionBindings=bindingSnapshot(envelope(beforeVersion).resources.bindings);
  check(sameMetadata(snapshot.bindings,versionBindings),'RELEASE_SETTINGS');
 });
 const version=await localStage('release-deploy',async()=>{const v=await deploy();check(uuid(v)&&v!==VERSION,'RELEASE_VERSION_OUTPUT');return v;});
 const read=await localStage('release-postverify',()=>postGet(version));
 const deployment=await remoteStage('release-postverify',read,'/deployments',v=>newActive(v,version));
 await remoteStage('release-postverify',read,'/versions/'+version,v=>{
  const item=envelope(v);check(item.id===version&&obj(item.resources),'VERSION_MISMATCH');
  check(sameMetadata(bindingSnapshot(item.resources.bindings),versionBindings),'RELEASE_SETTINGS_DRIFT');
 });
 await remoteStage('release-postverify',read,'/settings',v=>check(sameMetadata(settingsSnapshot(envelope(v)),snapshot),'RELEASE_SETTINGS_DRIFT'));
 await remoteStage('release-postverify',read,'/deployments',v=>check(newActive(v,version)===deployment,'RELEASE_POST_ACTIVE'));
 return {ok:true,worker:'tasun-worker-staging',deployment,version,traffic:100,diagnosticsDisabled:true,bindingsAndSettingsMatch:true,rollbackVersion:VERSION,readOnly:false,deployAuthorized:true};
}

async function cli(){
 if(process.argv.length===3&&process.argv[2]==='--verify-toolchain'){
  const result=await localStage('release-toolchain',()=>runtimeToolchain(process.env));
  console.log(JSON.stringify(result));
  console.log('PASS: credential-free Wrangler version probe only; no deployment');
  return;
 }
 const git=(...args)=>execFileSync('git',args,{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
 await localStage('checkout-clean',()=>check(git('status','--porcelain')==='','DIRTY_CHECKOUT'));
 await localStage('checkout-ancestry',()=>{git('merge-base','--is-ancestor',BASE,'HEAD');check(git('rev-list','--merges',BASE+'..HEAD')==='','MERGE_NOT_ALLOWED');});
 const changes=await localStage('checkout-delta',()=>git('diff','--name-only','--no-renames',BASE,'HEAD').split('\n').filter(Boolean));
 await localStage('dispatch',()=>verifyDispatch(process.env,git('rev-parse','HEAD'),changes,{staging:git('hash-object','tasun-api/wrangler.staging.toml'),production:git('hash-object','tasun-api/wrangler.toml')}));
 const get=await localStage('credentials',()=>makeGet(process.env.CLOUDFLARE_ACCOUNT_ID,process.env.CLOUDFLARE_API_TOKEN,fetch));
 if(process.argv.length===2){
  const result=await verifyLive(get);
  console.log(JSON.stringify(result));
  console.log('PASS: A19-9 metadata preflight only; deployment remains blocked');
  return;
 }
 await localStage('release-approval',()=>check(process.argv.length===3&&process.argv[2]==='--release','RELEASE_APPROVAL'));
 const e=process.env,account=e.CLOUDFLARE_ACCOUNT_ID,token=e.CLOUDFLARE_API_TOKEN;
 const wrangler=e.RUNNER_TEMP+'/a1914-wrangler/node_modules/wrangler/bin/wrangler.js';
 const cleanEnv={PATH:e.PATH,HOME:e.HOME,CI:'true',NO_COLOR:'1',WRANGLER_SEND_METRICS:'false'};
 let attempted=false;
 try{
  const result=await runRelease({
   authorize:()=>{
    git('merge-base','--is-ancestor',RELEASE_BASE,'HEAD');
    verifyReleaseApproval(e,git('diff','--name-only','--no-renames',RELEASE_BASE,'HEAD').split('\n').filter(Boolean));
    check(git('status','--porcelain')==='','DIRTY_CHECKOUT');
    // Version probe runs in its own fail-closed stage below.
   },
   toolchain:()=>runtimeToolchain(e),
   ci:async()=>{
    check(typeof e.GH_TOKEN==='string'&&e.GH_TOKEN.length>0,'RELEASE_CI');
    const url='https://api.github.com/repos/Wutasun/Tasun/actions/workflows/official-a198-staging-integration.yml/runs?head_sha='+e.GITHUB_SHA+'&event=pull_request&status=success&per_page=10';
    const res=await fetch(url,{method:'GET',headers:{Authorization:'Bearer '+e.GH_TOKEN,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},redirect:'error',signal:AbortSignal.timeout(15000)});
    check(res.status===200,'RELEASE_CI');
    const body=await res.text();check(body.length<=2*1024*1024,'RELEASE_CI');verifyReleaseCI(JSON.parse(body),e.GITHUB_SHA);
   },
   get,
   deploy:()=>{
    attempted=true;
    const output=execFileSync(process.execPath,[wrangler,'deploy','--config','wrangler.staging.toml','--keep-vars'],{cwd:'tasun-api',encoding:'utf8',timeout:120000,maxBuffer:2*1024*1024,stdio:['ignore','pipe','pipe'],env:{...cleanEnv,CLOUDFLARE_ACCOUNT_ID:account,CLOUDFLARE_API_TOKEN:token}});
    return parseReleaseVersion(output);
   },
   postGet:version=>makeGet(account,token,fetch,version)
  });
  console.log(JSON.stringify(result));
  console.log('PASS: single Staging deployment and metadata verification');
 }catch(err){
  console.error(JSON.stringify({...formatFailure(err),deploymentAttempted:attempted,manualInvestigationRequired:attempted}));
  console.error('STOP: A19-14 release stopped; no retry or automatic rollback');
  process.exitCode=1;
 }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)cli().catch(e=>{console.error('STOP: A19-9 preflight failed; no deployment');console.error(JSON.stringify(formatFailure(e)));process.exitCode=1;});

// A-19-9: preparation only; no deployment or data access.
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
export const BASE='de51ac6b9cab025f80a0858c1dd6e8ec9fa0aa88';
export const REF='refs/heads/test/a198-staging-worker-projection-20270101';
export const DEPLOYMENT='787506a6-4255-4b13-823b-7ca2c18da4d6';
export const VERSION='e13c044a-6113-4579-b156-8f23a00dee0e';
export const D1='ca30bb1d-314a-44e3-b889-08b30a0eba27';
const PROD_D1='ecb1ff1d-eb3d-4fe8-ba2c-8b7cc884bd84';
const paths=['.github/workflows/deploy-tasun-worker-staging.yml','.github/workflows/official-a198-staging-integration.yml','scripts/a199-staging-worker-preflight.mjs','tests/official-a199-staging-worker-preflight.test.mjs'];
const check=(ok,code)=>{if(!ok)throw Error(code);};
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
 const current=async()=>{const x=envelope(await get('/deployments'));check(Array.isArray(x.deployments)&&x.deployments.length>0,'DEPLOYMENT_LIST');active(x.deployments[0]);};
 await current();
 active(envelope(await get('/deployments/'+DEPLOYMENT)));
 const versions=envelope(await get('/versions?deployable=true&page=1&per_page=10'));
 check(Array.isArray(versions.items)&&versions.items[0]?.id===VERSION,'ROLLBACK_NOT_LATEST_DEPLOYABLE');
 const version=envelope(await get('/versions/'+VERSION));
 check(version.id===VERSION&&obj(version.resources),'VERSION_MISMATCH');
 bindings(version.resources.bindings);
 bindings(envelope(await get('/settings')).bindings);
 await current();
 return {ok:true,worker:'tasun-worker-staging',deployment:DEPLOYMENT,version:VERSION,traffic:100,diagnosticsDisabled:true,stagingBindingMatches:true,rollbackVersionVisible:true,readOnly:true,deployAuthorized:false};
}
export function makeGet(account,token,fetcher){
 check(/^[0-9a-f]{32}$/.test(account||'')&&typeof token==='string'&&token.trim()===token&&token.length>0,'CREDENTIAL_UNAVAILABLE');
 const allowed=new Set(['/deployments','/deployments/'+DEPLOYMENT,'/versions?deployable=true&page=1&per_page=10','/versions/'+VERSION,'/settings']);
 return async path=>{
  check(allowed.has(path),'PATH_SCOPE');
  const url='https://api.cloudflare.com/client/v4/accounts/'+account+'/workers/scripts/tasun-worker-staging'+path;
  const res=await fetcher(url,{method:'GET',headers:{Authorization:'Bearer '+token,Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(15000)});
  check(res.status===200,'HTTP_FAILURE');
  const body=await res.text();
  check(body.length<=2*1024*1024,'RESPONSE_LIMIT');
  return JSON.parse(body);
 };
}
async function cli(){
 const git=(...args)=>execFileSync('git',args,{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
 check(git('status','--porcelain')==='','DIRTY_CHECKOUT');
 git('merge-base','--is-ancestor',BASE,'HEAD');
 check(git('rev-list','--merges',BASE+'..HEAD')==='','MERGE_NOT_ALLOWED');
 const changes=git('diff','--name-only','--no-renames',BASE,'HEAD').split('\n').filter(Boolean);
 verifyDispatch(process.env,git('rev-parse','HEAD'),changes,{staging:git('hash-object','tasun-api/wrangler.staging.toml'),production:git('hash-object','tasun-api/wrangler.toml')});
 const result=await verifyLive(makeGet(process.env.CLOUDFLARE_ACCOUNT_ID,process.env.CLOUDFLARE_API_TOKEN,fetch));
 console.log(JSON.stringify(result));
 console.log('PASS: A19-9 metadata preflight only; deployment remains blocked');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)cli().catch(()=>{console.error('STOP: A19-9 preflight failed; no deployment');process.exitCode=1;});

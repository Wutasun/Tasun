// A19-18: independent, metadata-only evidence capture. Never deploys or reads application data.
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
export const BASE='a5877bbb767b5c7e494e17f0650036061aa842ae';
export const REF='refs/heads/test/a198-staging-worker-projection-20270101';
export const OLD_VERSION='e13c044a-6113-4579-b156-8f23a00dee0e';
export const OLD_DEPLOYMENT='787506a6-4255-4b13-823b-7ca2c18da4d6';
export const APPROVAL='A19-19/53147728458';
export const DB='ca30bb1d-314a-44e3-b889-08b30a0eba27';
const PROD='ecb1ff1d-eb3d-4fe8-ba2c-8b7cc884bd84';
const paths=['.github/workflows/deploy-tasun-worker-staging.yml','.github/workflows/official-a198-staging-integration.yml','tests/official-a199-staging-worker-preflight.test.mjs','scripts/a1918-staging-settings-drift.mjs','tests/official-a1918-staging-settings-drift.test.mjs'];
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const failures=new WeakMap();
const check=(ok,code)=>{if(!ok){const e=Error('A19-18 stop');failures.set(e,{code});throw e;}};
const stages=new Set(['dispatch','credentials','deployment-initial','deployment-detail','versions-list','old-version','new-version','current-settings','deployment-final','compare','unknown']);
function safeError(e,stage='unknown'){const f=failures.get(e);return {ok:false,stage:stages.has(stage)?stage:'unknown',code:f?.code??'UNEXPECTED',httpStatus:f?.status??null,readOnly:true,deployAuthorized:false,acceptance:'HOLD'};}
async function stage(name,fn){try{return await fn();}catch(e){const err=Error('A19-18 stop');failures.set(err,{...failures.get(e),stage:name});throw err;}}
export function reportFailure(e){return safeError(e,failures.get(e)?.stage);}
export function verifyDispatch(e,head,delta,hashes){
 check(e.GITHUB_EVENT_NAME==='workflow_dispatch'&&e.GITHUB_REPOSITORY==='Wutasun/Tasun'&&e.GITHUB_REF===REF,'SCOPE');
 check(e.GITHUB_RUN_ATTEMPT==='1'&&e.CONFIRM_STAGING==='true'&&e.CONFIRM_ISOLATION==='true'&&e.DIAGNOSE_DRIFT==='true'&&e.CONFIRM_RELEASE==='false'&&e.DRIFT_APPROVAL===APPROVAL,'APPROVAL');
 check(/^[0-9a-f]{40}$/.test(head)&&head!==BASE&&head===e.GITHUB_SHA&&head===e.EXPECTED_SHA,'SHA');
 check(e.EXPECTED_DEPLOYMENT===OLD_DEPLOYMENT&&e.EXPECTED_VERSION===OLD_VERSION,'HISTORICAL_BASELINE');
 check(delta.length===paths.length&&new Set(delta).size===paths.length&&delta.every(p=>paths.includes(p)),'DELTA');
 check(hashes.staging==='b14e05eeb0d82d029a91af7c44aabbd70559122b'&&hashes.production==='2a3093e134fcae8ae1e442d5bebd40ff639f34a8','CONFIG');
}
function envelope(v,versions=false){
 const errorsOk=Array.isArray(v?.errors)&&v.errors.length===0||versions&&v?.errors===null&&v?.messages===null&&Object.hasOwn(v,'errors')&&Object.hasOwn(v,'messages');
 check(obj(v)&&v.success===true&&errorsOk&&obj(v.result),'API_RESPONSE');return v.result;
}
function allocation(d){
 check(obj(d)&&uuid(d.id)&&d.id!==OLD_DEPLOYMENT&&Array.isArray(d.versions)&&d.versions.length===1,'ACTIVE_DEPLOYMENT');
 const v=d.versions[0];check(uuid(v?.version_id)&&v.version_id.startsWith('ad15b17c')&&v.percentage===100,'ACTIVE_VERSION_OR_TRAFFIC');
 return {deployment:d.id,version:v.version_id,traffic:v.percentage};
}
function activeList(v){const r=envelope(v);check(Array.isArray(r.deployments)&&r.deployments.length>0,'DEPLOYMENT_LIST');return allocation(r.deployments[0]);}
const canonical=x=>Array.isArray(x)?x.map(canonical):obj(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
const same=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
const type=x=>x===undefined?'missing':x===null?'null':Array.isArray(x)?'array':typeof x;
const knownBinding=new Set(['DB','TASUN_OFFICIAL_ITEM_NUMBERS','TASUN_ALLOW_BROWSER_SESSION_BRIDGE','TASUN_BROWSER_SESSION_BRIDGE_STRICT','STAGING_PREVIEW_CORS_PROJECT_DOMAIN','TASUN_OFFICIAL_DATASET_DIAGNOSTIC_ENABLED','TASUN_A197_PROJECTION_ENABLED']);
const bindingTypes=new Set(['d1','plain_text','secret_text']);
function bindingMap(list){
 check(Array.isArray(list)&&list.length>0&&list.length<=500&&list.every(b=>obj(b)&&typeof b.name==='string'&&b.name.length>0&&typeof b.type==='string')&&new Set(list.map(b=>b.name)).size===list.length,'BINDING_SCHEMA');
 const db=list.filter(b=>b.type==='d1'),d=db[0];
 check(db.length===1&&d.name==='DB'&&(d.database_id??d.id)===DB&&DB!==PROD&&(!Object.hasOwn(d,'id')||d.id===DB)&&(!Object.hasOwn(d,'database_id')||d.database_id===DB),'D1_ISOLATION');
 for(const b of list){
  if(b.name.startsWith('TASUN_OFFICIAL_DATASET_DIAGNOSTIC_')||b.name.startsWith('TASUN_A197_PROJECTION_')){
   check(['TASUN_OFFICIAL_DATASET_DIAGNOSTIC_ENABLED','TASUN_A197_PROJECTION_ENABLED'].includes(b.name)&&b.type==='plain_text'&&b.text==='0','DIAGNOSTIC_NOT_DISABLED');
  }
 }
 for(const [name,value] of [['TASUN_OFFICIAL_ITEM_NUMBERS','1'],['TASUN_ALLOW_BROWSER_SESSION_BRIDGE','0'],['TASUN_BROWSER_SESSION_BRIDGE_STRICT','1'],['STAGING_PREVIEW_CORS_PROJECT_DOMAIN','tasun-g3-pr104-preview.pages.dev']])check(list.some(b=>b.name===name&&b.type==='plain_text'&&b.text===value),'RUNTIME_CONFIG');
 const out=new Map();
 for(const b of list){
  if(b.type==='plain_text')check(typeof b.text==='string','BINDING_SCHEMA');
  // Secret payloads are never accessed or compared; unknown types are never assumed equal.
  out.set(b.name,{type:b.type,value:b.type==='d1'?(b.database_id??b.id):b.type==='plain_text'?b.text:undefined});
 }
 return out;
}
function bindingDiff(a,b){
 const known=[],counts={added:0,removed:0,changed:0,unknownType:0,secretValuesUnverified:0,unlistedNamesDiffering:0};
 for(const k of new Set([...a.keys(),...b.keys()])){
  const x=a.get(k),y=b.get(k);
  let kind;
  if(!x)kind='added';else if(!y)kind='removed';else if(x.type!==y.type)kind='changed';else if(!bindingTypes.has(x.type))kind='unknownType';else if(x.type==='secret_text'){counts.secretValuesUnverified++;continue;}else if(!same(x.value,y.value))kind='changed';else continue;
  counts[kind]++;
  if(knownBinding.has(k))known.push({field:k,beforeType:x?bindingTypes.has(x.type)?x.type:'other':'missing',afterType:y?bindingTypes.has(y.type)?y.type:'other':'missing',kind,risk:'REVIEW'});
  else counts.unlistedNamesDiffering++;
 }
 return {beforeCount:a.size,afterCount:b.size,counts,fields:known};
}
// Explicit field-name allowlists: arbitrary remote keys and all raw values remain private.
const systemFields=new Set(['created_on','modified_on','last_deployed_from','etag','version_id','deployment_id']);
const configFields=new Set(['compatibility_date','compatibility_flags','usage_model','limits','observability','logpush','tail_consumers','placement','preview_urls','workers_dev','tags','annotations','migrations','routes','subdomain','handlers','named_handlers','script_runtime','script','settings','metadata']);
function fieldDiff(a,b,exclude=[]){
 check(obj(a)&&obj(b),'OBJECT_SCHEMA');
 const fields=[],counts={systemMetadataCandidates:0,configurationReview:0,unknownFieldDifferences:0};
 for(const k of new Set([...Object.keys(a),...Object.keys(b)])){
  if(exclude.includes(k))continue;
  const x=Object.hasOwn(a,k)?a[k]:undefined,y=Object.hasOwn(b,k)?b[k]:undefined;
  if(same(x,y))continue;
  if(systemFields.has(k)){counts.systemMetadataCandidates++;fields.push({field:k,beforeType:type(x),afterType:type(y),risk:'SYSTEM_METADATA_CANDIDATE_NOT_PROVEN_HARMLESS'});}
  else if(configFields.has(k)){counts.configurationReview++;fields.push({field:k,beforeType:type(x),afterType:type(y),risk:'CONFIGURATION_REVIEW'});}
  else counts.unknownFieldDifferences++;
 }
 return {fields,counts};
}
function version(v,id){const r=envelope(v);check(r.id===id&&obj(r.resources),'VERSION_DETAIL');return r.resources;}
export async function collect(get){
 const current=await stage('deployment-initial',async()=>activeList(await get('/deployments')));
 const detail=await stage('deployment-detail',async()=>allocation(envelope(await get('/deployments/'+current.deployment))));
 await stage('deployment-detail',()=>check(same(current,detail),'DEPLOYMENT_MISMATCH'));
 await stage('versions-list',async()=>{
  const v=envelope(await get('/versions?deployable=true&page=1&per_page=10'),true);
  check(Array.isArray(v.items)&&v.items.filter(x=>x?.id===OLD_VERSION).length===1&&v.items.filter(x=>x?.id===current.version).length===1,'ROLLBACK_VISIBILITY');
 });
 const old=await stage('old-version',async()=>{const v=version(await get('/versions/'+OLD_VERSION),OLD_VERSION);bindingMap(v.bindings);return v;});
 const fresh=await stage('new-version',async()=>{const v=version(await get('/versions/'+current.version),current.version);bindingMap(v.bindings);return v;});
 const settings=await stage('current-settings',async()=>{const v=envelope(await get('/settings'));bindingMap(v.bindings);return v;});
 await stage('deployment-final',async()=>check(same(current,activeList(await get('/deployments'))),'DEPLOYMENT_CHANGED'));
 return stage('compare',()=>({
  ok:true,worker:'tasun-worker-staging',...current,rollbackVersion:OLD_VERSION,rollbackListed:true,readOnly:true,deployAuthorized:false,acceptance:'HOLD',
  isolationChecked:true,diagnosticsDisabled:true,
  versionResources:fieldDiff(old,fresh,['bindings']),
  versionBindings:bindingDiff(bindingMap(old.bindings),bindingMap(fresh.bindings)),
  currentSettingsVersusNewVersionBindings:bindingDiff(bindingMap(fresh.bindings),bindingMap(settings.bindings)),
  currentSettingsVersusOldVersionBindings:bindingDiff(bindingMap(old.bindings),bindingMap(settings.bindings)),
  // Different scopes: overlapping fixed keys are observations only, not a historical settings baseline.
  crossScopeObservations:fieldDiff(Object.fromEntries(Object.entries(fresh).filter(([k])=>configFields.has(k)&&Object.hasOwn(settings,k))),Object.fromEntries(Object.entries(settings).filter(([k])=>configFields.has(k)&&Object.hasOwn(fresh,k)))),
  historicalScriptSettings:{baseline:'MISSING',risk:'UNVERIFIED',currentFieldCount:Object.keys(settings).length,knownCurrentFields:[...configFields].filter(k=>Object.hasOwn(settings,k)).map(k=>({field:k,type:type(settings[k])})),secretValuesVerified:false},
  historicalFailureField:'UNPROVEN'
 }));
}
export function makeGet(account,token,fetcher){
 check(/^[0-9a-f]{32}$/.test(account||'')&&typeof token==='string'&&token.trim()===token&&token.length>0,'CREDENTIAL_UNAVAILABLE');
 let current=null,requests=0;
 return async path=>{
  // The first successful active-list response alone authorizes one new version and deployment ID.
  const allowed=new Set(['/deployments','/versions?deployable=true&page=1&per_page=10','/versions/'+OLD_VERSION,'/settings']);
  if(current){allowed.add('/deployments/'+current.deployment);allowed.add('/versions/'+current.version);}
  check(allowed.has(path)&&requests<7,'PATH_SCOPE');requests++;
  const url='https://api.cloudflare.com/client/v4/accounts/'+account+'/workers/scripts/tasun-worker-staging'+path;
  let res;try{res=await fetcher(url,{method:'GET',headers:{Authorization:'Bearer '+token,Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(15000)});}catch{check(false,'GET_FAILED');}
  if(res.status!==200){const e=Error('A19-18 stop');failures.set(e,{code:'HTTP_FAILURE',status:Number.isInteger(res.status)&&res.status>=100&&res.status<=599?res.status:null});throw e;}
  let raw;try{raw=await res.text();}catch{check(false,'BODY_READ_FAILED');}
  check(typeof raw==='string'&&raw.length<=2*1024*1024,'RESPONSE_LIMIT');
  let v;try{v=JSON.parse(raw);}catch{check(false,'JSON_INVALID');}
  if(path==='/deployments'&&current===null)current=activeList(v);
  return v;
 };
}
async function cli(){
 const git=(...a)=>execFileSync('git',a,{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
 await stage('dispatch',()=>{
  check(git('status','--porcelain')==='','DIRTY_CHECKOUT');
  git('merge-base','--is-ancestor',BASE,'HEAD');
  check(git('rev-list','--merges',BASE+'..HEAD')==='','MERGE');
  verifyDispatch(process.env,git('rev-parse','HEAD'),git('diff','--name-only','--no-renames',BASE,'HEAD').split('\n').filter(Boolean),{staging:git('hash-object','tasun-api/wrangler.staging.toml'),production:git('hash-object','tasun-api/wrangler.toml')});
 });
 const get=await stage('credentials',()=>makeGet(process.env.CLOUDFLARE_ACCOUNT_ID,process.env.CLOUDFLARE_API_TOKEN,fetch));
 console.log(JSON.stringify(await collect(get)));
 console.log('PASS: A19-18 metadata capture only; acceptance remains HOLD');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)cli().catch(e=>{console.error(JSON.stringify(reportFailure(e)));console.error('STOP: A19-18 no retry, no deployment');process.exitCode=1;});

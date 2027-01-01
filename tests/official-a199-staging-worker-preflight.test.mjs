import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {BASE,REF,DEPLOYMENT,VERSION,D1,verifyDispatch,verifyLive,makeGet,formatFailure} from '../scripts/a199-staging-worker-preflight.mjs';
const sha='a'.repeat(40),env={GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_REF:REF,GITHUB_REPOSITORY:'Wutasun/Tasun',CONFIRM_STAGING:'true',CONFIRM_ISOLATION:'true',EXPECTED_SHA:sha,GITHUB_SHA:sha,EXPECTED_DEPLOYMENT:DEPLOYMENT,EXPECTED_VERSION:VERSION};
const changes=['.github/workflows/deploy-tasun-worker-staging.yml','.github/workflows/official-a198-staging-integration.yml','scripts/a199-staging-worker-preflight.mjs','tests/official-a199-staging-worker-preflight.test.mjs'];
const hashes={staging:'b14e05eeb0d82d029a91af7c44aabbd70559122b',production:'2a3093e134fcae8ae1e442d5bebd40ff639f34a8'};
test('exact dispatch accepted',()=>verifyDispatch(env,sha,changes,hashes));
for(const [key,value] of [['GITHUB_EVENT_NAME','push'],['GITHUB_REF',REF+'-other'],['GITHUB_REF','refs/heads/main'],['GITHUB_REPOSITORY','other/Tasun'],['CONFIRM_STAGING','false'],['CONFIRM_ISOLATION','false'],['EXPECTED_SHA','a'.repeat(8)],['EXPECTED_SHA','b'.repeat(40)],['EXPECTED_DEPLOYMENT','wrong'],['EXPECTED_VERSION','wrong']])test('reject '+key+' '+value,()=>assert.throws(()=>verifyDispatch({...env,[key]:value},sha,changes,hashes)));
test('reject checkout drift',()=>assert.throws(()=>verifyDispatch(env,'b'.repeat(40),changes,hashes)));
test('reject payload changes',()=>assert.throws(()=>verifyDispatch(env,sha,[...changes,'tasun-api/worker_tasun.js'],hashes)));
test('reject config drift',()=>assert.throws(()=>verifyDispatch(env,sha,changes,{...hashes,staging:'wrong'})));
const bind=()=>[{name:'DB',type:'d1',database_id:D1},...Object.entries({TASUN_OFFICIAL_ITEM_NUMBERS:'1',TASUN_ALLOW_BROWSER_SESSION_BRIDGE:'0',TASUN_BROWSER_SESSION_BRIDGE_STRICT:'1',STAGING_PREVIEW_CORS_PROJECT_DOMAIN:'tasun-g3-pr104-preview.pages.dev'}).map(([name,text])=>({name,type:'plain_text',text})),{name:'AUTH_SECRET',type:'secret_text',text:'PRIVATE_FIXTURE'}];
function fixture(){
 const d={id:DEPLOYMENT,versions:[{version_id:VERSION,percentage:100}]};
 const x={list:{deployments:[structuredClone(d)]},detail:structuredClone(d),versions:{items:[{id:VERSION}]},version:{id:VERSION,resources:{bindings:bind()}},settings:{bindings:bind()},calls:[]};
 x.get=async p=>{x.calls.push(p);const result=p==='/deployments'?x.list:p==='/deployments/'+DEPLOYMENT?x.detail:p.startsWith('/versions?')?x.versions:p==='/versions/'+VERSION?x.version:p==='/settings'?x.settings:null;return {success:true,errors:[],result};};return x;
}
test('all GET metadata gates and deidentified output',async()=>{const f=fixture(),out=await verifyLive(f.get);assert.equal(out.deployAuthorized,false);assert.equal(out.traffic,100);assert.equal(f.calls.length,6);assert.equal(f.calls.at(-1),'/deployments');assert.doesNotMatch(JSON.stringify(out),/PRIVATE_FIXTURE|AUTH_SECRET/);});
for(const [label,change] of [['wrong deployment',f=>f.list.deployments[0].id='wrong'],['partial traffic',f=>f.list.deployments[0].versions[0].percentage=99],['split traffic',f=>f.list.deployments[0].versions.push({version_id:'other',percentage:0})],['wrong detail',f=>f.detail.id='wrong'],['rollback absent',f=>f.versions.items=[]],['wrong version',f=>f.version.id='wrong'],['missing binding metadata',f=>delete f.version.resources.bindings],['production D1',f=>f.version.resources.bindings[0].database_id='ecb1ff1d-eb3d-4fe8-ba2c-8b7cc884bd84'],['ambiguous DB ID',f=>f.settings.bindings[0].id='other'],['second D1',f=>f.settings.bindings.push({name:'OTHER',type:'d1',id:D1})],['old enabled',f=>f.settings.bindings.push({name:'TASUN_OFFICIAL_DATASET_DIAGNOSTIC_ENABLED',type:'plain_text',text:'1'})],['new enabled',f=>f.version.resources.bindings.push({name:'TASUN_A197_PROJECTION_ENABLED',type:'plain_text',text:'1'})],['unknown flag value',f=>f.settings.bindings.push({name:'TASUN_A197_PROJECTION_ENABLED',type:'secret_text'})],['residual diagnostic variable',f=>f.settings.bindings.push({name:'TASUN_OFFICIAL_DATASET_DIAGNOSTIC_ADMIN',type:'plain_text',text:'PRIVATE_FIXTURE'})],['runtime drift',f=>f.settings.bindings[1].text='0']])test(label,async()=>{const f=fixture();change(f);await assert.rejects(()=>verifyLive(f.get));});
test('active deployment changes during checks',async()=>{const f=fixture(),get=f.get;await assert.rejects(()=>verifyLive(async p=>{if(p==='/deployments'&&f.calls.length>0)f.list.deployments[0].id='changed';return get(p);}));});
test('API error fails closed',async()=>assert.rejects(()=>verifyLive(async()=>({success:false,errors:[],result:{}}))));
test('fixed GET only, no redirect, no arbitrary path',async()=>{let called=0;const get=makeGet('a'.repeat(32),'fictional',async (u,o)=>{called++;assert.match(u,/^https:\/\/api\.cloudflare\.com\/client\/v4\/accounts\/a{32}\/workers\/scripts\/tasun-worker-staging\/deployments$/);assert.equal(o.method,'GET');assert.equal(o.redirect,'error');return {status:200,text:async()=>'{"success":true}'};});await get('/deployments');await assert.rejects(()=>get('/other'));assert.equal(called,1);});
test('missing credential rejected',()=>assert.throws(()=>makeGet('a'.repeat(32),'',()=>{})));
test('A199 branch cannot reach deploy action',()=>{const w=readFileSync(new URL('../.github/workflows/deploy-tasun-worker-staging.yml',import.meta.url),'utf8');assert.ok(w.includes("if: "+'$'+"{{ github.ref != '"+REF+"' }}"));const job=w.slice(w.indexOf('  a199-preflight:'));assert.ok(job.includes("if: "+'$'+"{{ github.ref == '"+REF+"' }}"));assert.doesNotMatch(job,/wrangler-action|wrangler deploy|curl |workflow_dispatch:/);assert.match(job,/node scripts\/a199-staging-worker-preflight\.mjs/);});

test('diagnostics classify each rejected stage; no raw values',async()=>{
 for(const [stage,code,change] of [
  ['deployment-list-initial','ACTIVE_BASELINE',f=>f.list.deployments[0].id='PRIVATE_DEPLOYMENT'],
  ['deployment-detail','ACTIVE_BASELINE',f=>f.detail.id='PRIVATE_DETAIL'],
  ['rollback-list','ROLLBACK_NOT_LATEST_DEPLOYABLE',f=>f.versions.items=[{id:'PRIVATE_VERSION'}]],
  ['version-detail','BINDING_SCHEMA',f=>delete f.version.resources.bindings],
  ['settings','DIAGNOSTIC_NOT_DISABLED',f=>f.settings.bindings.push({name:'TASUN_A197_PROJECTION_ENABLED',type:'plain_text',text:'PRIVATE_FLAG'})]
 ]){
  const f=fixture();change(f);
  await assert.rejects(()=>verifyLive(f.get),e=>{const report=formatFailure(e);assert.equal(report.stage,stage);assert.equal(report.code,code);assert.equal(report.deployAuthorized,false);assert.ok(report.responseShape);assert.doesNotMatch(JSON.stringify(report),/PRIVATE_|AUTH_SECRET/);return true;});
 }
});
test('final deployment drift is distinctly identified',async()=>{const f=fixture(),get=f.get;await assert.rejects(()=>verifyLive(async p=>{if(p==='/deployments'&&f.calls.length>0)f.list.deployments[0].id='PRIVATE_DRIFT';return get(p);}),e=>{assert.equal(formatFailure(e).stage,'deployment-list-final');return true;});});
test('array result vs expected envelope reports types, not provider strings or keys',async()=>{
 const get=makeGet('a'.repeat(32),'PRIVATE_TOKEN',async()=>({status:200,text:async()=>JSON.stringify({success:true,errors:[],result:[{id:'PRIVATE_ID',PRIVATE_KEY:'PRIVATE_VALUE',versions:[]} ]})}));
 await assert.rejects(()=>verifyLive(get),e=>{const v=formatFailure(e);assert.equal(v.code,'API_RESPONSE');assert.equal(v.stage,'deployment-list-initial');assert.equal(v.httpStatus,200);assert.equal(v.responseShape.result,'array');assert.equal(v.responseShape.resultArray.count,1);assert.equal(v.responseShape.resultArray.first.id,'string');assert.doesNotMatch(JSON.stringify(v),/PRIVATE_/);return true;});
});
test('HTTP failure status only, no reading raw error body',async()=>{
 let reads=0,requests=0;
 const get=makeGet('a'.repeat(32),'PRIVATE_TOKEN',async()=>{requests++;return{status:403,text:async()=>{reads++;return'PRIVATE_BODY';}};});
 await assert.rejects(()=>verifyLive(get),e=>{const v=formatFailure(e);assert.equal(v.code,'HTTP_FAILURE');assert.equal(v.httpStatus,403);assert.equal(v.responseShape,null);return true;});assert.equal(reads,0);assert.equal(requests,1);
});
for(const [code,fn] of [['GET_FAILED',async()=>{throw Error('PRIVATE_NETWORK_URL');}],['BODY_READ_FAILED',async()=>({status:200,text:async()=>{throw Error('PRIVATE_BODY');}})],['JSON_INVALID',async()=>({status:200,text:async()=>'PRIVATE_NON_JSON'})],['RESPONSE_LIMIT',async()=>({status:200,text:async()=>'x'.repeat(2*1024*1024+1)})]])test('safe transport report '+code,async()=>{
 let requests=0;const get=makeGet('a'.repeat(32),'PRIVATE_TOKEN',async()=>{requests++;return fn();});
 await assert.rejects(()=>verifyLive(get),e=>{const v=formatFailure(e);assert.equal(v.code,code);assert.equal(v.stage,'deployment-list-initial');assert.equal(v.httpStatus,code==='GET_FAILED'?null:200);assert.doesNotMatch(JSON.stringify(v),/PRIVATE_/);return true;});assert.equal(requests,1);
});
test('untrusted error object cannot forge report or inject arbitrary keys',()=>{const v=formatFailure({stage:'PRIVATE_STAGE',code:'PRIVATE_CODE',httpStatus:200,responseShape:{PRIVATE_KEY:'PRIVATE_VALUE'},message:'PRIVATE_MESSAGE'});assert.equal(v.stage,'unknown');assert.equal(v.code,'UNEXPECTED');assert.equal(v.httpStatus,null);assert.equal(v.responseShape,null);assert.doesNotMatch(JSON.stringify(v),/PRIVATE_/);});
test('dispatch errors preserve approved rejection codes',()=>{assert.throws(()=>verifyDispatch({...env,EXPECTED_SHA:'b'.repeat(40)},sha,changes,hashes),e=>{assert.equal(formatFailure(e).code,'SHA_MISMATCH');return true;});});
test('CLI only logs allowlisted report, never raw caught error',()=>{const s=readFileSync(new URL('../scripts/a199-staging-worker-preflight.mjs',import.meta.url),'utf8');assert.match(s,/console\.error\(JSON\.stringify\(formatFailure\(e\)\)\)/);assert.doesNotMatch(s,/console\.error\(e(?:\.|\))/);});

test('A19-12 observed 100-item rollback envelope: null errors/messages only with explicit success',async()=>{
 const f=fixture(),get=f.get;f.versions.items.push(...Array.from({length:99},(_,i)=>({id:'fictional-old-'+i})));
 const out=await verifyLive(async p=>{const v=await get(p);return p.startsWith('/versions?')?{...v,errors:null,messages:null,result_info:{count:100}}:v;});
 assert.equal(out.deployAuthorized,false);assert.equal(f.calls.length,6);
});
for(const [name,change,code] of [
 ['false success',v=>v.success=false,'API_RESPONSE'],
 ['missing success',v=>delete v.success,'API_RESPONSE'],
 ['missing errors',v=>delete v.errors,'API_RESPONSE'],
 ['missing messages',v=>delete v.messages,'API_RESPONSE'],
 ['non-null message',v=>v.messages=[{message:'PRIVATE'}],'API_RESPONSE'],
 ['nonempty errors',v=>v.errors=[{code:1,message:'PRIVATE'}],'API_RESPONSE'],
 ['wrong result type',v=>v.result=[],'API_RESPONSE'],
 ['wrong first version',v=>v.result.items.unshift({id:'wrong'}),'ROLLBACK_NOT_LATEST_DEPLOYABLE'],
 ['empty versions',v=>v.result.items=[],'ROLLBACK_NOT_LATEST_DEPLOYABLE']
])test('A19-12 rollback rejects '+name,async()=>{const f=fixture(),get=f.get;await assert.rejects(()=>verifyLive(async p=>{const v=await get(p);if(p.startsWith('/versions?')){v.errors=null;v.messages=null;change(v);}return v;}),e=>{assert.equal(formatFailure(e).stage,'rollback-list');assert.equal(formatFailure(e).code,code);return true;});assert.equal(f.calls.length,3);});
test('A19-12 no blanket acceptance on other endpoints',async()=>{const f=fixture(),get=f.get;await assert.rejects(()=>verifyLive(async p=>{const v=await get(p);return p==='/deployments'?{...v,errors:null,messages:null}:v;}),e=>{assert.equal(formatFailure(e).code,'API_RESPONSE');return true;});assert.equal(f.calls.length,1);});
test('A19-12 later D1 mismatch still rejected after compatible rollback list',async()=>{const f=fixture(),get=f.get;f.version.resources.bindings[0].database_id='wrong';await assert.rejects(()=>verifyLive(async p=>{const v=await get(p);return p.startsWith('/versions?')?{...v,errors:null,messages:null}:v;}),e=>{assert.equal(formatFailure(e).stage,'version-detail');assert.equal(formatFailure(e).code,'D1_ISOLATION');return true;});assert.equal(f.calls.length,4);});

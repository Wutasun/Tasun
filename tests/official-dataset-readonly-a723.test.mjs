import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {readFileSync} from 'node:fs';
import worker from '../tasun-api/worker_tasun.js';
const PATH='/api/tasun/official-documents/dataset-readonly';
const HOST='https://tasun-worker-staging.wutasun.workers.dev';
const ORIGIN='https://tasun-auth-roster-preview.tasun-g3-pr104-preview.pages.dev';
const DOC='official-documents',OPT='official-documents-dropdown-options';
const admin='fictional-a723-admin',secret='fictional-isolated-test-only-not-a-live-secret';
const epoch=Date.now(),iso=n=>new Date(Math.floor(n/1000)*1000).toISOString().replace('.000Z','Z');
const matrix={users:{[admin]:{'汐東收發文明細表.html':{page_access:true,official_doc_detail_edit:true},'汐東收發文登錄表.html':{page_access:true,official_doc_register_save:true},'汐東文件管理表.html':{official_doc_detail:true,official_doc_register:true}}}};
const copy=x=>JSON.parse(JSON.stringify(x));
const row=(key,uid,data,deleted=0)=>({resourceKey:key,uid,data:JSON.stringify({uid,pk:uid,resourceKey:key,rev:10,updatedAt:10,deleted:!!deleted,...data}),rev:10,updatedAt:10,deleted});
const docs=[row(DOC,'fictional-row',{項次:'1',主旨:'PRIVATE_FIXTURE_TEXT',附件:'https://fixture.invalid/private',文件處理歷程:[{階段UID:'fictional-stage',rev:10,updatedAt:10,deleted:'false'},{階段UID:'fictional-stage-deleted',rev:10,updatedAt:10,deleted:true}]}),row(DOC,'fictional-deleted',{項次:'1',文件處理歷程:[]},1),row(OPT,'official-documents-options-r715',{schema:'r715-option-tombstone-v1',fields:{fixture:{one:{value:'PRIVATE_FIXTURE_OPTION',rev:10,updatedAt:10,deleted:false},two:{value:'PRIVATE_FIXTURE_TOMBSTONE',rev:11,updatedAt:11,deleted:true}}}})];
// Synthetic signatures use only a fictional local test secret. No live token issued.
const token=(u=admin,r='admin',exp=epoch+3600000)=>{const a=Buffer.from(JSON.stringify({alg:'HS256',typ:'TJWT'})).toString('base64url'),b=Buffer.from(JSON.stringify({u,r,exp})).toString('base64url');return a+'.'+b+'.'+createHmac('sha256',secret).update(a+'.'+b).digest('base64url');};
let forbiddenNetwork=0;
const originalFetch=globalThis.fetch;
test.before(()=>{globalThis.fetch=async()=>{forbiddenNetwork++;throw Error('FORBIDDEN_NETWORK');};});
test.after(()=>{globalThis.fetch=originalFetch;assert.equal(forbiddenNetwork,0);});
function fixture(){
 const f={calls:[],snapshots:0,rows:copy(docs),matrix:copy(matrix),role:'admin',enabled:1,mutate:null,dbFailure:false,authChanged:false};
 f.env={AUTH_SECRET:secret,STAGING_PREVIEW_CORS_PROJECT_DOMAIN:'tasun-g3-pr104-preview.pages.dev',TASUN_OFFICIAL_DATASET_DIAGNOSTIC_ENABLED:'1',TASUN_OFFICIAL_DATASET_DIAGNOSTIC_ADMIN:admin,TASUN_OFFICIAL_DATASET_DIAGNOSTIC_NOT_BEFORE:iso(epoch-60000),TASUN_OFFICIAL_DATASET_DIAGNOSTIC_EXPIRES_ON:iso(epoch+1800000)};
 const forbidden=()=>{f.calls.push('FORBIDDEN_SQL');throw Error('FORBIDDEN_SQL');};
 f.env.DB={batch:forbidden,exec:forbidden,prepare(sql){
  const normalized=sql.trim().replace(/\s+/g,' ');
  const user=/^SELECT username, pass_hash, role, enabled, createdAt, updatedAt FROM tasun_users WHERE TRIM\(username, char\([\d,]+\)\)=\?$/.test(normalized);
  const auth=/^SELECT username, role, btn1, btn2, btn3, btn4, btn5, updatedAt FROM tasun_auth WHERE TRIM\(username, char\([\d,]+\)\)=\?$/.test(normalized);
  const grant=normalized==='SELECT json FROM tasun_store WHERE id=?';
  const snapshot=normalized==='SELECT resourceKey, uid, data, updatedAt, rev, deleted FROM tasun_rows WHERE resourceKey IN (?, ?) ORDER BY resourceKey ASC, updatedAt DESC, uid ASC LIMIT 10001';
  if(!user&&!auth&&!grant&&!snapshot)return forbidden();
  f.calls.push(user?'user':auth?'auth':grant?'grant':'snapshot');
  return{bind(...args){assert.deepEqual(args,user||auth?[admin]:grant?['auth-table:permMatrix']:[DOC,OPT]);return{run:forbidden,all:async()=>{
   if(f.dbFailure)throw Error('PRIVATE_FIXTURE_DATABASE_ERROR');
   if(user)return{success:true,results:[{username:admin,enabled:f.enabled,pass_hash:'PRIVATE_FIXTURE_HASH',role:f.role}]};
   if(auth)return{success:true,results:[{username:admin,role:f.authChanged&&f.snapshots>0?'read':f.role}]};
   if(grant)return{success:true,results:[{json:JSON.stringify(f.matrix)}]};
   f.snapshots++;const rows=copy(f.rows);if(f.mutate&&f.snapshots===2)f.mutate(rows);return{success:true,results:rows};
  }};}};
 }};
 f.request=({host=HOST,origin=ORIGIN,method='POST',suffix='',body,authorization='Bearer '+token(),extra={}}={})=>new Request(host+PATH+suffix,{method,headers:{Origin:origin,...(authorization?{Authorization:authorization}:{}),...extra},...(body===undefined?{}:{body})});
 return f;
}
async function run(f,opts){const res=await worker.fetch(f.request(opts),f.env),body=await res.json();assert.equal(res.headers.get('cache-control'),'no-store');assert.ok(!f.calls.includes('FORBIDDEN_SQL'));assert.equal(forbiddenNetwork,0);assert.doesNotMatch(JSON.stringify(body),/PRIVATE_FIXTURE|fictional-row|fictional-stage|fictional-a723-admin|fixture\.invalid/);return{status:res.status,body};}
test('route before initialization; default config remains disabled',()=>{
 const src=readFileSync(new URL('../tasun-api/worker_tasun.js',import.meta.url),'utf8'),i=src.indexOf("if (path === '/api/tasun/official-documents/dataset-readonly'");
 assert.ok(i>=0&&i<src.indexOf('await ensureSchema(env)'));
 const region=src.slice(i,src.indexOf('await ensureSchema(env)'));
 assert.match(region,/requireAdmin:true,allowAccessHeader:false,allowBrowserSessionBridge:false/);
 assert.doesNotMatch(readFileSync(new URL('../tasun-api/wrangler.staging.toml',import.meta.url),'utf8'),/TASUN_OFFICIAL_DATASET_DIAGNOSTIC_ENABLED\s*=\s*"1"/);
});
test('actual Worker two SELECT snapshots, full auth, zero writes and deidentified output',async()=>{
 const f=fixture(),before=JSON.stringify(f.rows),v=await run(f);
 assert.equal(v.status,200);assert.equal(v.body.ok,true);assert.equal(v.body.snapshotsEqual,true);
 assert.deepEqual(v.body.counts,{documents:2,activeDocuments:1,deletedDocuments:1,optionRows:1,activeOptionRows:1,optionRecords:2,deletedOptionRecords:1,stages:2,deletedStages:1,legacyFalseStages:1,projectedDocuments:2,projectedOptionRows:1});
 assert.ok(Object.values(v.body.anomalies).every(x=>x===0));assert.deepEqual(f.calls,['user','auth','grant','snapshot','snapshot','user','auth','grant']);assert.equal(JSON.stringify(f.rows),before);
});
for(const [name,change,opts,status] of [
 ['disabled',f=>delete f.env.TASUN_OFFICIAL_DATASET_DIAGNOSTIC_ENABLED,{},503],
 ['production host',()=>{}, {host:'https://tasun-worker.wutasun.workers.dev'},503],
 ['wrong staging config',f=>f.env.STAGING_PREVIEW_CORS_PROJECT_DOMAIN='wrong.invalid',{},503],
 ['expired window',f=>f.env.TASUN_OFFICIAL_DATASET_DIAGNOSTIC_EXPIRES_ON=iso(epoch-1000),{},503],
 ['overlong window',f=>f.env.TASUN_OFFICIAL_DATASET_DIAGNOSTIC_EXPIRES_ON=iso(epoch+7200000),{},503],
 ['wrong origin',()=>{}, {origin:'https://wutasun.github.io'},403],
 ['wrong method',()=>{}, {method:'GET'},405],
 ['subpath',()=>{}, {suffix:'/other'},405],
 ['query injection',()=>{}, {suffix:'?resourceKey=anything'},400],
 ['body rejected',()=>{}, {body:'{}'},400],
 ['missing session',()=>{}, {authorization:''},403],
 ['forged bearer',()=>{}, {authorization:'Bearer invalid'},403],
 ['legacy bridge and Access header rejected',f=>f.env.TASUN_ALLOW_BROWSER_SESSION_BRIDGE='1',{authorization:'',extra:{'x-tasun-user':admin,'x-tasun-role':'admin','x-tasun-session-bridge':'1','Cf-Access-Authenticated-User-Email':'fictional@example.invalid'}},403],
 ['expired session',()=>{}, {authorization:'Bearer '+token(admin,'admin',epoch-1000)},403],
 ['Read role',f=>f.role='read',{},403],
 ['Write role',f=>f.role='write',{},403],
 ['disabled account',f=>f.enabled=0,{},403],
 ['wrong configured operator',f=>f.env.TASUN_OFFICIAL_DATASET_DIAGNOSTIC_ADMIN='other',{},403],
 ['missing page grant',f=>delete f.matrix.users[admin]['汐東收發文登錄表.html'],{},403],
 ['conflicting page grant',f=>f.matrix.users[admin]['official-doc-detail']={page_access:false}, {},403],
 ['ambiguous matrix user',f=>f.matrix.users[admin.toUpperCase()]=copy(f.matrix.users[admin]),{},403],
 ['database error sanitized',f=>f.dbFailure=true,{},503]
])test(name,async()=>{const f=fixture();change(f);const v=await run(f,opts);assert.equal(v.status,status);assert.equal(f.snapshots,0);assert.equal(v.body.ok,false);});
test('cookie existing signed session allowed',async()=>{const f=fixture();assert.equal((await run(f,{authorization:'',extra:{Cookie:'tasun_session_v4='+token()}})).status,200);});
test('authority changes after reads fail closed',async()=>{const f=fixture();f.authChanged=true;const v=await run(f);assert.equal(v.status,403);assert.equal(v.body.error,'AUTHORITY_CHANGED');assert.equal(f.snapshots,2);});
test('same count changed content is not a verified snapshot',async()=>{const f=fixture();f.mutate=rows=>{rows[0].data=rows[0].data.replace('PRIVATE_FIXTURE_TEXT','PRIVATE_FIXTURE_CHANGED')};const v=await run(f);assert.equal(v.status,409);assert.equal(v.body.error,'SNAPSHOT_CHANGED');});
test('duplicate active item and stage, invalid stage revision are reported without raw values',async()=>{const f=fixture();const newRow=copy(f.rows[0]);newRow.uid='fictional-new';let d=JSON.parse(newRow.data);d.uid=d.pk=newRow.uid;d.文件處理歷程[0].rev=0;newRow.data=JSON.stringify(d);f.rows.push(newRow);const v=await run(f);assert.equal(v.status,409);assert.equal(v.body.anomalies.duplicateItem,1);assert.ok(v.body.anomalies.duplicateStageUid>0);assert.equal(v.body.anomalies.invalidStageVersion,1);});
test('embedded UID mismatch, invalid version and deleted flags fail',async()=>{const f=fixture();const d=JSON.parse(f.rows[0].data);d.uid='different';d.rev=1;d.deleted=true;f.rows[0].data=JSON.stringify(d);const v=await run(f);assert.equal(v.status,409);assert.ok(v.body.anomalies.identityMismatch>0);assert.ok(v.body.anomalies.invalidVersion>0);assert.ok(v.body.anomalies.invalidDeleted>0);});
test('logical dedupe loss is not called complete',async()=>{const f=fixture();const a=JSON.parse(f.rows[0].data);a.sourceId='same';f.rows[0].data=JSON.stringify(a);const b=JSON.parse(f.rows[1].data);b.sourceId='same';f.rows[1].data=JSON.stringify(b);const v=await run(f);assert.equal(v.status,409);assert.equal(v.body.anomalies.projectionLoss,1);});
test('option schema corruption and invalid stage deleted marker fail',async()=>{const f=fixture();const a=JSON.parse(f.rows[0].data);a.文件處理歷程[0].deleted='unknown';f.rows[0].data=JSON.stringify(a);const b=JSON.parse(f.rows[2].data);b.schema='unknown';f.rows[2].data=JSON.stringify(b);const v=await run(f);assert.equal(v.status,409);assert.equal(v.body.anomalies.invalidOption,1);assert.equal(v.body.anomalies.invalidStage,1);});
test('limit exceeds 5000 per resource cannot be called complete',async()=>{const f=fixture();f.rows=Array.from({length:5001},(_,i)=>row(DOC,'fictional-'+i,{項次:String(i+1),文件處理歷程:[]}));const v=await run(f);assert.equal(v.status,503);assert.equal(f.snapshots,1);});
test('empty snapshot is explicitly distinguished from historical completeness',async()=>{const f=fixture();f.rows=[];const v=await run(f);assert.equal(v.status,200);assert.equal(v.body.emptyDocuments,true);assert.equal(v.body.scope,'STAGING_CLOUD_SNAPSHOT_ONLY');});


 // A-7-35: only empty byte streams may pass the ingress check.
 for(const length of [undefined,'0'])test('A735 empty stream '+String(length),async()=>{
  const f=fixture(), stream=new ReadableStream({start(c){c.close();}});
  const req=new Request(HOST+PATH,{method:'POST',duplex:'half',body:stream,headers:{Origin:ORIGIN,Authorization:'Bearer '+token(),...(length===undefined?{}:{'content-length':length})}});
  const res=await worker.fetch(req,f.env);assert.equal(res.status,200);
  assert.deepEqual(f.calls,['user','auth','grant','snapshot','snapshot','user','auth','grant']);
 });
 for(const [name,make,length] of [
  ['nonempty',()=>new ReadableStream({start(c){c.enqueue(new Uint8Array([32]));c.close();}}),'0'],
  ['invalid length',()=>new ReadableStream({start(c){c.close();}}),'1'],
  ['error',()=>new ReadableStream({start(c){c.error(Error('fictional'));}}),undefined],
  ['timeout',()=>new ReadableStream({}),undefined]
 ])test('A735 rejects '+name,async()=>{
  const f=fixture(),req=new Request(HOST+PATH,{method:'POST',duplex:'half',body:make(),headers:{Origin:ORIGIN,Authorization:'Bearer '+token(),...(length===undefined?{}:{'content-length':length})}});
  const res=await worker.fetch(req,f.env);assert.equal(res.status,400);assert.deepEqual(f.calls,[]);
 });

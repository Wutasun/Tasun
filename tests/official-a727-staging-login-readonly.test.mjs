import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,createHmac} from 'node:crypto';
import {readFileSync} from 'node:fs';
import worker from '../tasun-api/worker_tasun.js';

const HOST='https://tasun-worker-staging.wutasun.workers.dev';
const PROD='https://tasun-worker.wutasun.workers.dev';
const PROJECT='tasun-g3-pr104-preview.pages.dev';
const ORIGIN='https://tasun-auth-roster-preview.'+PROJECT;
const LOGIN='/api/tasun/login',DIAG='/api/tasun/official-documents/dataset-readonly';
const USER='fictional-a727-user',PASS='fictional-password-only-for-isolated-test',SECRET='fictional-a727-hmac-only-not-a-live-secret';
const ttl=8*60*60*1000;
const hash=createHash('sha256').update(PASS).digest('hex');
const clone=v=>JSON.parse(JSON.stringify(v));
let network=0;
const originalFetch=globalThis.fetch;
test.before(()=>{globalThis.fetch=async()=>{network++;throw Error('FORBIDDEN_NETWORK');};});
test.after(()=>{globalThis.fetch=originalFetch;assert.equal(network,0);});

function fixture(){
 const f={queries:[],forbidden:0,users:[{username:USER,pass_hash:hash,role:'admin',enabled:1}],auth:[{username:USER,role:'admin'}],dbError:false,diagReads:0};
 const now=Date.now(),iso=n=>new Date(Math.floor(n/1000)*1000).toISOString().replace('.000Z','Z');
 f.env={AUTH_SECRET:SECRET,STAGING_PREVIEW_CORS_PROJECT_DOMAIN:PROJECT,
  TASUN_ALLOW_BROWSER_SESSION_BRIDGE:'0',TASUN_BROWSER_SESSION_BRIDGE_STRICT:'1'};
 f.enableFixtureDiagnostic=()=>{
  Object.assign(f.env,{TASUN_OFFICIAL_DATASET_DIAGNOSTIC_ENABLED:'1',TASUN_OFFICIAL_DATASET_DIAGNOSTIC_ADMIN:USER,
   TASUN_OFFICIAL_DATASET_DIAGNOSTIC_NOT_BEFORE:iso(now-60000),TASUN_OFFICIAL_DATASET_DIAGNOSTIC_EXPIRES_ON:iso(now+1800000)});
 };
 const deny=()=>{f.forbidden++;throw Error('FICTIONAL_FORBIDDEN_SQL');};
 f.env.DB={batch:deny,exec:deny,prepare(sql){
  const norm=sql.trim().replace(/\s+/g,' ');
  const user=/^SELECT username, pass_hash, role, enabled, createdAt, updatedAt FROM tasun_users WHERE TRIM\(username, char\([\d,]+\)\)=\?$/.test(norm);
  const auth=/^SELECT username, role, btn1, btn2, btn3, btn4, btn5, updatedAt FROM tasun_auth WHERE TRIM\(username, char\([\d,]+\)\)=\?$/.test(norm);
  const grant=norm==='SELECT json FROM tasun_store WHERE id=?';
  const snapshot=norm==='SELECT resourceKey, uid, data, updatedAt, rev, deleted FROM tasun_rows WHERE resourceKey IN (?, ?) ORDER BY resourceKey ASC, updatedAt DESC, uid ASC LIMIT 10001';
  if(!user&&!auth&&!grant&&!snapshot)return deny();
  f.queries.push(user?'user':auth?'auth':grant?'grant':'snapshot');
  return{bind(...args){assert.deepEqual(args,user||auth?[USER]:grant?['auth-table:permMatrix']:['official-documents','official-documents-dropdown-options']);return{run:deny,all:async()=>{
   if(f.dbError)throw Error('FICTIONAL_MISSING_TABLE_PRIVATE_DETAIL');
   if(user)return{success:true,results:clone(f.users)};
   if(auth)return{success:true,results:clone(f.auth)};
   if(grant)return{success:true,results:[{json:JSON.stringify({users:{[USER]:{'汐東收發文明細表.html':{page_access:true,official_doc_detail_edit:true},'汐東收發文登錄表.html':{page_access:true,official_doc_register_save:true},'汐東文件管理表.html':{official_doc_detail:true,official_doc_register:true}}}})}]};
   f.diagReads++;return{success:true,results:[]};
  }};}};
 }};
 return f;
}
function request({host=HOST,path=LOGIN,origin=ORIGIN,method='POST',data={username:USER,password:PASS},raw,headers={}}={}){
 const body=raw===undefined?JSON.stringify(data):raw;
 return new Request(host+path,{method,headers:{...(origin?{Origin:origin}:{}),'Content-Type':'application/json',...headers},...(['GET','HEAD','OPTIONS'].includes(method)?{}:{body})});
}
async function invoke(f,opts={},impl=worker){
 const response=await impl.fetch(request(opts),f.env);
 const body=response.status===204?null:await response.json();
 assert.equal(network,0);
 return{response,body,status:response.status};
}
function checkSignature(value,role,lo,hi){
 assert.equal(typeof value,'string');
 const parts=value.split('.');
 assert.equal(parts.length,3);
 const [header,payload,signature]=parts;
 assert.deepEqual(JSON.parse(Buffer.from(header,'base64url').toString('utf8')),{alg:'HS256',typ:'TJWT'});
 const data=JSON.parse(Buffer.from(payload,'base64url').toString('utf8'));
 assert.equal(data.u,USER);assert.equal(data.r,role);
 assert.ok(Number.isSafeInteger(data.exp)&&data.exp>=lo+ttl&&data.exp<=hi+ttl);
 const expected=createHmac('sha256',SECRET).update(header+'.'+payload).digest('base64url');
 // Never log or include even synthetic signed values in test assertion output.
 assert.ok(signature===expected,'fixture signature must match existing HMAC contract');
 return data;
}
function refused(f,v,status,error,queries){
 assert.equal(v.status,status);assert.equal(v.body.ok,false);assert.equal(v.body.error,error);
 assert.equal(v.response.headers.get('set-cookie'),null);
 assert.equal(Object.hasOwn(v.body,'token'),false);
 assert.doesNotMatch(JSON.stringify(v.body),/FICTIONAL_MISSING_TABLE|fictional-password/);
 assert.equal(f.forbidden,0);
 if(queries)assert.deepEqual(f.queries,queries);
}
for(const role of ['admin','write','read'])test('exact Staging '+role+' uses existing password and signed session with zero initialization',async()=>{
 const f=fixture();f.auth[0].role=role;f.users[0].role='admin';
 const before=JSON.stringify([f.users,f.auth]),lo=Date.now();
 const v=await invoke(f),hi=Date.now();
 assert.equal(v.status,200);assert.equal(v.body.ok,true);assert.equal(v.body.user,USER);assert.equal(v.body.role,role);
 const payload=checkSignature(v.body.token,role,lo,hi);assert.equal(v.body.exp,payload.exp);
 const cookie=v.response.headers.get('set-cookie');
 assert.ok(cookie==='tasun_session_v4='+encodeURIComponent(v.body.token)+'; Path=/; HttpOnly; Secure; SameSite=None; Max-Age=28800','unchanged existing cookie contract');
 assert.equal(v.response.headers.get('cache-control'),'no-store');
 assert.deepEqual(f.queries,['user','auth']);assert.equal(f.forbidden,0);
 assert.equal(JSON.stringify([f.users,f.auth]),before);
});
for(const [name,change,opts,status,error,queries] of [
 ['wrong password',()=>{}, {data:{username:USER,password:'wrong'}},401,'BAD_CRED',['user','auth']],
 ['disabled user',f=>f.users[0].enabled=0,{},401,'NO_USER',['user','auth']],
 ['missing user',f=>f.users=[],{},401,'NO_USER',['user','auth']],
 ['missing auth row',f=>f.auth=[],{},401,'NO_USER',['user','auth']],
 ['duplicate user',f=>f.users.push(clone(f.users[0])),{},401,'NO_USER',['user','auth']],
 ['duplicate auth row',f=>f.auth.push(clone(f.auth[0])),{},401,'NO_USER',['user','auth']],
 ['missing credentials',()=>{}, {data:{}},400,'BAD_INPUT',[]],
 ['malformed body',()=>{}, {raw:'not-json'},400,'BAD_INPUT',[]],
 ['invalid secret',f=>f.env.AUTH_SECRET='short',{},503,'AUTH_CONFIGURATION',[]],
 ['wrong method',()=>{}, {method:'GET'},405,'METHOD',[]],
 ['missing tables do not bootstrap',f=>f.dbError=true,{},503,'AUTH_UNAVAILABLE',['user']],
 ['missing binding does not bootstrap',f=>delete f.env.DB,{},503,'AUTH_UNAVAILABLE',[]],
 ['mismatched staging project fails closed',f=>f.env.STAGING_PREVIEW_CORS_PROJECT_DOMAIN='wrong.invalid',{},503,'STAGING_LOGIN_CONFIGURATION',[]],
 ['missing staging project fails closed',f=>delete f.env.STAGING_PREVIEW_CORS_PROJECT_DOMAIN,{},503,'STAGING_LOGIN_CONFIGURATION',[]],
 ['production host with staging config fails closed',()=>{}, {host:PROD},503,'STAGING_LOGIN_CONFIGURATION',[]],
 ['lookalike host with staging config fails closed',()=>{}, {host:'https://tasun-worker-staging.example.invalid'},503,'STAGING_LOGIN_CONFIGURATION',[]]
])test(name,async()=>{const f=fixture();change(f);refused(f,await invoke(f,opts),status,error,queries);});
test('role supplied by request cannot override current authority',async()=>{
 const f=fixture();f.auth[0].role='read';
 const v=await invoke(f,{data:{username:USER,password:PASS,role:'admin'},headers:{'x-tasun-role':'admin'}});
 assert.equal(v.status,200);assert.equal(v.body.role,'read');assert.equal(f.forbidden,0);
});
test('existing form payload compatibility is preserved',async()=>{
 const f=fixture();const v=await invoke(f,{raw:new URLSearchParams({payload:JSON.stringify({username:USER,password:PASS})}).toString()});
 assert.equal(v.status,200);assert.equal(v.body.role,'admin');assert.equal(f.forbidden,0);
});
test('Staging preflight does not use database',async()=>{
 const f=fixture();const v=await invoke(f,{method:'OPTIONS'});
 assert.equal(v.status,204);assert.deepEqual(f.queries,[]);assert.equal(f.forbidden,0);
});
test('Production ordinary login still follows existing initialization path',async()=>{
 const f=fixture();delete f.env.STAGING_PREVIEW_CORS_PROJECT_DOMAIN;
 const v=await invoke(f,{host:PROD});
 assert.equal(v.status,500);assert.ok(f.forbidden>0,'existing initializer must still be entered in isolated fixture');assert.deepEqual(f.queries,[]);
 assert.equal(v.response.headers.get('set-cookie'),null);
});
test('Staging non-login path retains existing initialization path',async()=>{
 const f=fixture();const v=await invoke(f,{path:'/api/tasun/me',method:'GET'});
 assert.equal(v.status,500);assert.ok(f.forbidden>0);assert.deepEqual(f.queries,[]);
});
test('new fixture session is accepted by same diagnostic authority without any extra login architecture',async()=>{
 const f=fixture();f.enableFixtureDiagnostic();
 const signed=await invoke(f);assert.equal(signed.status,200);assert.equal(f.forbidden,0);
 const response=await worker.fetch(new Request(HOST+DIAG,{method:'POST',headers:{Origin:ORIGIN,Authorization:'Bearer '+signed.body.token}}),f.env);
 const body=await response.json();assert.equal(response.status,200);assert.equal(body.scope,'STAGING_CLOUD_SNAPSHOT_ONLY');assert.equal(body.snapshotsEqual,true);
 assert.deepEqual(f.queries,['user','auth','user','auth','grant','snapshot','snapshot','user','auth','grant']);assert.equal(f.diagReads,2);assert.equal(f.forbidden,0);
 assert.equal(network,0);
});
test('diagnostic stays disabled after ordinary fixture login by default',async()=>{
 const f=fixture();const signed=await invoke(f);assert.equal(signed.status,200);
 const response=await worker.fetch(new Request(HOST+DIAG,{method:'POST',headers:{Origin:ORIGIN,Authorization:'Bearer '+signed.body.token}}),f.env);
 assert.equal(response.status,503);assert.equal((await response.json()).error,'DIAGNOSTIC_DISABLED');
 assert.deepEqual(f.queries,['user','auth']);assert.equal(f.forbidden,0);
});
// TDD red control: revert only the A-7-27 source regions in memory, never call a live worker.
// CI exercises the original login path and proves the same fixture catches schema attempts.
test('red control original login reaches initialization and fails the zero-write fixture',async()=>{
 const source=readFileSync(new URL('../tasun-api/worker_tasun.js',import.meta.url),'utf8');
 // Remove only the byte-exact A-19-7 route added after the historical A-7-24 baseline.
 const a197Route="      // A-19-7 isolated candidate. Default disabled; intercept before any schema/bootstrap.\n      if (path === '/api/tasun/official-documents/projection-readonly-a197' || path.startsWith('/api/tasun/official-documents/projection-readonly-a197/')) {\n        const headers = new Headers(cors);\n        headers.set('Cache-Control','no-store');\n        try {\n          const {handleA197Candidate}=await import('./official-projection-readonly-a197-candidate.mjs');\n          const adapter=await import('./official-projection-a197-static.mjs');\n          const result=await handleA197Candidate({request,env,hydrateRow,dedupeHydratedRows,adapter,\n            requireSession:()=>requireSession(request,env,{requireAdmin:true,allowAccessHeader:false,allowBrowserSessionBridge:false})});\n          return json(result.body,result.status,headers);\n        } catch (_) { return json({ok:false,error:'DIAGNOSTIC_UNAVAILABLE'},503,headers); }\n      }\n\n";
 assert.equal(source.split(a197Route).length,2);
 assert.ok(source.includes(a197Route+"      // r86：正式同步端點先自動確認 D1 基本表存在"));
 const historicalSource=source.replace(a197Route,'');
 const regions=[...historicalSource.matchAll(/^([ \t]*)\/\/ A-7-27 BEGIN [^\n]+\n[\s\S]*?^\1\/\/ A-7-27 END [^\n]+\n/gm)];
 assert.equal(regions.length,4);
 let baseline=historicalSource;
 for(const [region] of regions){
  const original=region.includes('INITIALIZATION')?'      await ensureSchema(env);\n':'';
  baseline=baseline.replace(region,original);
 }
 const blob=Buffer.from(baseline);
 // Exact approved A-7-24 Worker blob, not a synthetic alternative implementation.
 const actual=createHash('sha1').update('blob '+blob.length+'\0').update(blob).digest('hex');
 assert.equal(actual,'6d64b9dac320c36f07341ecc589768a376a114f3');
 const previous=(await import('data:text/javascript;base64,'+blob.toString('base64'))).default;
 const f=fixture(),v=await invoke(f,{},previous);
 assert.equal(v.status,500);assert.ok(f.forbidden>0);assert.deepEqual(f.queries,[]);assert.equal(v.response.headers.get('set-cookie'),null);
});

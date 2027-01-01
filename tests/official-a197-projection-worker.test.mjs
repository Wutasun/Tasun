import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import worker from '../tasun-api/worker_tasun.js';
import {replay} from '../tasun-api/official-projection-a197-static.mjs';
const HOST='https://tasun-worker-staging.wutasun.workers.dev',ORIGIN='https://tasun-auth-roster-preview.tasun-g3-pr104-preview.pages.dev',PATH='/api/tasun/official-documents/projection-readonly-a197',DOC='official-documents',admin='fictional-a197-admin',secret='fictional-isolated-a197-only-not-live-secret',epoch=Date.now();
const iso=n=>new Date(Math.floor(n/1000)*1000).toISOString().replace('.000Z','Z'),copy=x=>JSON.parse(JSON.stringify(x));
const bare=Array.from({length:8},(_,i)=>({uid:'fictional-row-'+i,pk:'fictional-row-'+i,resourceKey:DOC,項次:String(i+1),文號:'F-'+i,主旨:'PRIVATE_FIXTURE_TEXT',rev:1000,updatedAt:1000,deleted:false,文件處理歷程:[{階段UID:'fictional-stage-'+i,階段類型:'起始文件',階段序號:1,文號:'F-'+i,主旨:'PRIVATE_FIXTURE_TEXT',rev:1000,updatedAt:1000,deleted:false}],展延歷程:[]}));
const canonical=replay(bare,epoch).candidate;
const data=canonical.map((x,i)=>{const y=copy(x);if(i<4)y['距今日天數 (監造)']='old';if(i===4)delete y.備註;return y;});
const token=()=>{const a=Buffer.from(JSON.stringify({alg:'HS256',typ:'TJWT'})).toString('base64url'),b=Buffer.from(JSON.stringify({u:admin,r:'admin',exp:epoch+3600000})).toString('base64url');return a+'.'+b+'.'+createHmac('sha256',secret).update(a+'.'+b).digest('base64url');};
const matrix={users:{[admin]:{'汐東收發文明細表.html':{page_access:true,official_doc_detail_edit:true},'汐東收發文登錄表.html':{page_access:true,official_doc_register_save:true},'汐東文件管理表.html':{official_doc_detail:true,official_doc_register:true}}}};
let network=0;const oldFetch=globalThis.fetch;
test.before(()=>{globalThis.fetch=async()=>{network++;throw Error('NETWORK_FORBIDDEN');};});
test.after(()=>{globalThis.fetch=oldFetch;assert.equal(network,0);});
function fixture(){
 const f={calls:[],reads:0,role:'admin',matrix:copy(matrix),rows:data.map(r=>({resourceKey:DOC,uid:r.uid,rev:r.rev,updatedAt:r.updatedAt,deleted:0,data:JSON.stringify(r)}))};
 f.env={AUTH_SECRET:secret,STAGING_PREVIEW_CORS_PROJECT_DOMAIN:'tasun-g3-pr104-preview.pages.dev',TASUN_A197_PROJECTION_ENABLED:'1',TASUN_A197_PROJECTION_ADMIN:admin,TASUN_A197_PROJECTION_NOT_BEFORE:iso(epoch-60000),TASUN_A197_PROJECTION_EXPIRES_ON:iso(epoch+1800000)};
 const forbidden=()=>{f.calls.push('FORBIDDEN');throw Error('SQL_FORBIDDEN');};
 f.env.DB={batch:forbidden,exec:forbidden,prepare(sql){
  const s=sql.trim().replace(/\s+/g,' '),user=/^SELECT username, pass_hash, role, enabled, createdAt, updatedAt FROM tasun_users WHERE TRIM\(username, char\([\d,]+\)\)=\?$/.test(s),auth=/^SELECT username, role, btn1, btn2, btn3, btn4, btn5, updatedAt FROM tasun_auth WHERE TRIM\(username, char\([\d,]+\)\)=\?$/.test(s),grant=s==='SELECT json FROM tasun_store WHERE id=?',snapshot=s==='SELECT resourceKey, uid, data, updatedAt, rev, deleted FROM tasun_rows WHERE resourceKey=? ORDER BY updatedAt DESC, uid ASC LIMIT 9';
  if(!user&&!auth&&!grant&&!snapshot)return forbidden();f.calls.push(user?'user':auth?'auth':grant?'grant':'snapshot');
  return{bind(...args){assert.deepEqual(args,user||auth?[admin]:grant?['auth-table:permMatrix']:[DOC]);return{run:forbidden,all:async()=>{if(user)return{success:true,results:[{username:admin,enabled:1,role:f.role,pass_hash:'PRIVATE_HASH'}]};if(auth)return{success:true,results:[{username:admin,role:f.role}]};if(grant)return{success:true,results:[{json:JSON.stringify(f.matrix)}]};f.reads++;const rows=copy(f.rows);if(f.drift&&f.reads===2){rows[0].rev++;const changed=JSON.parse(rows[0].data);changed.rev=rows[0].rev;rows[0].data=JSON.stringify(changed);}if(f.inconsistent&&f.reads===2)rows[0].rev++;return{success:true,results:rows};}};}};
 }};
 f.request=({host=HOST,origin=ORIGIN,auth='Bearer '+token(),suffix=''}={})=>new Request(host+PATH+suffix,{method:'POST',headers:{Origin:origin,...(auth?{Authorization:auth}:{})}});
 return f;
}
async function run(f,o){const res=await worker.fetch(f.request(o),f.env),body=await res.json();assert.equal(res.headers.get('cache-control'),'no-store');assert.ok(!f.calls.includes('FORBIDDEN'));assert.equal(network,0);assert.doesNotMatch(JSON.stringify(body),/PRIVATE|fictional-row|fictional-stage|fictional-a197-admin/);return{status:res.status,body};}
test('static exact source reproduces synthetic 8/4/0, original fixture unchanged',()=>{const before=JSON.stringify(data),out=replay(data,epoch);assert.equal(out.projectionCount,4);assert.equal(out.plannedMergeCount,0);assert.equal(out.rejection,'candidate-mismatch');assert.equal(out.strictCandidateEqual,false);assert.equal(JSON.stringify(data),before);});
test('actual Worker candidate signed Admin, double SELECT, zero writes, deidentified output',async()=>{const f=fixture(),before=JSON.stringify(f.rows),v=await run(f);assert.equal(v.status,200);assert.equal(v.body.projectionCount,4);assert.equal(v.body.plannedMergeCount,0);assert.ok(v.body.stages.some(s=>s.fields.some(x=>x.field==='備註'&&x.beforeType==='missing'&&x.afterType==='empty-string')));assert.deepEqual(f.calls,['user','auth','grant','snapshot','snapshot','user','auth','grant','user','auth','grant']);assert.equal(JSON.stringify(f.rows),before);});
for(const [label,change,opts,status,reads] of [['default disabled',f=>delete f.env.TASUN_A197_PROJECTION_ENABLED,{},503,0],['production',()=>{}, {host:'https://tasun-worker.wutasun.workers.dev'},503,0],['wrong origin',()=>{}, {origin:'https://wutasun.github.io'},403,0],['missing session',()=>{},{auth:''},403,0],['Read role',f=>f.role='read',{},403,0],['missing grant',f=>delete f.matrix.users[admin]['汐東收發文登錄表.html'],{},403,0],['snapshot drift',f=>f.drift=true,{},409,2],['inconsistent snapshot metadata',f=>f.inconsistent=true,{},503,2],['query injection',()=>{},{suffix:'?scope=all'},400,0],['subpath',()=>{},{suffix:'/other'},405,0]])test(label,async()=>{const f=fixture();change(f);assert.equal((await run(f,opts)).status,status);assert.equal(f.reads,reads);});

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {handleA197Candidate,profileProjection,PATH,SOURCE_SHA,SOURCE_BLOB} from '../tasun-api/official-projection-readonly-a197-candidate.mjs';
const DOC='official-documents',HOST='https://tasun-worker-staging.wutasun.workers.dev',ORIGIN='https://tasun-auth-roster-preview.tasun-g3-pr104-preview.pages.dev',admin='fictional-a197-admin',epoch=Date.parse('2027-01-01T06:00:00Z');
const iso=n=>new Date(n).toISOString().replace('.000Z','Z'),copy=x=>JSON.parse(JSON.stringify(x));
const matrix={users:{[admin]:{'汐東收發文明細表.html':{page_access:true,official_doc_detail_edit:true},'汐東收發文登錄表.html':{page_access:true,official_doc_register_save:true},'汐東文件管理表.html':{official_doc_detail:true,official_doc_register:true}}}};
function fixture(){
 const f={calls:[],reads:0,auths:0,projected:0,now:epoch,role:'admin',matrix:copy(matrix)};
 f.rows=Array.from({length:8},(_,i)=>({resourceKey:DOC,uid:'PRIVATE_UID_'+i,rev:10,updatedAt:10,deleted:0,data:JSON.stringify({項次:String(i+1),主旨:'PRIVATE_VALUE',附件:'https://fixture.invalid/PRIVATE_LINK',文件處理歷程:[{rev:10,PRIVATE_DYNAMIC_KEY:'PRIVATE_HISTORY'}]})}));
 f.env={STAGING_PREVIEW_CORS_PROJECT_DOMAIN:'tasun-g3-pr104-preview.pages.dev',TASUN_A197_PROJECTION_ENABLED:'1',TASUN_A197_PROJECTION_ADMIN:admin,TASUN_A197_PROJECTION_NOT_BEFORE:iso(epoch-1000),TASUN_A197_PROJECTION_EXPIRES_ON:iso(epoch+1000)};
 const forbidden=()=>{f.calls.push('FORBIDDEN');throw Error('PRIVATE_DB_ERROR');};
 f.env.DB={batch:forbidden,exec:forbidden,prepare(sql){
  const grant=sql==='SELECT json FROM tasun_store WHERE id=?',snapshot=sql==='SELECT resourceKey, uid, data, updatedAt, rev, deleted FROM tasun_rows WHERE resourceKey=? ORDER BY updatedAt DESC, uid ASC LIMIT 9';
  if(!grant&&!snapshot)return forbidden();f.calls.push(grant?'grant':'snapshot');
  return{bind(key){assert.equal(key,grant?'auth-table:permMatrix':DOC);return{run:forbidden,all:async()=>{if(grant)return{success:true,results:[{json:JSON.stringify(f.matrix)}]};f.reads++;const result=copy(f.rows);if(f.mutate&&f.reads===2)f.mutate(result);return{success:true,results:result};}};}};
 }};
 f.requireSession=async()=>{f.auths++;return{ok:!f.deny,me:{u:admin,r:f.role,source:f.source,exp:epoch+2000}};};
 f.hydrateRow=r=>({...JSON.parse(r.data),resourceKey:r.resourceKey,uid:r.uid,rev:r.rev,updatedAt:r.updatedAt,deleted:!!r.deleted});f.dedupeHydratedRows=x=>x;
 // Synthetic adapter contract fixture, not a live frontend reproduction.
 f.adapter={sourceSha:SOURCE_SHA,sourceBlob:SOURCE_BLOB,replay:async raw=>{f.projected++;const prepared=copy(raw);for(let i=0;i<4;i++){prepared[i].備註='';prepared[i].文件處理歷程[0].rev=11;prepared[i].文件處理歷程[0].PRIVATE_DYNAMIC_KEY='OTHER_PRIVATE';}return{raw:copy(raw),remote:copy(raw),prepared,unique:copy(prepared),candidate:copy(prepared),projectionCount:4,plannedMergeCount:0,strictCandidateEqual:false,rejection:'candidate-mismatch'};}};
 f.request=(o={})=>new Request((o.host||HOST)+PATH+(o.suffix||''),{method:o.method||'POST',headers:{Origin:o.origin||ORIGIN},...(o.body===undefined?{}:{body:o.body})});
 return f;
}
async function run(f,opts){const r=await handleA197Candidate({...f,request:f.request(opts),now:()=>f.now});assert.equal(r.headers['Cache-Control'],'no-store');assert.ok(!f.calls.includes('FORBIDDEN'));assert.doesNotMatch(JSON.stringify(r.body),/PRIVATE|OTHER_PRIVATE|fictional-a197-admin|fixture\.invalid/);return r;}
test('registered only before schema and default disabled',()=>{const src=readFileSync(new URL('../tasun-api/worker_tasun.js',import.meta.url),'utf8'),i=src.indexOf("if (path === '/api/tasun/official-documents/projection-readonly-a197'");assert.ok(i>=0&&i<src.indexOf('await ensureSchema(env)'));assert.match(src.slice(i,src.indexOf('await ensureSchema(env)')),/requireAdmin:true,allowAccessHeader:false,allowBrowserSessionBridge:false/);assert.doesNotMatch(readFileSync(new URL('../tasun-api/wrangler.staging.toml',import.meta.url),'utf8'),/TASUN_A197_PROJECTION_ENABLED/);});
test('strict profile missing/empty and nested metadata; privacy',()=>{const a=[{uid:'PRIVATE_UID',文件處理歷程:[{rev:1,PRIVATE_KEY:'PRIVATE_VALUE'}]}],b=copy(a);b[0].備註='';b[0].文件處理歷程[0].rev=2;b[0].文件處理歷程[0].PRIVATE_KEY='OTHER_PRIVATE';const r=profileProjection(a,b);assert.equal(r.differences,3);assert.equal(r.unlistedDifferences,1);assert.ok(r.fields.some(x=>x.field==='文件處理歷程/*/rev'&&x.beforeType==='number'&&x.count===1));assert.ok(r.fields.some(x=>x.field==='備註'&&x.beforeType==='missing'&&x.afterType==='empty-string'));assert.doesNotMatch(JSON.stringify(r),/PRIVATE/);});
test('positive synthetic contract: SELECT only, same snapshot, deidentified report',async()=>{const f=fixture(),before=JSON.stringify(f.rows),r=await run(f);assert.equal(r.status,200);assert.equal(r.body.projectionCount,4);assert.equal(r.body.stages.length,5);assert.equal(f.projected,1);assert.equal(f.auths,3);assert.deepEqual(f.calls,['grant','snapshot','snapshot','grant','grant']);assert.equal(JSON.stringify(f.rows),before);});
for(const [label,change,opts,status] of [
 ['disabled',f=>delete f.env.TASUN_A197_PROJECTION_ENABLED,{},503],
 ['production host',()=>{},{host:'https://tasun-worker.wutasun.workers.dev'},503],
 ['wrong project',f=>f.env.STAGING_PREVIEW_CORS_PROJECT_DOMAIN='other.invalid',{},503],
 ['expired',f=>f.now=epoch+2000,{},503],
 ['wrong origin',()=>{},{origin:'https://wutasun.github.io'},403],
 ['wrong method',()=>{},{method:'GET'},405],
 ['nonempty body',()=>{},{body:'{}'},400],
 ['query',()=>{},{suffix:'?resourceKey=other'},400],
 ['wrong path',()=>{},{suffix:'/other'},405],
 ['missing projector',f=>delete f.adapter,{},503],
 ['mismatched pin',f=>f.adapter.sourceSha='wrong',{},503],
 ['unauthenticated',f=>f.deny=true,{},403],
 ['Read',f=>f.role='read',{},403],
 ['Write',f=>f.role='write',{},403],
 ['unapproved Access fallback',f=>f.source='access',{},403],
 ['missing dual page grant',f=>delete f.matrix.users[admin]['汐東收發文登錄表.html'],{},403]
])test(label,async()=>{const f=fixture();change(f);const r=await run(f,opts);assert.equal(r.status,status);assert.equal(f.reads,0);assert.equal(f.projected,0);});
test('snapshot drift',async()=>{const f=fixture();f.mutate=rows=>rows[0].rev++;assert.equal((await run(f)).status,409);assert.equal(f.projected,0);});
test('extra row',async()=>{const f=fixture();f.rows.push(copy(f.rows[0]));assert.equal((await run(f)).status,503);assert.equal(f.projected,0);});
test('scope mismatch',async()=>{const f=fixture();f.rows[0].resourceKey='another';assert.equal((await run(f)).status,503);assert.equal(f.projected,0);});
test('unexpected merge plan',async()=>{const f=fixture(),original=f.adapter.replay;f.adapter.replay=async x=>({...await original(x),plannedMergeCount:1});assert.equal((await run(f)).status,503);});
test('auth expiry during replay',async()=>{const f=fixture(),original=f.adapter.replay;f.adapter.replay=async x=>{const v=await original(x);f.now=epoch+2000;return v;};assert.equal((await run(f)).status,403);});
test('adapter error sanitized',async()=>{const f=fixture();f.adapter.replay=()=>{throw Error('PRIVATE_VALUE');};assert.equal((await run(f)).status,503);});

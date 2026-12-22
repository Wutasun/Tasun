import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {handleOfficialDocumentOAuthDiagnostic,explicitOfficialDiagnosticGrant} from '../tasun-api/official-document-oauth-diagnostic-candidate.mjs';
const START=Date.parse('2026-12-22T04:00:00Z'),NOW=START+60000;
const prefix='/捷運汐止東湖線監造專案/文/';
const roots=[prefix+'收文',prefix+'收文/write',prefix+'發文',prefix+'發文/write'];
const url='https://tasun-worker.wutasun.workers.dev/api/tasun/official-documents/oauth-diagnostic';
const matrix={users:{fixture:{'汐東收發文明細表.html':{page_access:true,official_doc_detail_edit:true},'汐東收發文登錄表.html':{page_access:true,official_doc_register_save:true},'汐東文件管理表.html':{official_doc_detail:true,official_doc_register:true}}}};
function fixture(){
 const calls=[],queries=[];
 const env={TASUN_OFFICIAL_OAUTH_DIAGNOSTIC_ENABLED:'1',TASUN_OFFICIAL_OAUTH_DIAGNOSTIC_ADMIN:'fixture',TASUN_OFFICIAL_OAUTH_DIAGNOSTIC_NOT_BEFORE:'2026-12-22T04:00:00Z',TASUN_OFFICIAL_OAUTH_DIAGNOSTIC_EXPIRES_ON:'2026-12-22T05:00:00Z',TASUN_OFFICIAL_ATTACHMENT_ENABLED:'0',TASUN_OFFICIAL_ATTACHMENT_POLICY:'explicit-page-grant-v1',TASUN_OFFICIAL_ATTACHMENT_ORIGIN:'https://wutasun.github.io',TASUN_OFFICIAL_ATTACHMENT_RECEIVE_ADMIN_ROOT:roots[0],TASUN_OFFICIAL_ATTACHMENT_RECEIVE_WRITE_ROOT:roots[1],TASUN_OFFICIAL_ATTACHMENT_SEND_ADMIN_ROOT:roots[2],TASUN_OFFICIAL_ATTACHMENT_SEND_WRITE_ROOT:roots[3],TASUN_MATERIAL_ATTACHMENT_ADMIN_ROOT:'/材料',TASUN_MATERIAL_ATTACHMENT_WRITE_ROOT:'/材料/write',TASUN_INSPECTION_ATTACHMENT_ADMIN_ROOT:'/施工',TASUN_INSPECTION_ATTACHMENT_WRITE_ROOT:'/施工/write',TASUN_MATERIAL_DROPBOX_APP_KEY:'fixture-key',TASUN_MATERIAL_DROPBOX_APP_SECRET:'fixture-secret',TASUN_MATERIAL_DROPBOX_REFRESH_TOKEN:'fixture-refresh'};
 env.DB={prepare(sql){queries.push(sql);assert.equal(sql,'SELECT json FROM tasun_store WHERE id=?');return{bind(id){assert.equal(id,'auth-table:permMatrix');return{all:async()=>({results:[{json:JSON.stringify(matrix)}]})};}};}};
 const response=(data,status=200)=>({status,ok:status>=200&&status<300,json:async()=>data});
 const fetchImpl=async (u,init)=>{calls.push(u);assert.equal(init.method,'POST');assert.equal(init.redirect,'manual');if(u==='https://api.dropboxapi.com/oauth2/token')return response({access_token:'fixture-token',token_type:'bearer',expires_in:3600});const b=JSON.parse(init.body);assert.ok(roots.includes(b.path));assert.equal(init.headers.Authorization,'Bearer fixture-token');if(u.endsWith('/files/get_metadata'))return response({'.tag':'folder',id:'id:fixture'+roots.indexOf(b.path),path_lower:b.path.toLowerCase()});assert.equal(u,'https://api.dropboxapi.com/2/files/list_folder');assert.equal(b.limit,1);assert.equal(b.recursive,false);return response({entries:[{name:'private-fixture-name'}],has_more:true});};
 const request=(u=url,method='POST',origin='https://wutasun.github.io',body=null)=>({url:u,method,headers:{get:k=>k.toLowerCase()==='origin'?origin:null},bodyUsed:false,body});
 return {env,calls,queries,request,fetchImpl,now:()=>NOW,requireSession:async()=>({ok:true,me:{u:'fixture',r:'admin',exp:START+8*3600000}})};
}
const run=(f,opts={})=>handleOfficialDocumentOAuthDiagnostic({...f,request:f.request(),...opts});
test('diagnostic route is independent, no-store, before schema and rejects legacy sessions',()=>{
 const worker=readFileSync(new URL('../tasun-api/worker_tasun.js',import.meta.url),'utf8');
 const start=worker.indexOf("if (path === '/api/tasun/official-documents/oauth-diagnostic')");
 assert.ok(start>=0&&start<worker.indexOf('await ensureSchema(env)'));
 const route=worker.slice(start,worker.indexOf('await ensureSchema(env)'));
 assert.match(route,/allowAccessHeader:false,allowBrowserSessionBridge:false/);
 assert.match(route,/Cache-Control','no-store'/);
});
test('explicit grants required on both pages and duplicate usernames denied',()=>{
 assert.equal(explicitOfficialDiagnosticGrant(matrix,'fixture'),true);
 assert.equal(explicitOfficialDiagnosticGrant({users:{fixture:{}}},'fixture'),false);
 assert.equal(explicitOfficialDiagnosticGrant({users:{...matrix.users,FIXTURE:{}}},'fixture'),false);
 const m=JSON.parse(JSON.stringify(matrix));m.users.fixture['official-doc-register']={official_doc_register_save:false};assert.equal(explicitOfficialDiagnosticGrant(m,'fixture'),false);
});
test('default disabled, production host, feature off and bounded window fail closed',async()=>{
 for(const mutate of [f=>delete f.env.TASUN_OFFICIAL_OAUTH_DIAGNOSTIC_ENABLED,f=>f.env.TASUN_OFFICIAL_ATTACHMENT_ENABLED='1',f=>f.env.STAGING_PREVIEW_CORS_PROJECT_DOMAIN='fixture',f=>f.env.TASUN_OFFICIAL_OAUTH_DIAGNOSTIC_EXPIRES_ON='2026-12-22T06:00:00Z',f=>f.now=()=>START-1,f=>f.now=()=>START+3600000]){
  const f=fixture();mutate(f);assert.equal((await run(f)).status,503);assert.equal(f.calls.length,0);assert.equal(f.queries.length,0);
 }
 const f=fixture();assert.equal((await run(f,{request:f.request(url.replace('tasun-worker.','tasun-worker-staging.'))})).status,503);assert.equal(f.calls.length,0);
});
test('reject method, origin, query, payload and unauthorized or stale session before provider',async()=>{
 for(const make of [f=>({request:f.request(url,'GET')}),f=>({request:f.request(url,'POST','https://other.example')}),f=>({request:f.request(url+'?path=/')}),f=>({request:{...f.request(),bodyUsed:true}}),f=>({requireSession:async()=>({ok:false})}),f=>({requireSession:async()=>({ok:true,me:{u:'fixture',r:'read',exp:START+8*3600000}})}),f=>({requireSession:async()=>({ok:true,me:{u:'other',r:'admin',exp:START+8*3600000}})}),f=>({requireSession:async()=>({ok:true,me:{u:'fixture',r:'admin',source:'access',exp:START+8*3600000}})}),f=>({requireSession:async()=>({ok:true,me:{u:'fixture',r:'admin',exp:START+8*3600000-1}})})]){
  const f=fixture();assert.ok((await run(f,make(f))).status>=400);assert.equal(f.calls.length,0);assert.equal(f.queries.length,0);
 }
});
test('reject changed fixed roots or overlapping material roots before exchange',async()=>{
 for(const mutate of [f=>f.env.TASUN_OFFICIAL_ATTACHMENT_SEND_WRITE_ROOT='/other',f=>f.env.TASUN_MATERIAL_ATTACHMENT_ADMIN_ROOT=roots[0]]){
  const f=fixture();mutate(f);assert.equal((await run(f)).body.error,'DIAGNOSTIC_ROOT_CONFIGURATION_INVALID');assert.equal(f.calls.length,0);
 }
});
test('one existing OAuth exchange and exactly four fixed metadata/list reads, only scalar result',async()=>{
 const f=fixture(),r=await run(f);assert.equal(r.status,200);assert.deepEqual(r.body.directories,{receiveAdmin:'PASS',receiveWrite:'PASS',sendAdmin:'PASS',sendWrite:'PASS'});assert.equal(r.body.distinctFolderIds,'PASS');assert.equal(r.body.writePermission,'NOT_CHECKED');assert.equal(r.body.sharingPolicy,'NOT_CHECKED');assert.equal(f.calls.length,9);assert.equal(f.queries.length,2);assert.doesNotMatch(JSON.stringify(r),/fixture|捷運|private|Bearer/);
});
test('reject provider redirect, mismatched metadata, duplicate IDs and auth change',async()=>{
 for(const kind of ['redirect','mismatch','duplicate','auth-change']){
  const f=fixture();const original=f.fetchImpl;let count=0;
  if(kind==='auth-change'){let n=0;const auth=f.requireSession;f.requireSession=async()=>++n===1?auth():{ok:false};}
  else f.fetchImpl=async(u,i)=>{const r=await original(u,i);if(!u.endsWith('/files/get_metadata'))return r;count++;if(kind==='redirect')return{status:302,ok:false};if(kind==='mismatch')return{...r,json:async()=>({'.tag':'folder',path_lower:'/other',id:'id:fixture0'})};if(kind==='duplicate'&&count>1){const m=await r.json();return{...r,json:async()=>({...m,id:'id:fixture0'})};}return r;};
  const result=await run(f);assert.ok(result.status>=400);assert.doesNotMatch(JSON.stringify(result),/fixture|捷運|Bearer/);
 }
});

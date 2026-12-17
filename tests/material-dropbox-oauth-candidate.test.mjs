import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createMaterialDropboxTokenProvider as create} from '../tasun-api/material-dropbox-oauth-candidate.mjs';
test('generic OAuth candidate requires explicit opt-in and server credentials',async()=>{
 const denied=async()=>{throw Error('unexpected network');};
 assert.deepEqual(await create({}, {fetchImpl:denied})(),{ok:false,error:'DROPBOX_OAUTH_DISABLED'});
 assert.deepEqual(await create({enabled:true}, {fetchImpl:denied})(),{ok:false,error:'DROPBOX_OAUTH_UNCONFIGURED'});
});
test('generic OAuth candidate exchanges once per provider and never follows redirects',async()=>{
 const config={enabled:true,key:'synthetic-key',appSecret:'synthetic-secret',refresh:'synthetic-refresh'};let calls=0;
 const get=create(config,{fetchImpl:async(url,opts)=>{calls++;assert.equal(url,'https://api.dropboxapi.com/oauth2/token');assert.equal(opts.redirect,'manual');assert.equal(new URLSearchParams(opts.body).get('grant_type'),'refresh_token');return new Response(JSON.stringify({access_token:'synthetic-access',token_type:'bearer',expires_in:3600}));}});
 assert.deepEqual(await Promise.all([get(),get()]),[{ok:true,token:'synthetic-access'},{ok:true,token:'synthetic-access'}]);assert.equal(calls,1);
 const redirect=create(config,{fetchImpl:async()=>new Response(null,{status:302,headers:{Location:'https://example.invalid'}})});
 assert.deepEqual(await redirect(),{ok:false,error:'DROPBOX_OAUTH_REDIRECT_DENIED'});
});

test('OAuth errors are classified without reflecting provider descriptions or credentials',async()=>{
 const config={enabled:true,key:'fixture-key',appSecret:'fixture-secret',refresh:'fixture-refresh'};
 const cases=[
 [400,'invalid_grant','REAUTH_REQUIRED'],[400,'invalid_client','CLIENT_REJECTED'],
 [401,'unknown','CLIENT_REJECTED'],[400,'invalid_scope','SCOPE_REJECTED'],
 [400,'invalid_request','REQUEST_REJECTED'],[400,'unsupported_grant_type','REQUEST_REJECTED'],
 [400,'unauthorized_client','CLIENT_UNAUTHORIZED'],[400,'access_denied','CLIENT_UNAUTHORIZED'],
 [400,'temporarily_unavailable','SERVICE_UNAVAILABLE'],[400,'server_error','SERVICE_UNAVAILABLE'],
 [429,'unknown','RATE_LIMITED'],[503,'unknown','SERVICE_UNAVAILABLE'],[400,'fixture-secret','REJECTED']
 ];
 for(const [status,error,code] of cases){
  const get=create(config,{fetchImpl:async()=>Response.json({error,error_description:'fixture-refresh fixture-secret',access_token:'fixture-access'},{status})});
  assert.deepEqual(await get(),{ok:false,error:'DROPBOX_OAUTH_'+code});
 }
 const malformed=create(config,{fetchImpl:async()=>new Response('fixture-secret',{status:200})});
 assert.deepEqual(await malformed(),{ok:false,error:'DROPBOX_OAUTH_RESPONSE_INVALID'});
 const nonJson=create(config,{fetchImpl:async()=>new Response('fixture-secret',{status:400})});
 assert.deepEqual(await nonJson(),{ok:false,error:'DROPBOX_OAUTH_REJECTED'});
 const transport=create(config,{fetchImpl:async()=>{throw Error('fixture-secret fixture-refresh');}});
 assert.deepEqual(await transport(),{ok:false,error:'DROPBOX_OAUTH_TRANSPORT_FAILED'});
});

import {handleInspectionOAuthDiagnostic} from '../tasun-api/material-oauth-diagnostic-candidate.mjs';
import worker from '../tasun-api/worker_tasun.js';
test('production construction diagnostic is independently dormant and precedes schema writes',async()=>{
 const url='https://tasun-worker.wutasun.workers.dev/api/tasun/inspection/oauth-diagnostic';
 const r=await worker.fetch(new Request(url,{method:'POST'}),{DB:{prepare(){throw Error('unexpected DB');}}});
 assert.equal(r.status,503);assert.equal(r.headers.get('Cache-Control'),'no-store');
 assert.deepEqual(await r.json(),{ok:false,error:'DIAGNOSTIC_DISABLED'});
});
test('construction diagnostic checks fixed disjoint roots, designated fresh admin, exact grant and read-only transport',async()=>{
 const origin='https://fixture.invalid',url='https://tasun-worker.wutasun.workers.dev/api/tasun/inspection/oauth-diagnostic';
 const now=Date.now(),ttl=8*60*60*1000;
 let actor={u:'fixture-admin',r:'admin',exp:now+ttl,source:'cookie'};
 let grant={xidong_inspection_control:true},calls=[],sqlCalls=0;
 const env={
  DB:{prepare(sql){sqlCalls++;assert.equal(sql,'SELECT json FROM tasun_store WHERE id=?');return{bind(id){assert.equal(id,'auth-table:permMatrix');return{all:async()=>({results:[{json:JSON.stringify({users:{'fixture-admin':{'汐東文件管理表.html':grant}}})}]})};}};}},
  TASUN_INSPECTION_OAUTH_DIAGNOSTIC_ENABLED:'1',TASUN_INSPECTION_OAUTH_DIAGNOSTIC_ADMIN:'fixture-admin',
  TASUN_INSPECTION_ATTACHMENT_ENABLED:'0',TASUN_INSPECTION_ATTACHMENT_POLICY:'explicit-page-grant-v1',TASUN_INSPECTION_ATTACHMENT_ORIGIN:origin,
  TASUN_INSPECTION_ATTACHMENT_ADMIN_ROOT:'/fixture/construction',TASUN_INSPECTION_ATTACHMENT_WRITE_ROOT:'/fixture/construction/write',
  TASUN_MATERIAL_ATTACHMENT_ENABLED:'1',TASUN_MATERIAL_OAUTH_DIAGNOSTIC_ENABLED:'0',
  TASUN_MATERIAL_ATTACHMENT_ADMIN_ROOT:'/fixture/material',TASUN_MATERIAL_ATTACHMENT_WRITE_ROOT:'/fixture/material/write',
  TASUN_MATERIAL_DROPBOX_APP_KEY:'fixture-key',TASUN_MATERIAL_DROPBOX_APP_SECRET:'fixture-secret',TASUN_MATERIAL_DROPBOX_REFRESH_TOKEN:'fixture-refresh'
 };
 const req=(u=url,opts={})=>new Request(u,{method:'POST',headers:{Origin:origin},...opts});
 const run=(patch={},request=req())=>handleInspectionOAuthDiagnostic({request,env:{...env,...patch},requireSession:async()=>({ok:true,me:actor}),fetchImpl:async(u,init)=>{
  calls.push(u);assert.equal(init.redirect,'manual');assert.equal(init.method,'POST');
  if(u==='https://api.dropboxapi.com/oauth2/token')return Response.json({access_token:'fixture-access',token_type:'bearer',expires_in:3600});
  const body=JSON.parse(init.body);assert.ok(['/fixture/construction','/fixture/construction/write'].includes(body.path));
  if(u.endsWith('/files/get_metadata'))return Response.json({'.tag':'folder',path_lower:body.path,name:'fixture'});
  assert.equal(u,'https://api.dropboxapi.com/2/files/list_folder');return Response.json({entries:[],has_more:false});
 }});
 for(const patch of [{TASUN_INSPECTION_OAUTH_DIAGNOSTIC_ENABLED:' 1'},{TASUN_INSPECTION_ATTACHMENT_ENABLED:'1'},{TASUN_INSPECTION_OAUTH_DIAGNOSTIC_ADMIN:undefined},{STAGING_PREVIEW_CORS_PROJECT_DOMAIN:'fixture.invalid'}])assert.equal((await run(patch)).status,503);
 assert.equal((await run({},req('https://tasun-worker-staging.wutasun.workers.dev/api/tasun/inspection/oauth-diagnostic'))).status,503);
 assert.equal((await run({},req(url+'?path=/other'))).status,400);
 assert.equal((await run({},req(url,{body:'{}'}))).status,400);
 assert.equal((await run({},req(url,{headers:{Origin:'https://wrong.invalid'}}))).status,403);
 assert.equal(sqlCalls,0);
 actor={...actor,u:'other-admin'};assert.equal((await run()).status,403);actor={...actor,u:'fixture-admin',exp:now+ttl-16*60000};assert.equal((await run()).body.error,'DIAGNOSTIC_FRESH_LOGIN_REQUIRED');
 actor={...actor,exp:now+ttl,r:'write'};assert.equal((await run()).status,403);actor={...actor,r:'admin',source:'access'};assert.equal((await run()).status,403);actor={...actor,source:'cookie'};
 grant={xidong_material_inspection_control:true};assert.equal((await run()).status,403);grant={xidong_inspection_control:true};
 assert.equal((await run({TASUN_MATERIAL_ATTACHMENT_ADMIN_ROOT:'/fixture'})).body.error,'DIAGNOSTIC_ROOT_CONFIGURATION_INVALID');
 assert.equal(calls.length,0);
 const result=await run();assert.deepEqual(result,{status:200,body:{ok:true,configuration:'PASS',tokenExchange:'PASS',directoryRead:'PASS',readOnly:true,sharingPolicy:'NOT_CHECKED'}});
 assert.deepEqual(calls,['https://api.dropboxapi.com/oauth2/token','https://api.dropboxapi.com/2/files/get_metadata','https://api.dropboxapi.com/2/files/list_folder','https://api.dropboxapi.com/2/files/get_metadata','https://api.dropboxapi.com/2/files/list_folder']);
 assert.equal(env.TASUN_MATERIAL_ATTACHMENT_ENABLED,'1');
});

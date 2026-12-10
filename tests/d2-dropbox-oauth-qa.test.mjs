import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createStagingDropboxTokenProvider} from '../tasun-api/d2-dropbox-oauth-qa.mjs';
import {listFolders,verifyDirectoryLink,uploadDirectoryQa,MATERIAL_ROOT,QA_ROOT} from '../tasun-api/c-dropbox-directory-qa.mjs';
const env={TASUN_D2_OAUTH_ENABLED:'1',TASUN_STAGING_DROPBOX_APP_KEY:'mock-key',TASUN_STAGING_DROPBOX_APP_SECRET:'mock-secret',TASUN_STAGING_DROPBOX_REFRESH_TOKEN:'mock-refresh'};
const ok=(token='mock-access')=>({ok:true,status:200,json:async()=>({access_token:token,token_type:'bearer',expires_in:14400})});
const fail=(status,error)=>({ok:false,status,json:async()=>({error,error_description:'mock-secret mock-refresh'})});
const root=MATERIAL_ROOT.toLowerCase();
const name='Tasun-B1-QA-20261210-D2.txt';
const url='https://www.dropbox.com/scl/fi/test/'+name+'?rlkey=test';
const folder={'.tag':'folder',path_lower:root,name:'材料'};
const file={'.tag':'file',path_lower:root+'/'+name.toLowerCase(),id:'id:synthetic',name};
const link={...file,url,link_permissions:{effective_audience:{'.tag':'no_one'},resolved_visibility:{'.tag':'no_one'}}};
const response=value=>({ok:true,status:200,json:async()=>value});
test('D2 refresh is server-side, fixed endpoint, request-local cache and expiry margin',async()=>{
 let clock=0,calls=0;
 const transport=async(u,o)=>{
  calls++;assert.equal(u,'https://api.dropboxapi.com/oauth2/token');assert.equal(o.method,'POST');assert.equal(o.redirect,'manual');
  assert.equal(o.headers['Content-Type'],'application/x-www-form-urlencoded');assert.ok(o.signal);
  assert.deepEqual(Object.fromEntries(new URLSearchParams(o.body)),{grant_type:'refresh_token',refresh_token:'mock-refresh',client_id:'mock-key',client_secret:'mock-secret'});
  return ok('mock-access-'+calls);
 };
 const get=createStagingDropboxTokenProvider(env,{fetchImpl:transport,now:()=>clock});
 assert.deepEqual(await Promise.all([get(),get()]),[{ok:true,token:'mock-access-1'},{ok:true,token:'mock-access-1'}]);assert.equal(calls,1);
 clock=1000;assert.equal((await get()).token,'mock-access-1');
 clock=14350000;assert.equal((await get()).token,'mock-access-2');
 const other=createStagingDropboxTokenProvider(env,{fetchImpl:transport,now:()=>clock});assert.equal((await other()).token,'mock-access-3');
});
test('D2 fails closed for disabled or missing credentials, invalid grant, client, scope, redirect, network and malformed response',async()=>{
 for(const [config,expected] of [[{...env,TASUN_D2_OAUTH_ENABLED:'0'},'DROPBOX_OAUTH_DISABLED'],[{...env,TASUN_STAGING_DROPBOX_REFRESH_TOKEN:'',DROPBOX_ACCESS_TOKEN:'old'},'DROPBOX_OAUTH_UNCONFIGURED']]){
  const get=createStagingDropboxTokenProvider(config,{fetchImpl:async()=>{assert.fail('must not contact Dropbox');}});
  assert.deepEqual(await get(),{ok:false,error:expected});
 }
 for(const [r,expected] of [[fail(400,'invalid_grant'),'DROPBOX_OAUTH_REAUTH_REQUIRED'],[fail(401,'invalid_client'),'DROPBOX_OAUTH_CLIENT_REJECTED'],[fail(400,'invalid_scope'),'DROPBOX_OAUTH_SCOPE_REJECTED'],[fail(429,'other'),'DROPBOX_OAUTH_RATE_LIMITED'],[fail(503,'other'),'DROPBOX_OAUTH_SERVICE_UNAVAILABLE'],[fail(307,'other'),'DROPBOX_OAUTH_REDIRECT_DENIED'],[fail(400,'other'),'DROPBOX_OAUTH_REJECTED'],[response({access_token:'mock-access',token_type:'other',expires_in:14400}),'DROPBOX_OAUTH_RESPONSE_INVALID'],[response({access_token:'mock-access',token_type:'bearer',expires_in:0}),'DROPBOX_OAUTH_RESPONSE_INVALID']]){
  const get=createStagingDropboxTokenProvider(env,{fetchImpl:async()=>r});assert.deepEqual(await get(),{ok:false,error:expected});
 }
 const get=createStagingDropboxTokenProvider(env,{fetchImpl:async()=>{throw Error('mock-secret mock-refresh');}});
 assert.deepEqual(await get(),{ok:false,error:'DROPBOX_OAUTH_TRANSPORT_FAILED'});
});
test('D2 C directory checks precede refresh and never fall back to static credentials',async()=>{
 let calls=0;
 const getToken=async()=>{calls++;return {ok:false,error:'DROPBOX_OAUTH_UNCONFIGURED'};};
 const fetchImpl=async()=>{assert.fail('must not contact resource API');};
 for(const [role,path] of [['read',MATERIAL_ROOT],['write',QA_ROOT],['write',root+'/../outside']]){
  assert.deepEqual(await listFolders({role,path,getToken,fetchImpl}),{ok:false,error:'FOLDER_FORBIDDEN'});
 }
 assert.equal((await uploadDirectoryQa({role:'write',folder:QA_ROOT,name,base64:'QUI=',getToken,fetchImpl})).error,'FOLDER_FORBIDDEN');
 assert.equal((await verifyDirectoryLink({role:'read',url,name,getToken,fetchImpl})).error,'FOLDER_FORBIDDEN');assert.equal(calls,0);
 assert.deepEqual(await listFolders({role:'write',path:root,token:'expired-static',getToken,fetchImpl}),{ok:false,error:'DROPBOX_OAUTH_UNCONFIGURED'});
 assert.equal(calls,1);
});
test('D2 fresh access token serves list, upload, restricted link verification and merge verification without replay',async()=>{
 let refreshCalls=0,uploads=0,shares=0;
 const getToken=createStagingDropboxTokenProvider(env,{fetchImpl:async()=>{refreshCalls++;return ok();}});
 const fetchImpl=async(u,o)=>{
  assert.equal(o.headers.Authorization,'Bearer mock-access');assert.equal(o.redirect,'manual');
  if(u.endsWith('/files/upload')){uploads++;return response(file);}
  if(u.endsWith('/create_shared_link_with_settings')){shares++;return response(link);}
  if(u.endsWith('/get_shared_link_metadata'))return response(link);
  if(u.endsWith('/list_folder'))return response({has_more:false,entries:[]});
  return response(JSON.parse(o.body).path===root?folder:file);
 };
 assert.equal((await listFolders({role:'write',path:root,getToken,fetchImpl})).ok,true);
 assert.equal((await uploadDirectoryQa({role:'write',folder:root,name,base64:'QUI=',getToken,fetchImpl})).ok,true);
 assert.equal((await verifyDirectoryLink({role:'write',url,name,getToken,fetchImpl})).ok,true);
 assert.equal(refreshCalls,1);assert.equal(uploads,1);assert.equal(shares,1);
 const ambiguous=async(u,o)=>{if(u.endsWith('/files/upload')){uploads++;throw Error('ambiguous transport failure');}return fetchImpl(u,o);};
 assert.equal((await uploadDirectoryQa({role:'write',folder:root,name,base64:'QUI=',getToken,fetchImpl:ambiguous})).ok,false);
 assert.equal(uploads,2);assert.equal(shares,1);
});
test('D2 Worker wiring keeps the staging guard and uses OAuth for C routes and material merge',()=>{
 const source=readFileSync(new URL('../tasun-api/worker_tasun.js',import.meta.url),'utf8');
 const config=readFileSync(new URL('../tasun-api/wrangler.staging.toml',import.meta.url),'utf8');
 assert.match(source,/async function cDirectoryTokenProvider\(request, env\) \{\s*if \(!isCDirectoryStaging\(request, env\)\)/);
 assert.match(source,/const getToken = await cDirectoryTokenProvider\(request, env\);\s*const input = \{ role: me.r, getToken,/);
 assert.match(source,/cSession && request \? await cDirectoryTokenProvider\(request, env\)/);
 assert.match(source,/\{role:cSession.r,getToken,name,url:link\}/);
 assert.match(config,/^TASUN_D2_OAUTH_ENABLED = "1"$/m);
 assert.doesNotMatch(config,/^TASUN_STAGING_DROPBOX_(?:APP_SECRET|REFRESH_TOKEN|APP_KEY)\s*=/m);
});

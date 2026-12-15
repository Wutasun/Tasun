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

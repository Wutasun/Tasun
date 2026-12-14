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

'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createRefreshService}=require('./helpers/material-dropbox-refresh.cjs');
function setup(){
 const records=new Map([['a',{refreshToken:'mock-a',version:1}],['b',{refreshToken:'mock-b',version:1}]]);
 const roles=new Map([['a','write'],['b','admin'],['r','read']]);
 let calls=0,rotate=false,hook=null;
 const service=createRefreshService({
  now:()=>1000,
  authorize:async id=>roles.has(id)?{id,role:roles.get(id)}:null,
  vault:{read:async id=>records.get(id),isVersion:async(id,v)=>records.get(id)?.version===v,replaceIfVersion:async(id,v,t)=>{if(records.get(id)?.version!==v)return false;records.set(id,{refreshToken:t,version:v+1});return true;}},
  exchange:async token=>{calls++;if(hook)await hook();return {access_token:'access-'+token,expires_in:3600,...(rotate?{refresh_token:'rotated-'+token}:{})};}
 });
 return {service,records,roles,calls:()=>calls,rotate:v=>rotate=v,hook:v=>hook=v};
}
test('B2 refresh returns short lived access token and not refresh token',async()=>{
 const h=setup();assert.deepEqual(await h.service.refresh('a'),{accessToken:'access-mock-a',expiresAt:3601000});
});
test('B2 read and unauthenticated users cannot exchange tokens',async()=>{
 const h=setup();await assert.rejects(h.service.refresh('r'),/forbidden/);await assert.rejects(h.service.refresh('unknown'),/forbidden/);assert.equal(h.calls(),0);
});
test('B2 credentials are bound to individual principals',async()=>{
 const h=setup();assert.equal((await h.service.refresh('a')).accessToken,'access-mock-a');assert.equal((await h.service.refresh('b')).accessToken,'access-mock-b');
});
test('B2 revoked grant requires reauthorization',async()=>{
 const h=setup();h.records.delete('a');await assert.rejects(h.service.refresh('a'),/reauthorize/);assert.equal(h.calls(),0);
});
test('B2 rotated token is saved only at matching version',async()=>{
 const h=setup();h.rotate(true);await h.service.refresh('a');assert.deepEqual(h.records.get('a'),{refreshToken:'rotated-mock-a',version:2});
});
test('B2 role revoked during exchange prevents token delivery',async()=>{
 const h=setup();h.hook(()=>h.roles.set('a','read'));await assert.rejects(h.service.refresh('a'),/forbidden/);
});
test('B2 grant changed during exchange prevents stale token delivery',async()=>{
 const h=setup();h.hook(()=>h.records.delete('a'));await assert.rejects(h.service.refresh('a'),/authorization changed/);
});

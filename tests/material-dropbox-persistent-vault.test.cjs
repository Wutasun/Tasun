'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {randomBytes}=require('node:crypto');
const {createPersistentVault}=require('./helpers/material-dropbox-persistent-vault.cjs');
const {createRefreshService}=require('./helpers/material-dropbox-refresh.cjs');
// Simulated atomic storage, not a live persistent database.
function setup(){
 const records=new Map(),key=randomBytes(32);
 const storage={
  async read(id){const r=records.get(id);return r?structuredClone(r):null;},
  async compareAndSwap(id,expected,value){
   if((records.get(id)?.version||0)!==expected)return false;
   records.set(id,structuredClone(value));return true;
  }
 };
 const open=()=>createPersistentVault({key,storage,environment:'staging'});
 return {records,key,storage,open};
}
test('B2 new vault instance can recover encrypted credential from shared storage',async()=>{
 const h=setup();await h.open().grant('user-a','mock-refresh',0);
 assert.deepEqual(await h.open().read('user-a'),{version:1,refreshToken:'mock-refresh'});
 assert.ok(!JSON.stringify([...h.records]).includes('mock-refresh'));
});
test('B2 concurrent grant callbacks cannot overwrite each other',async()=>{
 const h=setup(),a=h.open(),b=h.open();
 const result=await Promise.allSettled([a.grant('a','first',0),b.grant('a','second',0)]);
 assert.equal(result.filter(r=>r.status==='fulfilled').length,1);
 assert.equal(result.filter(r=>r.status==='rejected').length,1);
 assert.equal((await a.read('a')).version,1);
});
test('B2 concurrent token rotation succeeds at most once',async()=>{
 const h=setup(),a=h.open(),b=h.open();await a.grant('a','original',0);
 const result=await Promise.all([a.replaceIfVersion('a',1,'rotation-a'),b.replaceIfVersion('a',1,'rotation-b')]);
 assert.equal(result.filter(Boolean).length,1);assert.equal((await b.read('a')).version,2);
});
test('B2 revocation blocks delayed callback and stale token rotation',async()=>{
 const h=setup(),a=h.open(),b=h.open();await a.grant('a','original',0);await b.revoke('a');
 assert.equal(await a.read('a'),null);
 assert.equal(await a.replaceIfVersion('a',1,'stale'),false);
 await assert.rejects(a.grant('a','stale',1),/authorization changed/);
 assert.deepEqual(h.records.get('a'),{version:2,revoked:true});
 assert.equal(await a.grant('a','new-consent',2),3);
});
test('B2 concurrent revocation and rotation leave no usable grant',async()=>{
 const h=setup(),a=h.open(),b=h.open();await a.grant('a','original',0);
 await Promise.all([a.replaceIfVersion('a',1,'rotated'),b.revoke('a')]);
 assert.equal(await a.read('a'),null);assert.equal(h.records.get('a').revoked,true);
});
test('B2 ciphertext is bound to the account and staging environment',async()=>{
 const h=setup(),a=h.open();await a.grant('a','mock',0);
 h.records.set('b',structuredClone(h.records.get('a')));await assert.rejects(a.read('b'));
 assert.throws(()=>createPersistentVault({key:h.key,storage:h.storage,environment:'production'}),/invalid staging/);
});
test('B2 refresh after simulated service restart works with encrypted shared storage',async()=>{
 const h=setup();await h.open().grant('a','mock-refresh',0);
 const service=createRefreshService({vault:h.open(),authorize:async()=>({id:'a',role:'write'}),exchange:async token=>{assert.equal(token,'mock-refresh');return {access_token:'mock-access',expires_in:3600};},now:()=>0});
 assert.deepEqual(await service.refresh('mock-session'),{accessToken:'mock-access',expiresAt:3600000});
});

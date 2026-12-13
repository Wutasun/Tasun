'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {randomBytes}=require('node:crypto');
const {createVault}=require('./helpers/material-dropbox-vault.cjs');
const {createRefreshService}=require('./helpers/material-dropbox-refresh.cjs');
function setup(){const key=randomBytes(32),store=new Map();return {key,store,vault:createVault({key,store})};}
test('B2 encrypted vault round trip does not persist plaintext',async()=>{
 const {vault,store}=setup();await vault.grant('a','mock-grant-a');
 assert.equal((await vault.read('a')).refreshToken,'mock-grant-a');
 assert.ok(!JSON.stringify([...store]).includes('mock-grant-a'));
});
test('B2 independent IVs for identical credentials',async()=>{
 const {vault,store}=setup();await vault.grant('a','mock');const iv=store.get('a').iv;
 await vault.grant('a','mock');assert.notEqual(store.get('a').iv,iv);
});
test('B2 wrong key, tampered ciphertext and copied principal record fail closed',async()=>{
 const {vault,store}=setup();await vault.grant('a','mock');
 await assert.rejects(createVault({key:randomBytes(32),store}).read('a'));
 store.set('b',{...store.get('a')});await assert.rejects(vault.read('b'));
 const r=store.get('a'),bytes=Buffer.from(r.ciphertext,'base64');bytes[0]^=1;
 store.set('a',{...r,ciphertext:bytes.toString('base64')});await assert.rejects(vault.read('a'));
});
test('B2 version binding rejects modified version and stale writes',async()=>{
 const {vault,store}=setup();await vault.grant('a','mock');
 const record=store.get('a');store.set('a',{...record,version:2});await assert.rejects(vault.read('a'));
 store.set('a',record);assert.equal(await vault.replaceIfVersion('a',0,'bad'),false);
 assert.equal(await vault.replaceIfVersion('a',1,'rotated'),true);
 assert.equal((await vault.read('a')).refreshToken,'rotated');
});
test('B2 revocation removes encrypted payload and prevents stale resurrection',async()=>{
 const {vault,store}=setup();await vault.grant('a','mock');await vault.revoke('a');
 assert.equal(await vault.read('a'),null);assert.equal(await vault.replaceIfVersion('a',1,'bad'),false);
 assert.deepEqual(store.get('a'),{version:2,revoked:true});
 assert.equal(await vault.grant('a','new'),3);
});
test('B2 refresh service integrates with encrypted vault and returns only access token',async()=>{
 const {vault,store}=setup();await vault.grant('a','mock');
 const service=createRefreshService({vault,authorize:async()=>({id:'a',role:'write'}),exchange:async token=>{assert.equal(token,'mock');return {access_token:'short',expires_in:3600,refresh_token:'rotated'};},now:()=>0});
 assert.deepEqual(await service.refresh('session'),{accessToken:'short',expiresAt:3600000});
 assert.equal((await vault.read('a')).refreshToken,'rotated');assert.ok(!JSON.stringify([...store]).includes('rotated'));
});
test('B2 rejects incorrectly sized encryption key',()=>assert.throws(()=>createVault({key:randomBytes(16)}),/invalid vault key/));

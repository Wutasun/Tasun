'use strict';
// Test-only prototype; injected key and in-memory store. No production secrets or runtime integration.
const {createCipheriv,createDecipheriv,randomBytes}=require('node:crypto');
function createVault({key,store=new Map()}){
 if(!Buffer.isBuffer(key)||key.length!==32)throw Error('invalid vault key');
 const secret=Buffer.from(key);
 function aad(id,version){return Buffer.from(JSON.stringify(['tasun-dropbox-b2-v1',id,version]));}
 function encrypt(id,version,token){
  if(typeof id!=='string'||!id||typeof token!=='string'||!token)throw Error('invalid grant');
  const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',secret,iv);
  cipher.setAAD(aad(id,version));
  const data=Buffer.concat([cipher.update(token,'utf8'),cipher.final()]);
  return {version,iv:iv.toString('base64'),ciphertext:data.toString('base64'),tag:cipher.getAuthTag().toString('base64'),revoked:false};
 }
 function nextVersion(record){const v=(record?.version||0)+1;if(!Number.isSafeInteger(v))throw Error('version exhausted');return v;}
 async function read(id){
  const r=store.get(id);if(!r||r.revoked)return null;
  const d=createDecipheriv('aes-256-gcm',secret,Buffer.from(r.iv,'base64'),{authTagLength:16});
  d.setAAD(aad(id,r.version));d.setAuthTag(Buffer.from(r.tag,'base64'));
  return {version:r.version,refreshToken:Buffer.concat([d.update(Buffer.from(r.ciphertext,'base64')),d.final()]).toString('utf8')};
 }
 async function grant(id,token){const version=nextVersion(store.get(id));store.set(id,encrypt(id,version,token));return version;}
 async function isVersion(id,v){const r=store.get(id);return !!r&&!r.revoked&&r.version===v;}
 async function replaceIfVersion(id,v,token){
  const r=store.get(id);if(!r||r.revoked||r.version!==v)return false;
  store.set(id,encrypt(id,nextVersion(r),token));return true;
 }
 async function revoke(id){store.set(id,{version:nextVersion(store.get(id)),revoked:true});}
 return Object.freeze({read,grant,isVersion,replaceIfVersion,revoke});
}
module.exports={createVault};

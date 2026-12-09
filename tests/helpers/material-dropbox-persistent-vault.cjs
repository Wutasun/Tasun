'use strict';
// Offline adapter contract. No live database, Worker binding or secrets.
const {createCipheriv,createDecipheriv,randomBytes}=require('node:crypto');
function createPersistentVault({key,storage,environment}){
 if(!Buffer.isBuffer(key)||key.length!==32||environment!=='staging')throw Error('invalid staging vault configuration');
 const secret=Buffer.from(key);
 const aad=(id,v)=>Buffer.from(JSON.stringify(['tasun-dropbox-b2-v2',environment,id,v]));
 function next(r){const v=(r?.version||0)+1;if(!Number.isSafeInteger(v))throw Error('version exhausted');return v;}
 function seal(id,v,token){
  if(typeof id!=='string'||!id||typeof token!=='string'||!token)throw Error('invalid grant');
  const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',secret,iv);c.setAAD(aad(id,v));
  return {version:v,revoked:false,iv:iv.toString('base64'),ciphertext:Buffer.concat([c.update(token,'utf8'),c.final()]).toString('base64'),tag:c.getAuthTag().toString('base64')};
 }
 async function read(id){
  const r=await storage.read(id);if(!r||r.revoked)return null;
  const d=createDecipheriv('aes-256-gcm',secret,Buffer.from(r.iv,'base64'),{authTagLength:16});
  d.setAAD(aad(id,r.version));d.setAuthTag(Buffer.from(r.tag,'base64'));
  return {version:r.version,refreshToken:Buffer.concat([d.update(Buffer.from(r.ciphertext,'base64')),d.final()]).toString('utf8')};
 }
 async function grant(id,token,expectedVersion){
  const r=await storage.read(id);
  if((r?.version||0)!==expectedVersion)throw Error('authorization changed');
  const v=next(r);if(!await storage.compareAndSwap(id,expectedVersion,seal(id,v,token)))throw Error('authorization changed');return v;
 }
 async function replaceIfVersion(id,v,token){
  const r=await storage.read(id);if(!r||r.revoked||r.version!==v)return false;
  return storage.compareAndSwap(id,v,seal(id,next(r),token));
 }
 async function isVersion(id,v){const r=await storage.read(id);return !!r&&!r.revoked&&r.version===v;}
 async function revoke(id){
  for(let attempt=0;attempt<8;attempt++){
   const r=await storage.read(id);const v=r?.version||0;
   if(await storage.compareAndSwap(id,v,{version:next(r),revoked:true}))return;
  }
  throw Error('revocation contention');
 }
 return Object.freeze({read,grant,replaceIfVersion,isVersion,revoke});
}
module.exports={createPersistentVault};

import {createStorage} from './storage.mjs';
// Staging only; key supplied through a dedicated Worker secret, never from browser.
const enc=new TextEncoder(),dec=new TextDecoder();
const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b)));
const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
export async function createVault(env){
 if(env.ATTACHMENT_ENV!=='staging'||!env.ATTACHMENT_GRANTS||!env.ATTACHMENT_VAULT_KEY)throw Error('vault unavailable');
 const raw=bytes(env.ATTACHMENT_VAULT_KEY);
 if(raw.length!==32)throw Error('vault unavailable');
 const key=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt','decrypt']);raw.fill(0);
 const storage=createStorage(env.ATTACHMENT_GRANTS);
 const aad=(id,v)=>enc.encode(JSON.stringify(['tasun-dropbox-b2-v2','staging',id,v]));
 async function seal(id,v,token){
  if(typeof token!=='string'||!token||token.length>8192)throw Error('invalid grant');
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const encrypted=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(id,v),tagLength:128},key,enc.encode(token)));
  return {version:v,revoked:false,iv:b64(iv),ciphertext:b64(encrypted.slice(0,-16)),tag:b64(encrypted.slice(-16))};
 }
 return Object.freeze({
  async read(id){const r=await storage.read(id);if(!r||r.revoked)return null;const c=bytes(r.ciphertext),t=bytes(r.tag),data=new Uint8Array(c.length+t.length);data.set(c);data.set(t,c.length);return {version:r.version,refreshToken:dec.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(r.iv),additionalData:aad(id,r.version),tagLength:128},key,data))};},
  async version(id){return (await storage.read(id))?.version||0;},
  async grant(id,token,v){return storage.compareAndSwap(id,v,await seal(id,v+1,token));},
  async isVersion(id,v){const r=await storage.read(id);return !!r&&!r.revoked&&r.version===v;},
  async replaceIfVersion(id,v,token){const r=await storage.read(id);if(!r||r.revoked||r.version!==v)return false;return storage.compareAndSwap(id,v,await seal(id,v+1,token));},
  async revoke(id){for(let i=0;i<8;i++){const v=(await storage.read(id))?.version||0;if(await storage.compareAndSwap(id,v,{version:v+1,revoked:true}))return;}throw Error('revocation contention');}
 });
}

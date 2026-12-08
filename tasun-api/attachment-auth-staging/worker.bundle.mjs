// Generated staging-only bundle; source blobs:
// storage.mjs 7d972df6af632dfdbad52c4d75fce668b44015ad
// vault.mjs dd8146cae6394c1fcc9c3464ac7b7b207d521c30
// worker.mjs c9f8dedde1cdee8117163fbf54625f15952f2577
// Dedicated staging credential DB only. Never bind the engineering DB.
function createStorage(db){
 if(!db||typeof db.prepare!=='function')throw Error('missing credential storage');
 return Object.freeze({
  async read(id){
   const r=await db.prepare('SELECT version, revoked, iv, ciphertext, tag FROM attachment_grants WHERE principal = ?').bind(id).first();
   return r?{version:r.version,revoked:r.revoked===1,iv:r.iv,ciphertext:r.ciphertext,tag:r.tag}:null;
  },
  async compareAndSwap(id,expected,value){
   if(!Number.isSafeInteger(expected)||expected<0||value.version!==expected+1)throw Error('invalid version');
   const fields=[value.version,value.revoked?1:0,value.revoked?null:value.iv,value.revoked?null:value.ciphertext,value.revoked?null:value.tag];
   const result=expected===0
    ?await db.prepare('INSERT INTO attachment_grants (principal,version,revoked,iv,ciphertext,tag) VALUES (?,?,?,?,?,?) ON CONFLICT(principal) DO NOTHING').bind(id,...fields).run()
    :await db.prepare('UPDATE attachment_grants SET version=?,revoked=?,iv=?,ciphertext=?,tag=? WHERE principal=? AND version=?').bind(...fields,id,expected).run();
   if(!result.success)throw Error('credential storage failed');
   return result.meta.changes===1;
  }
 });
}

// Staging only; key supplied through a dedicated Worker secret, never from browser.
const enc=new TextEncoder(),dec=new TextDecoder();
const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b)));
const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function createVault(env){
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

const origin='https://fix-material-dropbox-pkce-20.tasun-g3-pr104-preview.pages.dev';
const authority='https://tasun-worker-staging.wutasun.workers.dev/api/tasun/me';
const redirect=origin+'/dropbox-attachment-callback.html';
const app='9wyaszrqob5ha9d';
const scopes='files.metadata.read files.content.write sharing.read sharing.write';
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store','Access-Control-Allow-Origin':origin,'Vary':'Origin','Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type','X-Content-Type-Options':'nosniff'}});
class Failure extends Error{constructor(code,status){super(code);this.status=status;}}
async function identity(request,env){
 const token=request.headers.get('Authorization')||'';
 if(!/^Bearer [^\s]+$/.test(token)||token.length>8192)throw new Failure('UNAUTH',401);
 if(!env.TASUN_STAGING_AUTH||typeof env.TASUN_STAGING_AUTH.fetch!=='function')throw new Failure('AUTH_UNAVAILABLE',503);
 let r;
 try{r=await env.TASUN_STAGING_AUTH.fetch(new Request(authority,{method:'GET',headers:{Authorization:token},redirect:'manual'}));}catch(e){
  const name=['TypeError','Error','DOMException','RangeError'].includes(e?.name)?e.name:'Other';
  const message=typeof e?.message==='string'?e.message:'';
  const category=/redirect/i.test(message)?'REDIRECT':/service binding|service.*not found|no such service/i.test(message)?'BINDING':/invalid.*url|invalid.*request|unsupported/i.test(message)?'REQUEST':/timeout|timed out/i.test(message)?'TIMEOUT':/network|connection/i.test(message)?'NETWORK':'OTHER';
  console.warn(JSON.stringify({event:'B2_AUTH_CALL_FAILED',stage:'service_fetch',name,category}));
  throw new Failure('AUTH_REQUEST_FAILED',503);
 }
 if(r.status>=300&&r.status<400)throw new Failure('AUTH_REQUEST_FAILED',503);
 if(r.status>=500){
  console.warn(JSON.stringify({event:'B2_AUTH_CALL_FAILED',stage:'upstream_response',status:r.status}));
  throw new Failure('AUTH_REQUEST_FAILED',503);
 }
 if(!r.ok)throw new Failure('UNAUTH',401);
 const me=await r.json();
 if(me.ok!==true||typeof me.user!=='string'||!me.user||!['admin','write'].includes(me.role)||!Number.isFinite(me.exp)||me.exp<=Date.now())throw new Failure('FORBIDDEN',403);
 if(me.role==='write'){
  const snapshot=await env.TASUN_STAGING_AUTH.fetch(new Request(new URL('/api/auth/public',authority),{method:'GET',headers:{Authorization:token},redirect:'manual'}));
  if(snapshot.status>=300&&snapshot.status<400)throw new Failure('PERMISSION_UNAVAILABLE',503);
  if(!snapshot.ok)throw new Failure('PERMISSION_UNAVAILABLE',503);
  const payload=await snapshot.json();
  if(payload.ok!==true||!materialAllowed(payload.data,me.user))throw new Failure('PAGE_FORBIDDEN',403);
 }
 return me.user;
}
function materialAllowed(data,user){
 const users=data?.permMatrix?.users;
 if(!users||typeof users!=='object'||Array.isArray(users)||!Array.isArray(data.auth))return false;
 const own=(o,k)=>o!=null&&Object.prototype.hasOwnProperty.call(o,k);
 const rows=data.auth.filter(r=>r?.user===user);
 if(rows.length!==1||rows[0].role!=='write'||rows[0].enabled!==1)return false;
 const aliases=Array.isArray(data.legacyMatrixAliases)?data.legacyMatrixAliases.filter(a=>a?.name===user):[];
 if(aliases.length>1||(own(users,user)&&aliases.length))return false;
 const key=own(users,user)?user:aliases[0]?.key;
 if(typeof key!=='string'||!own(users,key))return false;
 const entry=users[key],flags=[];
 for(const page of ['汐東文件管理表.html','xidong-doc-manager']){
  const p=entry?.[page];
  if(own(p,'xidong_material_inspection_control'))flags.push(p.xidong_material_inspection_control);
 }
 return flags.length>0&&flags.every(v=>v===true||v===1);
}
async function exchange(params){
 const r=await fetch('https://api.dropboxapi.com/oauth2/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({...params,client_id:app}),redirect:'manual'});
 if(r.status>=300&&r.status<400)throw new Failure('DROPBOX_RESPONSE',502);
 if(!r.ok)throw new Failure('DROPBOX_REAUTHORIZE',409);
 const t=await r.json();
 if(typeof t.access_token!=='string'||!t.access_token||!Number.isFinite(t.expires_in)||t.expires_in<=0)throw new Failure('DROPBOX_RESPONSE',502);
 if(t.scope&&scopes.split(' ').some(s=>!t.scope.split(' ').includes(s)))throw new Failure('DROPBOX_SCOPE',403);
 return t;
}
export default {async fetch(request,env){
 if(env.ATTACHMENT_ENV!=='staging'||env.ATTACHMENT_ENABLED!=='1')return json({ok:false,error:'DISABLED'},503);
 if(request.headers.get('Origin')!==origin)return json({ok:false,error:'ORIGIN'},403);
 if(request.method==='OPTIONS')return json(null,200);
 if(request.method!=='POST')return json({ok:false,error:'METHOD'},405);
 try{
  const path=new URL(request.url).pathname;
  if(!['/grant-version','/exchange','/refresh','/revoke'].includes(path))return json({ok:false,error:'NOT_FOUND'},404);
  const id=await identity(request,env);
  if(!env.ATTACHMENT_GRANTS||typeof env.ATTACHMENT_GRANTS.prepare!=='function')throw new Failure('VAULT_UNAVAILABLE',503);
  let raw;
  try{raw=atob(env.ATTACHMENT_VAULT_KEY||'');if(raw.length!==32)throw Error('invalid');}catch(_){throw new Failure('VAULT_KEY_INVALID',503);}
  let vault;
  try{vault=await createVault(env);}catch(_){throw new Failure('VAULT_UNAVAILABLE',503);}
  const recheck=async()=>{if(await identity(request,env)!==id)throw new Failure('UNAUTH',401);};
  if(path==='/grant-version')return json({ok:true,version:await vault.version(id)});
  if(path==='/revoke'){await recheck();await vault.revoke(id);return json({ok:true});}
  if(path==='/exchange'){
   const b=await request.json();
   if(typeof b.code!=='string'||!b.code||b.code.length>4096||typeof b.verifier!=='string'||!/^[A-Za-z0-9._~-]{43,128}$/.test(b.verifier)||!Number.isSafeInteger(b.version)||b.version<0)throw new Failure('BAD_INPUT',400);
   if(await vault.version(id)!==b.version)throw new Failure('GRANT_CHANGED',409);
   const t=await exchange({grant_type:'authorization_code',code:b.code,code_verifier:b.verifier,redirect_uri:redirect});
   if(typeof t.refresh_token!=='string'||!t.refresh_token)throw new Failure('OFFLINE_CONSENT_REQUIRED',409);
   await recheck();
   if(!await vault.grant(id,t.refresh_token,b.version))throw new Failure('GRANT_CHANGED',409);
   return json({ok:true,accessToken:t.access_token,expiresAt:Date.now()+t.expires_in*1000});
  }
  let record;
  try{record=await vault.read(id);}catch(_){throw new Failure('GRANT_READ_FAILED',503);}
  if(!record)throw new Failure('DROPBOX_REAUTHORIZE',409);
  const t=await exchange({grant_type:'refresh_token',refresh_token:record.refreshToken});
  await recheck();
  const valid=t.refresh_token&&t.refresh_token!==record.refreshToken?await vault.replaceIfVersion(id,record.version,t.refresh_token):await vault.isVersion(id,record.version);
  if(!valid)throw new Failure('GRANT_CHANGED',409);
  return json({ok:true,accessToken:t.access_token,expiresAt:Date.now()+t.expires_in*1000});
 }catch(e){return json({ok:false,error:e instanceof Failure?e.message:'SERVICE_UNAVAILABLE'},e instanceof Failure?e.status:503);}
}};

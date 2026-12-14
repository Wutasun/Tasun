// H overlay only. Exact #206 candidate files are immutable blob copies.
// Existing #207 remains the rollback baseline; unrelated preview origins use its Worker.
import legacy from './worker_tasun.js';
import candidate from './h-candidate/worker_tasun.js';
import {createMaterialQaBindings} from './material-dropbox-staging-bindings.mjs';
export const H_SHA='30769270ec8dd8c9e9ea83d6e77e001a20737c59';
const host='tasun-worker-staging.wutasun.workers.dev';
const origin='https://tasun-material-login-qa.tasun-g3-pr104-preview.pages.dev';
const actor='g3_crosspc_qa_write_261109',uid='ic-mxhqylby-ev2w7g1d';
const root='/Tasun-C-QA/材料';
const prefix='/api/tasun/material/attachment/';
const readOps=new Set(['capability','folders','status','verify']);
const normalReads=new Set(['/api/auth/public','/api/auth/table','/api/tasun/auth/read','/api/tasun/login','/api/tasun/logout','/api/tasun/me','/api/tasun/read','/api/tasun/health']);
const schemaNames=new Set(['tasun_users','tasun_auth','tasun_rows','tasun_store','idx_tasun_rows_resource_updated','idx_tasun_rows_resource_deleted']);
function result(error,status=503){
 return new Response(JSON.stringify({ok:false,error}),{status,headers:{'Content-Type':'application/json','Access-Control-Allow-Origin':origin,'Access-Control-Allow-Credentials':'true','Cache-Control':'no-store','X-Tasun-H-Candidate':H_SHA}});
}
// No H request can execute a D1 write or DDL. The existing bootstrap is checked,
// not executed. Actual read statements and read batches use the real D1 binding.
export function readOnlyD1(db){
 const reads=new WeakMap(),schema=new WeakMap();
 function wrap(raw){
  const statement={bind:(...args)=>wrap(raw.bind(...args)),all:()=>raw.all(),first:(...args)=>raw.first(...args)};
  reads.set(statement,raw);return statement;
 }
 return {
  prepare(sql){
   const s=String(sql).trim();
   if(/^SELECT\s/i.test(s)&&!s.replace(/;$/,'').includes(';'))return wrap(db.prepare(sql));
   const m=/^CREATE\s+(TABLE|INDEX)\s+IF\s+NOT\s+EXISTS\s+([a-z0-9_]+)\s+[\s\S]+$/i.exec(s);
   if(m&&schemaNames.has(m[2])){const marker={};schema.set(marker,[m[1].toLowerCase(),m[2]]);return marker;}
   throw Error('H_D1_READ_ONLY');
  },
  async batch(statements){
   if(statements.every(s=>reads.has(s)))return db.batch(statements.map(s=>reads.get(s)));
   if(statements.length===6&&statements.every(s=>schema.has(s))&&new Set(statements.map(s=>schema.get(s)[1])).size===6){
    const checks=await Promise.all(statements.map(s=>db.prepare('SELECT COUNT(*) AS n FROM sqlite_master WHERE type=? AND name=?').bind(...schema.get(s)).first()));
    if(checks.some(r=>r?.n!==1))throw Error('H_SCHEMA_NOT_CONFIRMED');
    return statements.map(()=>({success:true,results:[]}));
   }
   throw Error('H_D1_READ_ONLY');
  }
 };
}
function hEnv(env){
 if(env.TASUN_MATERIAL_ATTACHMENT_ORIGIN!==origin||env.TASUN_MATERIAL_QA_USERS!==actor||env.TASUN_MATERIAL_QA_ROW_UIDS!==uid||
 env.TASUN_MATERIAL_ATTACHMENT_ENABLED!=='1'||env.TASUN_C_QA_ENABLED!=='1'||env.TASUN_D2_OAUTH_ENABLED!=='1'||
 env.TASUN_ALLOW_BROWSER_SESSION_BRIDGE!=='0'||env.STAGING_PREVIEW_CORS_PROJECT_DOMAIN!=='tasun-g3-pr104-preview.pages.dev')return null;
 return {...env,DB:readOnlyD1(env.DB),DEFAULT_PASSWORD_HASH:undefined,
 TASUN_MATERIAL_ATTACHMENT_POLICY:'explicit-page-grant-v1',
 TASUN_MATERIAL_ATTACHMENT_ADMIN_ROOT:root,TASUN_MATERIAL_ATTACHMENT_WRITE_ROOT:root,
 TASUN_MATERIAL_ATTACHMENT_MAX_BYTES:'52428800',TASUN_MATERIAL_ATTACHMENT_MAX_REQUEST_BYTES:'8388608',TASUN_MATERIAL_ATTACHMENT_EXTENSIONS:'*',
 TASUN_MATERIAL_DROPBOX_APP_KEY:env.TASUN_STAGING_DROPBOX_APP_KEY,
 TASUN_MATERIAL_DROPBOX_APP_SECRET:env.TASUN_STAGING_DROPBOX_APP_SECRET,
 TASUN_MATERIAL_DROPBOX_REFRESH_TOKEN:env.TASUN_STAGING_DROPBOX_REFRESH_TOKEN};
}
async function boundedJson(request){
 const reader=request.body?.getReader();if(!reader)throw Error('BODY');
 const chunks=[];let count=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;count+=value.byteLength;if(count>4096){await reader.cancel();throw Error('BODY');}chunks.push(value);}}finally{reader.releaseLock();}
 const bytes=new Uint8Array(count);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.byteLength;}
 const body=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
 if(!body||typeof body!=='object'||Array.isArray(body))throw Error('BODY');return body;
}
function tagged(response){
 const headers=new Headers(response.headers);headers.set('X-Tasun-H-Candidate',H_SHA);headers.set('Cache-Control','no-store');
 return new Response(response.body,{status:response.status,headers});
}
export function makeHWorker({legacyWorker=legacy,candidateWorker=candidate,makeQa=createMaterialQaBindings}={}){
 return {async fetch(request,env,ctx){
  const u=new URL(request.url);
  if(u.protocol!=='https:'||u.hostname!==host||u.port)return result('H_STAGING_TARGET_REQUIRED',403);
  if(request.headers.get('Origin')!==origin)return legacyWorker.fetch(request,env,ctx);
  const mapped=hEnv(env);if(!mapped)return result('H_QA_CONFIG_UNCONFIRMED');
  const p=u.pathname;
  if(p.startsWith(prefix)){
   const op=p.slice(prefix.length);
   if(request.method==='OPTIONS')return tagged(await candidateWorker.fetch(request,mapped,ctx));
   if(request.method!=='POST')return result('METHOD',405);
   // H validates new grants without repeating prior upload or writing any file.
   if(op==='upload')return result('H_READ_ONLY');
   if(!readOps.has(op)&&op!=='create-folder')return result('H_READ_ONLY');
   try{
    const qa=makeQa(request,mapped);if(!qa)return result('H_QA_SCOPE_UNCONFIRMED',403);
    // Only signed Bearer/session cookie, no legacy token headers or Access fallback.
    const headers=new Headers({Origin:origin});
    const bearer=request.headers.get('Authorization');if(bearer)headers.set('Authorization',bearer);
    const cookie=(request.headers.get('Cookie')||'').split(';').map(s=>s.trim()).find(s=>s.startsWith('tasun_session_v4='));
    if(cookie)headers.set('Cookie',cookie);
    const session=await candidateWorker.fetch(new Request(u.origin+'/api/tasun/me',{headers}),mapped,ctx);
    const me=await session.json();
    if(!session.ok||me.ok!==true||me.user!==actor||me.role!=='write'||!await qa.verifyRuntimeScope({u:me.user,r:me.role,exp:me.exp}))return result('H_QA_SCOPE_UNCONFIRMED',403);
    const body=await boundedJson(request);
    if(body.uid!==uid||!qa.allowsRows([{uid:body.uid}]))return result('H_QA_SCOPE_UNCONFIRMED',403);
    // Never pass create/upload into a provider from the live H adapter.
    // The exact candidate's create authorization is already tested by CI #707.
    if(op==='create-folder')return result('FOLDER_CREATE_ADMIN_REQUIRED',403);
    const next=new Request(request.url,{method:'POST',headers:request.headers,body:JSON.stringify(body)});
    return tagged(await candidateWorker.fetch(next,mapped,ctx));
   }catch{return result('H_QA_READ_UNCONFIRMED',403);}
  }
  if(request.method==='OPTIONS'||normalReads.has(p))return tagged(await candidateWorker.fetch(request,mapped,ctx));
  // No merge, auth mutation, release dispatch or other writes from the H preview.
  return result('H_READ_ONLY');
 }};
}
export default makeHWorker();

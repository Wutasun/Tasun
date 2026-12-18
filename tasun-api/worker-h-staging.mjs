// H overlay only. Exact #206 candidate files are immutable blob copies.
// Existing #207 remains the rollback baseline; unrelated preview origins use its Worker.
import legacy from './worker_tasun.js';
import candidate from './h-candidate/worker_tasun.js';
import {createMaterialQaBindings} from './material-dropbox-staging-bindings.mjs';
import {handleInspectionOAuthDiagnostic} from './inspection-h-oauth-diagnostic.mjs';
import {handleInspectionQa as handleInspectionUiQa, UI_QA_ORIGIN} from './inspection-ui-qa-staging.mjs';
export const H_SHA='e79ce6531f7a15d79057b09e3dafdc64738f1159';
const host='tasun-worker-staging.wutasun.workers.dev';
const origin='https://tasun-material-login-qa.tasun-g3-pr104-preview.pages.dev';
const actor='g3_crosspc_qa_write_261109',uid='ic-mxhqylby-ev2w7g1d';
const root='/Tasun-C-QA/材料';
const prefix='/api/tasun/material/attachment/';
const readOps=new Set(['capability','folders','status','verify']);
// J allows exactly one synthetic child per designated actor, inside the already reviewed QA folder.
const jParent='/tasun-c-qa/材料/qa-folder-20261214';
const jNames=Object.freeze({admin:'qa-j-admin-20261215',write:'qa-j-write-20261215'});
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
// Separate H-only opt-in; never add an Admin to the legacy QA write allowlist.
function reviewedAdmin(env){
 const name=env.TASUN_H_READONLY_ADMIN_USER;
 return typeof name==='string'&&name.length>0&&name.length<=128&&name===name.trim()&&!/[\x00-\x20\x7f,]/.test(name)&&name.toLowerCase()!==actor.toLowerCase()?name:null;
}
async function verifyAdminScope(me,mapped,qa){
 if(me.role!=='admin'||me.user!==reviewedAdmin(mapped)||!Number.isFinite(me.exp)||me.exp<=Date.now())return false;
 const account=await mapped.DB.prepare("SELECT COUNT(*) AS n FROM tasun_users u JOIN tasun_auth a ON a.username=u.username WHERE u.username=? AND u.enabled=1 AND lower(a.role)='admin'").bind(me.user).first();
 if(account?.n!==1)return false;
 const r=await mapped.DB.prepare('SELECT resourceKey,uid,data,deleted FROM tasun_rows WHERE resourceKey=? AND uid=?').bind('sxdh-material-inspection-control',uid).all();
 return Array.isArray(r?.results)&&r.results.length===1&&qa.matchesStoredRow(r.results[0]);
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
  // Intercept this exact diagnostic path before the legacy fallback. Never send
  // construction diagnostics to a different Worker or origin.
  if(u.pathname==='/api/tasun/inspection/oauth-diagnostic'){
   if(request.headers.get('Origin')!==origin||env.TASUN_INSPECTION_ATTACHMENT_ORIGIN!==origin)return result('FORBIDDEN',403);
   const mapped=hEnv(env);
   if(!mapped||mapped.TASUN_H_J_CREATE_ENABLED!=='0')return result('H_QA_CONFIG_UNCONFIRMED');
   if(request.method==='OPTIONS')return new Response(null,{status:204,headers:{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Credentials':'true','Access-Control-Allow-Methods':'POST,OPTIONS','Access-Control-Allow-Headers':'authorization,content-type','Cache-Control':'no-store'}});
   const overlap=(a,b)=>typeof a==='string'&&typeof b==='string'&&(a.toLowerCase()===b.toLowerCase()||a.toLowerCase().startsWith(b.toLowerCase()+'/')||b.toLowerCase().startsWith(a.toLowerCase()+'/'));
   if(overlap(mapped.TASUN_INSPECTION_ATTACHMENT_ADMIN_ROOT,root)||overlap(mapped.TASUN_INSPECTION_ATTACHMENT_WRITE_ROOT,root))return result('INSPECTION_ROOT_OVERLAP',403);
   try{
    const diagnostic=await handleInspectionOAuthDiagnostic({request,env:mapped,requireSession:async()=>{
     // Reuse the existing H signed-session verifier, with ONLY bearer/cookie.
     const headers=new Headers({Origin:origin});
     const bearer=request.headers.get('Authorization');if(bearer)headers.set('Authorization',bearer);
     const cookie=(request.headers.get('Cookie')||'').split(';').map(s=>s.trim()).find(s=>s.startsWith('tasun_session_v4='));
     if(cookie)headers.set('Cookie',cookie);
     const response=await candidateWorker.fetch(new Request(u.origin+'/api/tasun/me',{headers}),mapped,ctx);
     const me=await response.json();
     if(!response.ok||me.ok!==true)return {ok:false};
     if(me.user!==reviewedAdmin(mapped)||me.role!=='admin')return {ok:true,me:{u:me.user,r:'read',exp:me.exp}};
     return {ok:true,me:{u:me.user,r:me.role,exp:me.exp}};
    }});
    return tagged(new Response(JSON.stringify(diagnostic.body),{status:diagnostic.status,headers:{'Content-Type':'application/json','Access-Control-Allow-Origin':origin,'Access-Control-Allow-Credentials':'true'}}));
   }catch{return result('DIAGNOSTIC_UNAVAILABLE');}
  }
  // Exact B preview never falls through to legacy writes or other resources.
  if(request.headers.get('Origin')===UI_QA_ORIGIN){
   const mapped=hEnv(env), p=u.pathname;
   if(!mapped)return result('H_QA_CONFIG_UNCONFIRMED');
   if(p.startsWith('/api/tasun/inspection/attachment/')||p==='/api/tasun/merge'||p==='/api/tasun/read'){
    const response=tagged(await handleInspectionUiQa({request,env,mapped,readOnlyD1}));
    const headers=new Headers(response.headers);
    headers.set('X-Tasun-Inspection-UI-QA','plan-b-20261218');
    return new Response(response.body,{status:response.status,headers});
   }
   if(normalReads.has(p)&&p!=='/api/tasun/read')return tagged(await candidateWorker.fetch(request,mapped,ctx));
   return new Response(JSON.stringify({ok:false,error:'QA_UI_SCOPE_DENIED'}),{status:403,headers:{'Content-Type':'application/json','Access-Control-Allow-Origin':UI_QA_ORIGIN,'Access-Control-Allow-Credentials':'true','Cache-Control':'no-store'}});
  }
  if(request.headers.get('Origin')!==origin)return legacyWorker.fetch(request,env,ctx);
  const mapped=hEnv(env);if(!mapped)return result('H_QA_CONFIG_UNCONFIRMED');
  const p=u.pathname;
  if(p.startsWith('/api/tasun/inspection/attachment/')||(p==='/api/tasun/merge'&&env.TASUN_INSPECTION_ATTACHMENT_ENABLED==='1')){
   return result('INSPECTION_PLAN_A_CLOSED',503);
  }
  if(p.startsWith(prefix)){
   const op=p.slice(prefix.length);
   if(request.method==='OPTIONS')return tagged(await candidateWorker.fetch(request,mapped,ctx));
   if(request.method!=='POST')return result('METHOD',405);
   // J is an explicit opt-in for a bounded folder create; no upload, deletion or D1 write.
   const jCreate=op==='create-folder'&&mapped.TASUN_H_J_CREATE_ENABLED==='1';
   if(!readOps.has(op)&&!jCreate)return result('H_READ_ONLY');
   try{
    const qa=makeQa(request,mapped);if(!qa)return result('H_QA_SCOPE_UNCONFIRMED',403);
    // Only signed Bearer/session cookie, no legacy token headers or Access fallback.
    const headers=new Headers({Origin:origin});
    const bearer=request.headers.get('Authorization');if(bearer)headers.set('Authorization',bearer);
    const cookie=(request.headers.get('Cookie')||'').split(';').map(s=>s.trim()).find(s=>s.startsWith('tasun_session_v4='));
    if(cookie)headers.set('Cookie',cookie);
    const session=await candidateWorker.fetch(new Request(u.origin+'/api/tasun/me',{headers}),mapped,ctx);
    const me=await session.json();
    if(!session.ok||me.ok!==true)return result('H_SIGNED_SESSION_REQUIRED',401);
    if(me.user===actor&&me.role==='write'){
     if(!await qa.verifyRuntimeScope({u:me.user,r:me.role,exp:me.exp}))return result('H_QA_SCOPE_UNCONFIRMED',403);
    }else if(me.role==='admin'&&me.user===reviewedAdmin(mapped)){
     // Admin may validate capability and listing, plus the exact J creation.
     if(op!=='capability'&&op!=='folders'&&!jCreate)return result('H_READ_ONLY');
     if(!await verifyAdminScope(me,mapped,qa))return result('H_QA_SCOPE_UNCONFIRMED',403);
    }else return result('H_QA_ACTOR_DENIED',403);
    const body=await boundedJson(request);
    if(body.uid!==uid||!qa.allowsRows([{uid:body.uid}]))return result('H_QA_ROW_DENIED',403);
    if(jCreate){
     if(me.role==='admin'&&me.user!==reviewedAdmin(mapped))return result('H_QA_ACTOR_DENIED',403);
     if(typeof body.path!=='string'||body.path.toLowerCase()!==jParent||body.name!==jNames[me.role])return result('J_TEST_FOLDER_ONLY',403);
     // Ignore extra caller fields; the candidate rechecks signed identity, page grant,
     // row and Dropbox metadata and uses autorename:false. Existing folders are never overwritten.
    }
    // Never forward caller-supplied role/identity headers to the candidate.
    // Reuse the same verified bearer/cookie, exact origin, and bounded body.
    headers.set('Content-Type','application/json');
    const next=new Request(request.url,{method:'POST',headers,body:JSON.stringify(jCreate?{uid,path:jParent,name:jNames[me.role]}:body)});
    return tagged(await candidateWorker.fetch(next,mapped,ctx));
   }catch{return result('H_QA_READ_UNCONFIRMED',403);}
  }
  if(request.method==='OPTIONS'||normalReads.has(p))return tagged(await candidateWorker.fetch(request,mapped,ctx));
  // No merge, auth mutation, release dispatch or other writes from the H preview.
  return result('H_READ_ONLY');
 }};
}
export default makeHWorker();

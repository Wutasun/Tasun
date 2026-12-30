// A-7-31: disposable HTTP ingress probe. No real bindings, secrets, or network calls.
import {handleOfficialDatasetReadonly} from '../../tasun-api/official-dataset-readonly-candidate.mjs';
const HOST='https://tasun-worker-staging.wutasun.workers.dev';
const PROJECT='tasun-g3-pr104-preview.pages.dev';
const admin='fictional-a731-admin';
const matrix={users:{[admin]:{'汐東收發文明細表.html':{page_access:true,official_doc_detail_edit:true},'汐東收發文登錄表.html':{page_access:true,official_doc_register_save:true},'汐東文件管理表.html':{official_doc_detail:true,official_doc_register:true}}}};
const iso=n=>new Date(Math.floor(n/1000)*1000).toISOString().replace('.000Z','Z');
export default {async fetch(request){
 const url=new URL(request.url),now=Date.now(),calls=[];
 const meta={bodyNull:request.body===null,bodyUsed:request.bodyUsed,length:request.headers.get('content-length'),transfer:request.headers.get('transfer-encoding'),fictionalBearerMatched:request.headers.get('authorization')==='Bearer fictional-a731-stdin-only'};
 const fail=()=>{calls.push('FORBIDDEN_SQL');throw Error('FORBIDDEN_SQL');};
 const env={STAGING_PREVIEW_CORS_PROJECT_DOMAIN:PROJECT,TASUN_OFFICIAL_DATASET_DIAGNOSTIC_ENABLED:'1',TASUN_OFFICIAL_DATASET_DIAGNOSTIC_ADMIN:admin,TASUN_OFFICIAL_DATASET_DIAGNOSTIC_NOT_BEFORE:iso(now-60000),TASUN_OFFICIAL_DATASET_DIAGNOSTIC_EXPIRES_ON:iso(now+600000),DB:{batch:fail,exec:fail,prepare(sql){
  const grant=sql==='SELECT json FROM tasun_store WHERE id=?';
  const snap=sql==='SELECT resourceKey, uid, data, updatedAt, rev, deleted FROM tasun_rows WHERE resourceKey IN (?, ?) ORDER BY resourceKey ASC, updatedAt DESC, uid ASC LIMIT 10001';
  if(!grant&&!snap)return fail();
  calls.push(grant?'grant':'snapshot');
  return {bind(...args){if(JSON.stringify(args)!==JSON.stringify(grant?['auth-table:permMatrix']:['official-documents','official-documents-dropdown-options']))return fail();return {run:fail,all:async()=>({success:true,results:grant?[{json:JSON.stringify(matrix)}]:[]})};}};
 }}};
 // Map only the loopback URL, preserving the actual runtime's body and header getters.
 const mapped={url:HOST+url.pathname+url.search,method:request.method,headers:request.headers,get body(){return request.body;},get bodyUsed(){return request.bodyUsed;}};
 let authCalls=0;
 const result=await handleOfficialDatasetReadonly({request:mapped,env,now:()=>now,requireSession:async()=>{authCalls++;return {ok:true,me:{u:admin,r:'admin',exp:now+600000}};},hydrateRow:r=>r,dedupeHydratedRows:r=>r});
 return Response.json({meta,status:result.status,error:result.body.error||null,authCalls,calls},{status:result.status});
}};

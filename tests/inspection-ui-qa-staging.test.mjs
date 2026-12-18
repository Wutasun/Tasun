import test from 'node:test';
import assert from 'node:assert/strict';
import {handleInspectionQa,qaWriteD1,QA_UID,QA_ROOT,QA_NAME,QA_BASE64,normalizeUiMerge,UI_QA_ORIGIN} from '../tasun-api/inspection-ui-qa-staging.mjs';
import {readOnlyD1} from '../tasun-api/worker-h-staging.mjs';
const origin=UI_QA_ORIGIN;
const host='https://tasun-worker-staging.wutasun.workers.dev';
const config={TASUN_INSPECTION_ATTACHMENT_ENABLED:'1',TASUN_INSPECTION_OAUTH_DIAGNOSTIC_ENABLED:'0',TASUN_H_J_CREATE_ENABLED:'0',TASUN_INSPECTION_ATTACHMENT_POLICY:'explicit-page-grant-v1',TASUN_INSPECTION_ATTACHMENT_ORIGIN:'https://tasun-material-login-qa.tasun-g3-pr104-preview.pages.dev',TASUN_INSPECTION_ATTACHMENT_ADMIN_ROOT:QA_ROOT,TASUN_INSPECTION_ATTACHMENT_WRITE_ROOT:QA_ROOT,TASUN_H_READONLY_ADMIN_USER:'alex',TASUN_ALLOW_BROWSER_SESSION_BRIDGE:'0'};
const row={uid:QA_UID,pk:QA_UID,'抽查紀錄表編號':'QA-PR215-20261218-01','抽查項目':'QA TEST ONLY','附件':'','項次':1};
const req=(path,body,o=origin,h=host)=>new Request(h+path,{method:'POST',headers:{Origin:o,'Content-Type':'application/json'},body:JSON.stringify(body)});
const path='/api/tasun/inspection/attachment/';
function fixture({actor='alex',grant=true,stored=[]}={}){
 let calls=[];
 const mapped={DB:{prepare(sql){return {bind(){return {all:async()=>({results:sql.includes('tasun_store')?[{json:JSON.stringify({users:{alex:{'汐東文件管理表.html':{xidong_inspection_control:grant}}}})}]:stored})}}}}}};
 const worker={async fetch(r){if(new URL(r.url).pathname==='/api/tasun/me')return Response.json({ok:true,user:actor,role:'admin',exp:Date.now()+60000});calls.push(await r.json());return Response.json({ok:true,rows:[{uid:QA_UID},{uid:'unrelated'}]});}};
 return {mapped,worker,calls};
}
async function invoke(request,options={},env=config){const f=fixture(options);const response=await handleInspectionQa({request,env,mapped:f.mapped,readOnlyD1,worker:f.worker});return {response,calls:f.calls};}
test('disabled and target denial before forwarding',async()=>{
 assert.equal((await invoke(req(path+'upload',{}),{},{...config,TASUN_INSPECTION_ATTACHMENT_ENABLED:'0'})).response.status,503);
 assert.equal((await invoke(req(path+'upload',{},origin,'https://tasun-worker.wutasun.workers.dev'))).response.status,403);
 assert.equal((await invoke(req(path+'upload',{},'https://wutasun.github.io'))).response.status,403);
});
test('wrong actor, grant or operation blocked',async()=>{
 for(const [r,o] of [[req(path+'capability',{uid:QA_UID}),{actor:'other'}],[req(path+'capability',{uid:QA_UID}),{grant:false}],[req(path+'create-folder',{}),{}]]){const v=await invoke(r,o);assert.equal(v.response.status,403);assert.equal(v.calls.length,0);}
});
const stored=[{resourceKey:'sxdh-inspection-control',uid:QA_UID,data:JSON.stringify(row),deleted:0}];
test('single exact synthetic upload only',async()=>{
 const b={uid:QA_UID,folder:QA_ROOT,name:QA_NAME,base64:QA_BASE64};
 for(const change of [{uid:'other'},{folder:'/Tasun-C-QA/材料'},{name:'other.txt'},{base64:'YWJj'}]){const v=await invoke(req(path+'upload',{...b,...change}),{stored});assert.equal(v.response.status,403);assert.equal(v.calls.length,0);}
 const v=await invoke(req(path+'upload',b),{stored});assert.equal(v.response.status,200);assert.deepEqual(v.calls,[b]);
});
test('seed only normal merge with server fixed fields, filter unrelated rows',async()=>{
 const b={resourceKey:'sxdh-inspection-control',payload:{db:[{uid:QA_UID,'附件':''}]}};
 const v=await invoke(req('/api/tasun/merge',b));assert.equal(v.response.status,200);assert.equal(v.calls[0].payload.db[0]['抽查紀錄表編號'],'QA-PR215-20261218-01');assert.equal((await v.response.json()).rows.length,1);
 const wrong=await invoke(req('/api/tasun/merge',{...b,resourceKey:'sxdh-material-inspection-control'}));assert.equal(wrong.response.status,403);assert.equal(wrong.calls.length,0);
});
test('D1 boundary rejects DDL, wrong UID and mixed write batch',async()=>{
 const db={prepare(sql){return {bind(...args){return {sql,args}}}},batch:async s=>s};
 const guarded=qaWriteD1(db,readOnlyD1,{matrixJson:'{}'});
 assert.throws(()=>guarded.prepare('DELETE FROM tasun_rows'));
 const sql='INSERT INTO tasun_rows(resourceKey,uid,data,updatedAt,rev,deleted) VALUES(CASE WHEN (1=1) THEN ? ELSE NULL END,?,?,?,?,?) ON CONFLICT(resourceKey,uid) DO UPDATE SET deleted=excluded.deleted';
 assert.throws(()=>guarded.prepare(sql).bind('sxdh-inspection-control','other',JSON.stringify(row),1,1,0));
 const stmt=guarded.prepare(sql).bind('sxdh-inspection-control',QA_UID,JSON.stringify(row),1,1,0);
 await assert.rejects(()=>guarded.batch([stmt,stmt]));
 const [raw]=await guarded.batch([stmt]);assert.match(raw.sql,/NOT EXISTS \(SELECT 1 FROM tasun_rows WHERE uid=\?\)/);assert.match(raw.sql,/auth-table:permMatrix/);assert.deepEqual(raw.args.slice(-6),['sxdh-inspection-control',QA_UID,JSON.stringify(row),1,1,0]);
});

test('existing test row uses exact prior snapshot at D1 commit',async()=>{
 const db={prepare(sql){return {bind(...args){return {sql,args}}}},batch:async s=>s};
 const prior={data:JSON.stringify(row),updatedAt:123,rev:124};
 const guarded=qaWriteD1(db,readOnlyD1,{prior,matrixJson:'matrix-snapshot'});
 const sql='INSERT INTO tasun_rows(resourceKey,uid,data,updatedAt,rev,deleted) VALUES(CASE WHEN (1=1) THEN ? ELSE NULL END,?,?,?,?,?) ON CONFLICT(resourceKey,uid) DO UPDATE SET deleted=excluded.deleted';
 const stmt=guarded.prepare(sql).bind('sxdh-inspection-control',QA_UID,JSON.stringify(row),125,125,0);
 const [raw]=await guarded.batch([stmt]);
 assert.match(raw.sql,/data IS \? AND updatedAt IS \? AND rev IS \?/);
 assert.ok(raw.args.includes('matrix-snapshot'));
 assert.ok(raw.args.includes(prior.data));
 assert.ok(raw.args.includes(123));
 assert.ok(raw.args.includes(124));
});

test('real page merge envelope projects only the synthetic attachment',()=>{
 const old={data:JSON.stringify(row),updatedAt:1,rev:1};
 const at=Date.now(), next={...row,'附件':'https://example.invalid/qa',updatedAt:at,rev:at};
 const base={uid:QA_UID,updatedAt:1,rev:1,previousAttachment:'',nextAttachment:next['附件']};
 const b={resourceKey:'sxdh-inspection-control',pageKey:'sxdh-inspection-control',pageFile:'捷運汐止東湖線-施工查驗管控表.html',reason:'form-save',payload:{rows:[next],db:[next],deletedRows:[],tombstones:[],attachmentBase:base}};
 assert.deepEqual(normalizeUiMerge(b,old),{body:{resourceKey:b.resourceKey,payload:{db:[{uid:QA_UID,'附件':next['附件']}],attachmentBase:base}},clientAt:at});
 assert.equal(normalizeUiMerge({...b,reason:'online'},old),null);
 assert.equal(normalizeUiMerge({...b,payload:{...b.payload,rows:[next,{uid:'other'}]}},old),null);
 assert.equal(normalizeUiMerge({...b,payload:{...b.payload,tombstones:[row]}},old),null);
 assert.equal(normalizeUiMerge({...b,pageKey:'other'},old),null);
 assert.equal(normalizeUiMerge(b,null),null);
 assert.equal(normalizeUiMerge({...b,payload:null},old),null);
 const edited={...next,'檢查位置':'not the approved edit'};
 assert.equal(normalizeUiMerge({...b,payload:{...b.payload,rows:[edited],db:[edited]}},old),null);
 const prior={...row,updatedAt:1,rev:1};
 const noop={...b,reason:'online',payload:{rows:[prior],db:[prior],deletedRows:[],tombstones:[]}};
 assert.deepEqual(normalizeUiMerge(noop,old),{noop:true});
});
test('B origin is separate; A origin cannot enter B',async()=>{
 assert.equal((await invoke(req(path+'capability',{uid:QA_UID},'https://tasun-material-login-qa.tasun-g3-pr104-preview.pages.dev'))).response.status,403);
 const pre=new Request(host+path+'upload',{method:'OPTIONS',headers:{Origin:origin}});
 const v=await invoke(pre);
 assert.equal(v.response.status,204);
 assert.match(v.response.headers.get('Access-Control-Allow-Headers'),/x-tasun-session-bridge/);
});

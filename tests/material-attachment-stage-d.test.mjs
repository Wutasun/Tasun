import {test} from 'node:test';import assert from 'node:assert/strict';
import {createStageDBindings,prepareStageDAttachmentRows} from '../tasun-api/material-attachment-stage-d.mjs';
const origin='https://tasun-material-login-qa.tasun-g3-pr104-preview.pages.dev',host='https://tasun-worker-staging.wutasun.workers.dev',uid='ic-mxhqylby-ev2w7g1d',u='g3_crosspc_qa_write_261109',resource='sxdh-material-inspection-control';
const me={u,r:'write',exp:Date.now()+600000,source:'cookie'};
const raw={resourceKey:resource,uid,deleted:0,updatedAt:1,rev:1,data:JSON.stringify({uid,pk:uid,'項次':7,'抽查紀錄表編號':'QA-20261210-01','抽查項目':'test','附件':'old',unrelated:'keep'})};
function fixture(){let matrix={users:{[u]:{'汐東文件管理表.html':{xidong_material_inspection_control:true}}}},row=raw;
const env={TASUN_STAGE_D_ENABLED:'1',STAGING_PREVIEW_CORS_PROJECT_DOMAIN:'tasun-g3-pr104-preview.pages.dev',TASUN_MATERIAL_QA_USERS:u,TASUN_MATERIAL_QA_ROW_UIDS:uid,TASUN_MATERIAL_ATTACHMENT_ENABLED:'1',TASUN_C_QA_ENABLED:'1',TASUN_D2_OAUTH_ENABLED:'1',TASUN_ALLOW_BROWSER_SESSION_BRIDGE:'0',TASUN_STAGING_DROPBOX_APP_KEY:'fixture-key',TASUN_STAGING_DROPBOX_APP_SECRET:'fixture-secret',TASUN_STAGING_DROPBOX_REFRESH_TOKEN:'fixture-refresh',DB:{prepare:sql=>({bind:()=>({all:async()=>({results:sql.includes('tasun_store')?[{json:JSON.stringify(matrix)}]:[row]}),first:async()=>({n:1})})})}};
return {args:{request:new Request(host,{headers:{Origin:origin}}),env,requireFreshSession:async()=>({ok:true,me})},setMatrix:x=>matrix=x,setRow:x=>row=x};}
test('Stage D scope requires exact isolated host, origin, actor, row and actual explicit grant',async()=>{
const h=fixture(),b=createStageDBindings(h.args);assert.ok(b);assert.equal(await b.authorizeRow(me,uid),true);assert.equal(await b.authorizeRow(me,'other'),false);assert.equal(await b.authorizeMaterial({...me,r:'admin'}),false);assert.equal(await b.authorizeMaterial({...me,r:'read'}),false);
assert.equal(createStageDBindings({...h.args,request:new Request('https://production.invalid',{headers:{Origin:origin}})}),null);
assert.equal(createStageDBindings({...h.args,env:{...h.args.env,TASUN_MATERIAL_QA_USERS:u+',other'}}),null);
h.setMatrix({users:{}});assert.equal(await b.authorizeMaterial(me),false);
h.setMatrix({users:{[u]:{'汐東文件管理表.html':{xidong_material_inspection_control:true}}}});h.setRow({...raw,deleted:1});assert.equal(await b.authorizeMaterial(me),false);
});
test('Stage D sends only attachment changes through candidate validator and preserves all other raw data',async()=>{
const b={authorizeMaterial:async()=>true,load:async()=>raw,createService:()=>({verifyStoredLink:async({url})=>({ok:true,url,audience:'no_one',folder:'/Tasun-C-QA/材料'})})};
const base={uid,updatedAt:1,rev:1,previousAttachment:'old',nextAttachment:'new'};
const source={uid,updatedAt:2,rev:2,'附件':'new','項次':99,unrelated:'bad'};
const r=await prepareStageDAttachmentRows({bindings:b,me,incomingRows:[source],base});assert.equal(r.rows.length,1);assert.equal(r.snapshot.get(uid),raw);assert.deepEqual(JSON.parse(r.rows[0].data),{...JSON.parse(raw.data),'附件':'new'});
await assert.rejects(prepareStageDAttachmentRows({bindings:b,me,incomingRows:[source,{uid:'other'}],base}),{code:'ATTACHMENT_QA_SCOPE_DENIED'});
await assert.rejects(prepareStageDAttachmentRows({bindings:b,me,incomingRows:[source],base:{...base,rev:0}}),{code:'ATTACHMENT_BASE_CONFLICT'});
});

test('Stage D second actor requires exact separate opt-in, own live session and explicit grant',async()=>{
 const h=fixture(),second='g3_crosspsc_qa_write_261109',other={...me,u:second};
 const grant={'汐東文件管理表.html':{xidong_material_inspection_control:true}};
 h.setMatrix({users:{[u]:grant,[second]:grant}});
 const args={...h.args,requireFreshSession:async()=>({ok:true,me:other})};
 assert.equal(await createStageDBindings(args).authorizeRow(other,uid),false);
 const enabled={...args,env:{...args.env,TASUN_STAGE_D_SECOND_QA_USER:second}};
 const b=createStageDBindings(enabled);assert.ok(b);
 assert.equal(await b.authorizeRow(other,uid),true);
 assert.equal((await b.captureWriteAuthority(other)).username,second);
 assert.equal(await b.authorizeMaterial(me),false);
 assert.equal(await b.authorizeRow(other,'other'),false);
 assert.equal(await b.authorizeMaterial({...other,r:'read'}),false);
 assert.equal(await b.authorizeMaterial({...other,r:'admin'}),false);
 assert.equal(await b.authorizeMaterial({...other,source:'bridge'}),false);
 for(const value of [second+',other','other','',second.toUpperCase()])assert.equal(createStageDBindings({...args,env:{...args.env,TASUN_STAGE_D_SECOND_QA_USER:value}}),null);
 h.setMatrix({users:{[u]:grant}});assert.equal(await b.authorizeRow(other,uid),false);
});
test('two actors using same original version: later stale change cannot replace committed attachment',async()=>{
 let current=raw;
 const b={authorizeMaterial:async()=>true,load:async()=>current,createService:()=>({verifyStoredLink:async({url})=>({ok:true,url,audience:'no_one',folder:'/Tasun-C-QA/材料'})})};
 const original={uid,updatedAt:1,rev:1,previousAttachment:'old'};
 const a=await prepareStageDAttachmentRows({bindings:b,me,incomingRows:[{uid,updatedAt:2,rev:2,'附件':'first'}],base:{...original,nextAttachment:'first'}});
 current=a.rows[0];
 await assert.rejects(prepareStageDAttachmentRows({bindings:b,me:{...me,u:'g3_crosspsc_qa_write_261109'},incomingRows:[{uid,updatedAt:3,rev:3,'附件':'second'}],base:{...original,nextAttachment:'second'}}),{code:'ATTACHMENT_BASE_CONFLICT'});
 assert.equal(JSON.parse(current.data)['附件'],'first');
 assert.equal(JSON.parse(current.data).unrelated,'keep');
});

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createMaterialAttachmentBindings as bind,createMaterialAttachmentAuthority as authorityOnly,explicitMaterialPageGrant as grant} from '../tasun-api/material-attachment-bindings-candidate.mjs';
const button='xidong_material_inspection_control',file='汐東文件管理表.html',alias='xidong-doc-manager';
const actor={u:'operator',r:'write',exp:Date.now()+600000,source:'cookie'};
const matrix=()=>({users:{operator:{[file]:{[button]:true}}}});
function fixture(){
 let snapshot=matrix(),session={ok:true,me:actor},rowCount=1,broken=false;
 const calls=[];
 const DB={prepare(sql){assert.match(sql,/^SELECT /);return {bind(...params){calls.push(params);return {all:async()=>{if(broken)throw Error('unavailable');return {results:[{json:JSON.stringify(snapshot)}]};},first:async()=>({n:rowCount})};}};}};
 const origin='https://fixture.invalid';
 const env={DB,TASUN_MATERIAL_ATTACHMENT_ENABLED:'1',TASUN_MATERIAL_ATTACHMENT_POLICY:'explicit-page-grant-v1',TASUN_MATERIAL_ATTACHMENT_ORIGIN:origin,TASUN_MATERIAL_ATTACHMENT_MAX_BYTES:'65536',TASUN_MATERIAL_ATTACHMENT_MAX_REQUEST_BYTES:'100000',TASUN_MATERIAL_ATTACHMENT_ADMIN_ROOT:'/fixture',TASUN_MATERIAL_ATTACHMENT_WRITE_ROOT:'/fixture/material',TASUN_MATERIAL_ATTACHMENT_EXTENSIONS:'txt,pdf',TASUN_MATERIAL_DROPBOX_APP_KEY:'fixture-key',TASUN_MATERIAL_DROPBOX_APP_SECRET:'fixture-secret',TASUN_MATERIAL_DROPBOX_REFRESH_TOKEN:'fixture-refresh'};
 const args={request:new Request(origin,{headers:{Origin:origin}}),env,requireFreshSession:async()=>session};
 return {args,calls,setMatrix:x=>snapshot=x,setSession:x=>session=x,setCount:x=>rowCount=x,breakDb:()=>broken=true};
}
test('candidate configuration defaults off, no implicit credentials, origin, roots or file policy',()=>{
 const h=fixture();assert.ok(bind(h.args));
 for(const key of Object.keys(h.args.env)){const env={...h.args.env};delete env[key];assert.equal(bind({...h.args,env}),null,key);}
 assert.equal(bind({...h.args,request:new Request('https://evil.invalid',{headers:{Origin:'https://evil.invalid'}})}),null);
 assert.equal(h.calls.length,0);
});
test('page grant is explicit for exact actor; missing, ambiguous and conflicting aliases deny',()=>{
 assert.equal(grant(matrix(),'operator'),true);
 assert.equal(grant(matrix(),'Operator'),false);
 const m=matrix();m.users.operator[alias]={[button]:false};assert.equal(grant(m,'operator'),false);
 m.users.operator[alias][button]=true;assert.equal(grant(m,'operator'),true);
 m.users.Operator={};assert.equal(grant(m,'operator'),false);
 assert.equal(grant({users:{operator:{[file]:{[button]:1}}}},'operator'),false);
 assert.equal(grant({users:{operator:{}}},'operator'),false);
});
test('binding checks fresh signed session, page grant and row existence with read-only D1 calls',async()=>{
 const h=fixture(),b=bind(h.args);
 assert.equal(await b.authorizeRow(actor,'row-1'),true);
 assert.deepEqual(h.calls,[['auth-table:permMatrix'],['sxdh-material-inspection-control','row-1']]);
 for(const me of [{...actor,r:'read'},{...actor,source:'access'},{...actor,source:'browser-session-bridge-r146'},{...actor,exp:0}])assert.equal(await b.authorizeMaterial(me),false);
 h.setSession({ok:true,me:{...actor,r:'admin'}});assert.equal(await b.authorizeMaterial(actor),false);
 h.setSession({ok:false});assert.equal(await b.authorizeMaterial(actor),false);
 h.setSession({ok:true,me:actor});h.setCount(0);assert.equal(await b.authorizeRow(actor,'row-1'),false);
 h.setMatrix({users:{operator:{}}});assert.equal(await b.authorizeMaterial(actor),false);
 h.setMatrix(matrix());h.breakDb();assert.equal(await b.authorizeMaterial(actor),false);
});

test('capture write authority freezes exact matrix and signed actor, rejects changes and never returns credentials',async()=>{
 const h=fixture(),b=bind(h.args);
 const authority=await b.captureWriteAuthority(actor);
 assert.deepEqual(authority,{username:actor.u,role:actor.r,expiresAt:actor.exp,matrixJson:JSON.stringify(matrix())});
 assert.equal(Object.isFrozen(authority),true);
 h.setMatrix({users:{operator:{}}});assert.equal(await b.captureWriteAuthority(actor),null);
 h.setMatrix(matrix());h.setSession({ok:true,me:{...actor,exp:actor.exp-1000}});
 assert.equal((await b.captureWriteAuthority(actor)).expiresAt,actor.exp-1000);
 h.setSession({ok:true,me:{...actor,r:'admin'}});assert.equal(await b.captureWriteAuthority(actor),null);
});

test('50 MiB and unrestricted formats require explicit configuration without changing authority',async()=>{
 const h=fixture(),env={...h.args.env,TASUN_MATERIAL_ATTACHMENT_MAX_BYTES:'52428800',TASUN_MATERIAL_ATTACHMENT_MAX_REQUEST_BYTES:'7000000',TASUN_MATERIAL_ATTACHMENT_EXTENSIONS:'*'};
 const b=bind({...h.args,env});assert.ok(b);assert.equal(b.maxBinaryBytes,52428800);assert.equal(await b.authorizeRow(actor,'row-1'),true);
 assert.equal(bind({...h.args,env:{...env,TASUN_MATERIAL_ATTACHMENT_MAX_BYTES:'52428801'}}),null);
 assert.equal(bind({...h.args,env:{...env,TASUN_MATERIAL_ATTACHMENT_MAX_REQUEST_BYTES:'16777217'}}),null);
 assert.equal(bind({...h.args,env:{...env,TASUN_MATERIAL_ATTACHMENT_POLICY:''}}),null);
});

test('ordinary data authority remains available when Dropbox configuration is absent, without relaxing permissions',async()=>{
 const h=fixture(),env={...h.args.env};delete env.TASUN_MATERIAL_DROPBOX_REFRESH_TOKEN;
 assert.equal(bind({...h.args,env}),null);
 const a=authorityOnly({...h.args,env});assert.ok(a);assert.equal(await a.authorizeMaterial(actor),true);
 assert.ok(await a.captureWriteAuthority(actor));assert.equal(await a.authorizeRow(actor,'row-1'),true);
 assert.equal(a.createService,undefined);
 assert.equal(await a.authorizeMaterial({...actor,r:'read'}),false);
 h.setMatrix({users:{operator:{}}});assert.equal(await a.authorizeMaterial(actor),false);
 assert.equal(authorityOnly({...h.args,env:{...env,TASUN_MATERIAL_ATTACHMENT_POLICY:''}}),null);
 assert.equal(authorityOnly({...h.args,env:{...env,TASUN_MATERIAL_ATTACHMENT_ENABLED:'0'}}),null);
});

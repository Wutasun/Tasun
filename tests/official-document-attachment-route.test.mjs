import test from 'node:test';
import assert from 'node:assert/strict';
import {explicitOfficialDocumentGrant,createOfficialDocumentAttachmentBindings} from '../tasun-api/official-document-attachment-bindings-candidate.mjs';
import {handleOfficialDocumentAttachmentCandidate as handle} from '../tasun-api/official-document-attachment-route-candidate.mjs';
const origin='https://qa.example.test',prefix='/api/tasun/official-documents/attachment/';
const actor={'汐東文件管理表.html':{official_doc_detail:true,official_doc_register:true},'汐東收發文明細表.html':{page_access:true,official_doc_detail_edit:true},'汐東收發文登錄表.html':{page_access:true,official_doc_register_save:true}};
const matrix=()=>({users:{qa:structuredClone(actor)}});
const base={target:{rowUid:'row-1',stageUid:'s1',stageType:'起始文件',field:'文號',docNo:'QA-001',replyUid:'',direction:'收文'},rev:7,updatedAt:9,previousAttachment:''};
const row={resourceKey:'official-documents',uid:'row-1',rev:7,updatedAt:9,deleted:0,data:JSON.stringify({文號:'QA-001','收/發文':'收文',文件處理歷程:[{階段UID:'s1',階段類型:'起始文件',文號:'QA-001','收/發文':'收文'}]})};
function fixture({grants=matrix(),stored=row,role='write',source='cookie',fresh=true,overrides={}}={}){
 const queries=[];
 const env={TASUN_OFFICIAL_ATTACHMENT_ENABLED:'1',TASUN_OFFICIAL_ATTACHMENT_POLICY:'explicit-page-grant-v1',TASUN_OFFICIAL_ATTACHMENT_ORIGIN:origin,TASUN_OFFICIAL_ATTACHMENT_RECEIVE_ADMIN_ROOT:'/qa-docs',TASUN_OFFICIAL_ATTACHMENT_RECEIVE_WRITE_ROOT:'/qa-docs/write',TASUN_OFFICIAL_ATTACHMENT_SEND_ADMIN_ROOT:'/qa-send',TASUN_OFFICIAL_ATTACHMENT_SEND_WRITE_ROOT:'/qa-send/write',TASUN_MATERIAL_ATTACHMENT_ADMIN_ROOT:'/qa-material',TASUN_MATERIAL_ATTACHMENT_WRITE_ROOT:'/qa-material/write',TASUN_INSPECTION_ATTACHMENT_ADMIN_ROOT:'/qa-inspection',TASUN_INSPECTION_ATTACHMENT_WRITE_ROOT:'/qa-inspection/write',TASUN_OFFICIAL_ATTACHMENT_MAX_BYTES:'1048576',TASUN_OFFICIAL_ATTACHMENT_MAX_REQUEST_BYTES:'2097152',TASUN_OFFICIAL_ATTACHMENT_EXTENSIONS:'pdf',TASUN_MATERIAL_DROPBOX_APP_KEY:'mock-key',TASUN_MATERIAL_DROPBOX_APP_SECRET:'mock-secret',TASUN_MATERIAL_DROPBOX_REFRESH_TOKEN:'mock-refresh',DB:{prepare(sql){return{bind(...args){queries.push(args);return{async all(){return{results:sql.includes('tasun_store')?[{json:JSON.stringify(grants)}]:stored?[stored]:[]};}};}};}},...overrides};
 const me={u:'qa',r:role,source,exp:Date.now()+60000};
 const requireFreshSession=async()=>fresh?{ok:true,me}:{ok:false};
 const request=(payload={page:'detail',base},opts={})=>new Request(origin+prefix+'capability',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(payload),...opts});
 return {env,queries,me,requireFreshSession,request,call:(op='capability',payload,opts)=>handle({request:request(payload,opts),path:prefix+op,env,requireFreshSession})};
}
test('explicit existing grants for both pages, rejects conflicts and aliases of account',()=>{
 assert.equal(explicitOfficialDocumentGrant(matrix(),'qa','detail'),true);
 assert.equal(explicitOfficialDocumentGrant(matrix(),'qa','register'),true);
 const a=matrix();a.users.qa['official-doc-detail']={page_access:false};assert.equal(explicitOfficialDocumentGrant(a,'qa','detail'),false);
 const b=matrix();b.users.QA={};assert.equal(explicitOfficialDocumentGrant(b,'qa','detail'),false);
 const c=matrix();delete c.users.qa['汐東文件管理表.html'].official_doc_register;assert.equal(explicitOfficialDocumentGrant(c,'qa','register'),false);
});
test('capability succeeds only for matching persisted target and explicit page',async()=>{
 const f=fixture();const result=await f.call();assert.equal(result.status,200);assert.equal(result.body.canCheckFolderDeletion,false);assert.deepEqual(f.queries,[['auth-table:permMatrix'],['official-documents','row-1']]);
 assert.equal((await f.call('capability',{page:'register',base})).status,200);
 assert.equal((await f.call('capability',{page:'detail',base:{...base,rev:6}})).status,403);
 assert.equal((await f.call('capability',{page:'detail',base:{...base,target:{...base.target,stageUid:'bad'}}})).status,403);
});
test('reject Read, non-cookie session, missing session, missing grant, foreign row and Write deletion',async()=>{
 for(const options of [{role:'read'},{source:'access'},{source:'browser-bridge'},{grants:{users:{qa:{}}}},{stored:{...row,resourceKey:'sxdh-material-inspection-control'}},{stored:null}])assert.equal((await fixture(options).call()).status,403);
 assert.equal((await fixture({fresh:false}).call()).status,401);
 assert.equal((await fixture().call('delete-folder-check')).status,403);
});
test('disabled and overlapping roots fail closed; no provider network calls needed',async()=>{
 for(const overrides of [{TASUN_OFFICIAL_ATTACHMENT_ENABLED:'0'},{TASUN_OFFICIAL_ATTACHMENT_POLICY:'bad'},{TASUN_OFFICIAL_ATTACHMENT_RECEIVE_ADMIN_ROOT:'/qa-material'},{TASUN_OFFICIAL_ATTACHMENT_RECEIVE_WRITE_ROOT:'/qa-inspection/write'},{TASUN_OFFICIAL_ATTACHMENT_WRITE_HOLD:'1'}])assert.equal((await fixture({overrides}).call()).status,503);
 const f=fixture();assert.equal((await f.call('capability',undefined,{headers:{Origin:'https://evil.example.test'}})).status,403);
 assert.equal((await f.call('capability',undefined,{method:'GET',body:undefined})).status,405);
 assert.equal((await f.call('delete-folder')).status,404);
 assert.equal((await f.call('capability',undefined,{body:'{'})).status,400);
});

test('readback requires independent persisted version, exact target and link',async()=>{
 const f=fixture();
 const read=await f.call('readback',{page:'detail',base});
 assert.deepEqual(read,{status:200,body:{ok:true,uid:'row-1',target:base.target,rev:7,updatedAt:9,attachment:'',row:{...JSON.parse(row.data),uid:'row-1',rev:7,updatedAt:9,deleted:false}}});
 assert.equal((await f.call('readback',{page:'detail',base:{...base,previousAttachment:'wrong'}})).status,403);
 assert.equal((await f.call('readback',{page:'detail',base:{...base,updatedAt:10}})).status,403);
 assert.equal((await f.call('save',{page:'detail',base})).status,400);
});
test('verified bearer session without source property is accepted, unsigned bridge is not',async()=>{
 const f=fixture();delete f.me.source;
 assert.equal((await f.call()).status,200);
 assert.equal((await fixture({source:'browser-session-bridge-r146'}).call()).status,403);
});

test('invalid extension is rejected before Dropbox access with explicit safe recovery marker',async t=>{
 let calls=0;t.mock.method(globalThis,'fetch',async()=>{calls++;throw Error('unexpected provider request');});
 const f=fixture();
 const result=await f.call('upload',{page:'detail',base,folder:'/qa-docs/write',name:'not-allowed.exe',base64:'QUI='});
 assert.deepEqual(result,{status:400,body:{ok:false,error:'ATTACHMENT_FILE_REQUIRED',uploadNotStarted:true}});
 assert.equal(calls,0);
});

test('direction is taken from exact persisted stage, rejects client override and cross-directory paths before Dropbox',async t=>{
 let calls=0;t.mock.method(globalThis,'fetch',async()=>{calls++;throw Error('unexpected provider request');});
 const f=fixture();
 assert.equal((await f.call()).body.direction,'收文');
 assert.equal((await f.call('capability',{page:'detail',base:{...base,target:{...base.target,direction:'發文'}}})).status,403);
 assert.equal((await f.call('folders',{page:'detail',base,path:'/qa-send/write'})).body.error,'FOLDER_FORBIDDEN');
 const send=JSON.parse(row.data);send['收/發文']='發文';send.文件處理歷程[0]['收/發文']='發文';
 const s=fixture({stored:{...row,data:JSON.stringify(send)}}),sendBase={...base,target:{...base.target,direction:'發文'}};
 assert.equal((await s.call('capability',{page:'detail',base:sendBase})).body.direction,'發文');
 assert.equal((await s.call('folders',{page:'detail',base:sendBase,path:'/qa-docs/write'})).body.error,'FOLDER_FORBIDDEN');
 assert.equal((await fixture({overrides:{TASUN_OFFICIAL_ATTACHMENT_SEND_ADMIN_ROOT:'/qa-docs',TASUN_OFFICIAL_ATTACHMENT_SEND_WRITE_ROOT:'/qa-docs/write'}}).call()).status,503);
 assert.equal(calls,0);
});


test('existing adoption route requires exact persisted page, direction and role scope before Dropbox',async t=>{
 let calls=0;t.mock.method(globalThis,'fetch',async()=>{calls++;throw Error('unexpected provider request');});
 const input={page:'detail',base,folder:'/qa-docs/write',name:'qa.pdf',size:25,contentHash:'a'.repeat(64)};
 for(const [opts,body,status] of [
  [{role:'read'},input,403],
  [{fresh:false},input,401],
  [{grants:{users:{qa:{}}}},input,403],
  [{}, {...input,base:{...base,rev:6}},403],
  [{}, {...input,folder:'/qa-send/write'},400],
  [{}, {...input,contentHash:'invalid'},400]
 ])assert.equal((await fixture(opts).call('adopt-existing',body)).status,status);
 assert.equal(calls,0);
});


test('existing adoption through both page grants compares live Dropbox hash; no file or sharing mutation',async t=>{
 const contentHash='a'.repeat(64),folder='/qa-docs/write',name='qa.pdf',path=folder+'/'+name,url='https://www.dropbox.com/scl/fi/fixture/qa.pdf?rlkey=mock';
 const metadata={'.tag':'file',path_lower:path,name,id:'id:fixture',size:25,content_hash:contentHash};
 const link={...metadata,url,link_permissions:{effective_audience:{'.tag':'no_one'},resolved_visibility:{'.tag':'no_one'}}};
 let actual=metadata,calls=[];
 t.mock.method(globalThis,'fetch',async(u,o)=>{
  const route=String(u).split('/').at(-1);calls.push(route);
  if(route==='token')return {ok:true,json:async()=>({access_token:'fixture-token',token_type:'bearer',expires_in:3600})};
  const body=JSON.parse(o.body);
  if(route==='get_metadata')return {ok:true,json:async()=>body.path===folder?{'.tag':'folder',path_lower:folder}:actual};
  if(route==='list_shared_links')return {ok:true,json:async()=>({has_more:false,links:[link]})};
  if(route==='get_shared_link_metadata')return {ok:true,json:async()=>link};
  throw Error('unexpected provider mutation');
 });
 for(const page of ['detail','register']){
  const f=fixture();const input={page,base,folder,name,size:25,contentHash};
  const adopted=await f.call('adopt-existing',input);assert.equal(adopted.status,200);assert.equal(adopted.body.adoptedExisting,true);assert.equal(adopted.body.contentMatched,true);
  assert.equal((await f.call('verify',{page,base,folder,name,url,recoveryHash:contentHash,recoverySize:25})).body.contentMatched,true);
  actual={...metadata,content_hash:'b'.repeat(64)};
  assert.equal((await f.call('adopt-existing',input)).body.error,'ATTACHMENT_CONTENT_MISMATCH');
  assert.equal((await f.call('verify',{page,base,folder,name,url,recoveryHash:contentHash,recoverySize:25})).body.error,'ATTACHMENT_CONTENT_MISMATCH');
  actual=metadata;
 }
 assert.ok(calls.every(x=>['token','get_metadata','list_shared_links','get_shared_link_metadata'].includes(x)));
});


test('both official pages can create only no_one link after matching cloud content; recheck exact grant and row',async t=>{
 const hash='a'.repeat(64),folder='/qa-docs/write',name='qa.pdf',path=folder+'/'+name,url='https://www.dropbox.com/scl/fi/fixture/qa.pdf?rlkey=mock';
 const metadata={'.tag':'file',path_lower:path,name,id:'id:fixture',rev:'r1',size:25,content_hash:hash};
 const link={...metadata,url,link_permissions:{effective_audience:{'.tag':'no_one'},resolved_visibility:{'.tag':'no_one'}}};
 let active,mode,creates=0,calls=[];
 t.mock.method(globalThis,'fetch',async(u,o)=>{
  const route=String(u).split('/').at(-1);calls.push(route);
  if(route==='token')return {ok:true,json:async()=>({access_token:'fixture-token',token_type:'bearer',expires_in:3600})};
  const body=JSON.parse(o.body);
  if(route==='get_metadata')return {ok:true,json:async()=>body.path===folder?{'.tag':'folder',path_lower:folder}:{...metadata,...(mode==='mismatch'?{content_hash:'b'.repeat(64)}:{})}};
  if(route==='list_shared_links'){if(mode==='revoke')active.users.qa={};return {ok:true,json:async()=>({has_more:false,links:[]})};}
  if(route==='create_shared_link_with_settings'){creates++;assert.equal(body.path,metadata.id);assert.deepEqual(body.settings,{audience:{'.tag':'no_one'}});return {ok:true,json:async()=>link};}
  if(route==='get_shared_link_metadata')return {ok:true,json:async()=>link};
  throw Error('unexpected provider mutation');
 });
 for(const page of ['detail','register'])for(mode of ['success','mismatch','revoke']){
  active=matrix();const f=fixture({grants:active}),before=creates;
  const result=await f.call('adopt-existing',{page,base,folder,name,size:25,contentHash:hash,settings:{audience:{'.tag':'public'}}});
  assert.equal(result.body.ok,mode==='success',mode);
  assert.equal(creates-before,mode==='success'?1:0,mode);
  if(mode==='success')assert.equal(result.body.contentMatched,true);
  if(mode==='revoke')assert.equal(result.body.error,'ATTACHMENT_FORBIDDEN');
 }
 assert.ok(calls.every(x=>['token','get_metadata','list_shared_links','get_shared_link_metadata','create_shared_link_with_settings'].includes(x)));
});

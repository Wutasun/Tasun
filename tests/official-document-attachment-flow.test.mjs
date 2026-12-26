import test from 'node:test';
import assert from 'node:assert/strict';
import {createOfficialAttachmentFlow,createOfficialAttachmentTransport,officialDropboxContentHash} from '../official-document-attachment-flow.mjs';
import {createHash} from 'node:crypto';
const target={rowUid:'row',stageUid:'stage',stageType:'起始文件',replyUid:'',docNo:'QA-001',field:'文號',direction:'收文'};
const base={target,rev:7,updatedAt:9,previousAttachment:''};
const url='https://www.dropbox.com/scl/fi/mock/qa.pdf?rlkey=mock';
function fixture({uploadError=false,saveError=false,readbackError=false,adoptError=false,verifyRecoveryError=false,existingBeforeUpload=false}={}){
 const map=new Map(),calls=[],storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
 let session={user:'qa',role:'write'},enabled=true,live=true;
 let queue=Promise.resolve();
 const locks={request(_k,_o,fn){const run=queue.then(fn);queue=run.catch(()=>{});return run;}};
 async function request(op,b,file){
  calls.push({op,b,file});const context={ok:true,target,rev:7,updatedAt:9};
  if(op==='capability')return {...context,user:'qa',enabled:true,direction:'收文',maxBytes:1024,canCreateFolder:true};
  if(op==='folders')return {ok:true,path:b.path||'/qa-docs',root:'/qa-docs',folders:b.path?[]:[{path:'/qa-docs/child',name:'child'}]};
  if(op==='upload'){if(uploadError==='preflight')throw Object.assign(Error('invalid extension'),{uploadNotStarted:true});if(uploadError==='http400')throw Object.assign(Error('ambiguous'),{status:400,rejected:true});if(uploadError)throw Error('network');return {ok:true,url,audience:'no_one',folder:b.folder};}
  if(op==='status')return {ok:true,fileState:existingBeforeUpload||calls.some(c=>c.op==='upload')?'present':'absent'};
  if(op==='adopt-existing'){if(adoptError)throw Object.assign(Error('mismatch'),{serverCode:'ATTACHMENT_CONTENT_MISMATCH'});return {ok:true,url,audience:'no_one',folder:b.folder,adoptedExisting:true,contentMatched:true};}
  if(op==='verify')return {ok:true,url,audience:'no_one',folder:b.folder,...(b.recoveryHash?{contentMatched:!verifyRecoveryError}:{})};
  if(op==='save'){if(saveError==='rejected')throw Object.assign(Error('rejected'),{rejected:true});if(saveError)throw Error('network');return {ok:true,uid:'row',target,attachment:url,rev:b.nextRev,updatedAt:b.nextUpdatedAt};}
  if(op==='readback'){if(readbackError)throw Error('network');return {ok:true,uid:b.base.target.rowUid,target:b.base.target,attachment:b.base.previousAttachment,rev:b.base.rev,updatedAt:b.base.updatedAt};}
  throw Error('unexpected operation');
 }
 const create=(formId='form-1',currentBase=base)=>createOfficialAttachmentFlow({page:'detail',base:currentBase,formId,getSession:()=>session,isCurrent:()=>live,isEnabled:()=>enabled,request,storage,locks,now:()=>20});
 return {create,calls,map,changeSession:v=>session=v,disable:()=>enabled=false,closeContext:()=>live=false};
}
async function beforeUpload(f){await f.authorize();f.selectFile(new File([new Uint8Array(25)],'qa.pdf'));await f.openDropbox();await f.selectFolder('/qa-docs/child');}
test('explicit upload and verify then single save; keep journal until independent readback is projected',async()=>{
 const x=fixture(),f=x.create();await beforeUpload(f);await f.upload();assert.equal(f.state().pending,'uploaded');await f.confirm();assert.equal(f.state().pending,'prepared');
 const out=await f.save();assert.equal(out.proof.attachment,url);assert.equal(f.state().pending,'sent');
 assert.deepEqual(x.calls.filter(c=>['upload','verify','save','readback'].includes(c.op)).map(c=>c.op),['upload','verify','save','readback']);
 await assert.rejects(f.save(),/ATTACHMENT_PENDING/);assert.equal(x.calls.filter(c=>c.op==='save').length,1);
 await f.acknowledgeProjection(out);assert.equal(f.state().pending,null);
});
test('unknown upload cannot be repeated; presence never confirms upload',async()=>{
 const x=fixture({uploadError:true}),f=x.create();await beforeUpload(f);await assert.rejects(f.upload());assert.equal(f.state().pending,'upload-pending');
 assert.equal((await f.status()).fileState,'present');await assert.rejects(f.confirm(),/ATTACHMENT_PENDING/);await assert.rejects(f.upload(),/ATTACHMENT_PENDING/);
 await assert.rejects(x.create('reopened').authorize(),/ATTACHMENT_PENDING/);assert.equal(x.calls.filter(c=>c.op==='upload').length,1);
});
test('new form cannot submit prepared journal; account change prevents any further actions',async()=>{
 const x=fixture(),f=x.create();await beforeUpload(f);await f.upload();await f.confirm();
 await assert.rejects(x.create('other').save(),/ATTACHMENT_PENDING/);
 x.changeSession({user:'other',role:'write'});await assert.rejects(f.save(),/ATTACHMENT_CONTEXT_CHANGED/);
 assert.equal(x.calls.filter(c=>c.op==='save').length,0);
});
test('timeout or readback failure retains sent journal, reopened form never resends',async()=>{
 for(const options of [{saveError:true},{readbackError:true}]){
  const x=fixture(options),f=x.create();await beforeUpload(f);await f.upload();await f.confirm();await assert.rejects(f.save());
  assert.equal(f.state().pending,'sent');await assert.rejects(x.create('reopened').save(),/ATTACHMENT_PENDING/);
  assert.equal(x.calls.filter(c=>c.op==='save').length,1);
 }
});
test('transport sends signed bearer only to configured HTTPS API, binary metadata and no retry',async()=>{
 const seen=[];const request=createOfficialAttachmentTransport({apiBase:'https://qa.example.test',getBearer:()=> 'mock-session',fetchImpl:async (u,o)=>{seen.push({u:String(u),o});return {ok:true,json:async()=>({ok:true})};}});
 const file={size:25};await request('upload',{page:'detail',base,folder:'/qa-docs',name:'qa.pdf'},file);
 assert.equal(seen[0].u,'https://qa.example.test/api/tasun/official-documents/attachment/upload');
 assert.equal(seen[0].o.headers.Authorization,'Bearer mock-session');assert.equal(JSON.parse(decodeURIComponent(seen[0].o.headers['x-tasun-attachment-meta'])).size,25);assert.equal(seen[0].o.body,file);
 assert.throws(()=>createOfficialAttachmentTransport({apiBase:'http://qa.example.test'}),/ATTACHMENT_API_INVALID/);
});

test('explicit recovery for unsent or rejected save adopts verified cloud data, never resends',async()=>{
 for(const phase of ['uploaded','prepared','rejected']){
  const x=fixture({saveError:phase==='rejected'?'rejected':false}),f=x.create();await beforeUpload(f);await f.upload();
  if(phase!=='uploaded')await f.confirm();
  if(phase==='rejected')await assert.rejects(f.save());
  assert.equal(f.state().pending,phase);
  f.close();const reopened=x.create('new-form');
  assert.equal(reopened.state().originalPending,false);assert.equal(reopened.state().ownsPending,true);
  const writes=x.calls.filter(c=>c.op==='save'||c.op==='upload').length;
  const out=await reopened.recoverAbandoned();
  assert.equal(out.abandoned,true);assert.equal(out.proof.attachment,base.previousAttachment);
  assert.equal(reopened.state().pending,phase);
  await reopened.acknowledgeAbandoned(out);assert.equal(reopened.state().pending,null);
  assert.equal(x.calls.filter(c=>c.op==='save'||c.op==='upload').length,writes);
 }
});
test('unknown upload or possibly committed write cannot be abandoned',async()=>{
 for(const options of [{uploadError:true},{saveError:true}]){
  const x=fixture(options),f=x.create();await beforeUpload(f);
  if(options.uploadError){await assert.rejects(f.upload());assert.equal((await x.create('reopened').status()).fileState,'present');}
  else{await f.upload();await f.confirm();await assert.rejects(f.save());}
  await assert.rejects(x.create('reopened').recoverAbandoned(),/ATTACHMENT_PENDING/);
  assert.ok(f.state().pending);
 }
});

test('only explicit preflight rejection is recoverable; generic HTTP 400 remains unknown',async()=>{
 for(const kind of ['preflight','http400']){
  const x=fixture({uploadError:kind}),f=x.create();await beforeUpload(f);await assert.rejects(f.upload());
  assert.equal(f.state().pending,kind==='preflight'?'upload-rejected':'upload-pending');
  const reopened=x.create('new-form');
  if(kind==='preflight'){const result=await reopened.recoverAbandoned();await reopened.acknowledgeAbandoned(result);assert.equal(reopened.state().pending,null);}
  else await assert.rejects(reopened.recoverAbandoned(),/ATTACHMENT_PENDING/);
  assert.equal(x.calls.filter(c=>c.op==='upload').length,1);assert.equal(x.calls.filter(c=>c.op==='save').length,0);
 }
});
test('transport trusts explicit preflight marker only on known input rejection',async()=>{
 for(const [status,value,expected] of [[400,{ok:false,error:'ATTACHMENT_FILE_REQUIRED',uploadNotStarted:true},true],[400,{ok:false,error:'ATTACHMENT_FILE_REQUIRED'},false],[400,{ok:false,error:'UPLOAD_FAILED_OR_CONFLICT',uploadNotStarted:true},false],[503,{ok:false,error:'ATTACHMENT_FILE_REQUIRED',uploadNotStarted:true},false]]){
  const request=createOfficialAttachmentTransport({apiBase:'https://qa.example.test',fetchImpl:async()=>({ok:false,status,json:async()=>value})});
  await assert.rejects(request('upload',{page:'detail',base}, {size:25}),e=>e.uploadNotStarted===expected);
 }
});

test('direction change allows read-only abandonment, never old upload or save',async()=>{
 const changed={...base,target:{...target,direction:'發文'},rev:30,updatedAt:31};
 for(const phase of ['uploaded','prepared','rejected','upload-rejected']){
  const x=fixture({saveError:phase==='rejected'?'rejected':false,uploadError:phase==='upload-rejected'?'preflight':false}),f=x.create();
  await beforeUpload(f);
  if(phase==='upload-rejected')await assert.rejects(f.upload());else await f.upload();
  if(['prepared','rejected'].includes(phase))await f.confirm();
  if(phase==='rejected')await assert.rejects(f.save());
  f.close();
  const reopened=x.create('changed-direction',changed);
  assert.equal(reopened.state().ownsPending,false);
  assert.equal(reopened.state().canAbandon,true);
  await assert.rejects(reopened.confirm(),/ATTACHMENT_PENDING/);
  await assert.rejects(reopened.save(),/ATTACHMENT_PENDING/);
  const before=x.calls.length;
  const result=await reopened.recoverAbandoned();
  assert.deepEqual(x.calls.slice(before).map(c=>c.op),['readback']);
  assert.deepEqual(x.calls.at(-1).b.base,changed);
  assert.equal(result.proof.target.direction,'發文');
  assert.equal(reopened.state().pending,phase);
  await reopened.acknowledgeAbandoned(result);
  assert.equal(reopened.state().pending,null);
 }
});
test('direction change cannot discard unknown upload or sent write; another document cannot abandon',async()=>{
 const changed={...base,target:{...target,direction:'發文'},rev:30,updatedAt:31};
 for(const opts of [{uploadError:true},{saveError:true}]){
  const x=fixture(opts),f=x.create();await beforeUpload(f);
  if(opts.uploadError)await assert.rejects(f.upload());else{await f.upload();await f.confirm();await assert.rejects(f.save());}
  f.close();const reopened=x.create('changed-direction',changed);
  assert.equal(reopened.state().canAbandon,false);
  await assert.rejects(reopened.recoverAbandoned(),/ATTACHMENT_PENDING/);
  assert.ok(reopened.state().pending);
 }
 const x=fixture(),f=x.create();await beforeUpload(f);await f.upload();f.close();
 const other=x.create('other-document',{...changed,target:{...changed.target,stageUid:'other'}});
 assert.equal(other.state().canAbandon,false);
 await assert.rejects(other.recoverAbandoned(),/ATTACHMENT_PENDING/);
});


test('legacy pending upload can be explicitly adopted after reopening, with hash and no resend',async()=>{
 const x=fixture({uploadError:true}),old=x.create();await beforeUpload(old);await assert.rejects(old.upload());old.close();
 const key=[...x.map.keys()][0],legacy=JSON.parse(x.map.get(key));delete legacy.originalContentHash;x.map.set(key,JSON.stringify(legacy));
 const f=x.create('reopened');assert.equal(f.state().canAdoptExisting,true);
 const original=new File([new Uint8Array(25)],'qa.pdf');
 await assert.rejects(f.adoptExisting(new File([new Uint8Array(24)],'qa.pdf')),/ATTACHMENT_FILE_REQUIRED/);
 assert.equal(f.state().pending,'upload-pending');
 await f.adoptExisting(original);
 assert.equal(f.state().pending,'uploaded');assert.equal(f.state().originalPending,true);
 const adopt=x.calls.find(c=>c.op==='adopt-existing');assert.match(adopt.b.contentHash,/^[a-f0-9]{64}$/);assert.equal(adopt.b.size,25);assert.equal(adopt.file,undefined);
 await f.confirm();const out=await f.save();assert.equal(out.proof.attachment,url);
 assert.equal(x.calls.filter(c=>c.op==='upload').length,1);assert.equal(x.calls.filter(c=>c.op==='save').length,1);
 assert.equal(x.calls.find(c=>c.op==='verify').b.recoveryHash,adopt.b.contentHash);
 assert.equal(x.calls.find(c=>c.op==='save').b.recoveryHash,adopt.b.contentHash);
 await f.acknowledgeProjection(out);assert.equal(f.state().pending,null);
});
test('adoption rejects wrong document and never unlocks unknown upload',async()=>{
 const x=fixture({uploadError:true}),f=x.create();await beforeUpload(f);await assert.rejects(f.upload());f.close();
 const changed=x.create('changed',{...base,rev:8});
 assert.equal(changed.state().canAdoptExisting,false);
 await assert.rejects(changed.adoptExisting(new File([new Uint8Array(25)],'qa.pdf')),/ATTACHMENT_PENDING/);
 assert.equal(x.calls.filter(c=>c.op==='adopt-existing').length,0);
});
test('matching already persisted link needs verified readback, not another D1 write',async()=>{
 const x=fixture({uploadError:true}),f=x.create('same-link',{...base,previousAttachment:url});
 await beforeUpload(f);await assert.rejects(f.upload());
 await f.adoptExisting(new File([new Uint8Array(25)],'qa.pdf'));await f.confirm();
 const out=await f.save();assert.equal(out.unchanged,true);assert.equal(x.calls.filter(c=>c.op==='save').length,0);
 assert.equal(f.state().pending,'prepared');await f.acknowledgeProjection(out);assert.equal(f.state().pending,null);
});


test('Dropbox content hash is binary digest concatenation across block boundaries',async()=>{
 const bytes=Buffer.alloc(4*1024*1024+17,0x7d);
 const digest=b=>createHash('sha256').update(b).digest();
 for(const size of [1,4*1024*1024,bytes.length]){
  const selected=bytes.subarray(0,size),expected=digest(Buffer.concat([digest(selected.subarray(0,4*1024*1024)),...(size>4*1024*1024?[digest(selected.subarray(4*1024*1024))]:[])])).toString('hex');
  assert.equal(await officialDropboxContentHash(new File([selected],'qa.pdf')),expected);
 }
});
test('provider mismatch leaves unknown journal untouched and renewed content verification is mandatory',async()=>{
 for(const opts of [{adoptError:true},{verifyRecoveryError:true}]){
  const x=fixture({uploadError:true,...opts}),f=x.create();await beforeUpload(f);await assert.rejects(f.upload());
  const original=new File([new Uint8Array(25)],'qa.pdf'),prior=[...x.map.values()][0];
  if(opts.adoptError){await assert.rejects(f.adoptExisting(original));assert.equal([...x.map.values()][0],prior);}
  else{await f.adoptExisting(original);await assert.rejects(f.confirm(),/ATTACHMENT_UNVERIFIED/);assert.equal(f.state().pending,'uploaded');}
  await assert.rejects(f.upload(),/ATTACHMENT_PENDING/);await assert.rejects(f.save(),/ATTACHMENT_PENDING/);
  assert.equal(x.calls.filter(c=>c.op==='upload').length,1);assert.equal(x.calls.filter(c=>c.op==='save').length,0);
 }
});


test('duplicate preflight never sends a file; original content hash survives reopening',async()=>{
 const x=fixture({existingBeforeUpload:true}),f=x.create();await beforeUpload(f);
 const result=await f.upload();assert.equal(result.existing,true);assert.equal(f.state().canAdoptWithoutFile,true);
 assert.equal(x.calls.filter(c=>c.op==='upload').length,0);
 f.close();const reopened=x.create('reopened');assert.equal(reopened.state().canAdoptWithoutFile,true);
 await reopened.adoptExisting();await reopened.confirm();const out=await reopened.save();await reopened.acknowledgeProjection(out);
 assert.equal(reopened.state().pending,null);assert.equal(x.calls.filter(c=>c.op==='upload').length,0);assert.equal(x.calls.filter(c=>c.op==='save').length,1);
});
test('cancel a known preflight duplicate without upload; unknown prior upload remains locked',async()=>{
 for(const existingBeforeUpload of [true,false]){
  const x=fixture({existingBeforeUpload,uploadError:true}),f=x.create();await beforeUpload(f);
  if(existingBeforeUpload)await f.upload();else await assert.rejects(f.upload());
  await f.cancelExisting();assert.equal(f.state().pending,existingBeforeUpload?null:'upload-pending');
  assert.equal(x.calls.filter(c=>c.op==='upload').length,existingBeforeUpload?0:1);
  assert.equal(x.calls.filter(c=>c.op==='save').length,0);
 }
});
test('persisted original hash prevents same-size different selection from adopting',async()=>{
 const x=fixture({existingBeforeUpload:true}),f=x.create();await beforeUpload(f);await f.upload();
 await assert.rejects(f.adoptExisting(new File([new Uint8Array(25).fill(1)],'qa.pdf')),/ATTACHMENT_CONTENT_MISMATCH/);
 assert.equal(x.calls.filter(c=>c.op==='adopt-existing').length,0);assert.equal(f.state().pending,'upload-pending');
});

test('newer persisted attachment recovery: exact current proof, no resend, unchanged original journal until projection',async()=>{
 const target={rowUid:'row',stageUid:'stage',stageType:'起始文件',replyUid:'',docNo:'QA-001',field:'文號',direction:'收文'};
 const journal={owner:'qa',page:'detail',formId:'old',base:{target,rev:7,updatedAt:9,previousAttachment:''},phase:'sent',name:'qa.pdf',folder:'/qa',nextAttachment:url,nextRev:20,nextUpdatedAt:20};
 const current={target,rev:30,updatedAt:31,previousAttachment:url};
 const key='tasun:official-documents:attachment-journal:v1:qa',original=JSON.stringify(journal);
 function setup({base=current,alter=()=>{},denied=false,changed=false}={}){
  const map=new Map([[key,original],['unrelated-mutation','keep']]),calls=[];
  const flow=createOfficialAttachmentFlow({page:'detail',base,formId:'new',getSession:()=>({user:'qa',role:'write'}),isCurrent:()=>true,isEnabled:()=>true,storage:{getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)},locks:{request:(_k,_o,fn)=>fn()},request:async(op,body)=>{calls.push({op,body});if(denied)throw Error('403');const b=body.base,r={ok:true,uid:b.target.rowUid,target:b.target,rev:b.rev,updatedAt:b.updatedAt,attachment:b.previousAttachment,row:{uid:b.target.rowUid,rev:b.rev,updatedAt:b.updatedAt,deleted:false}};alter(r);if(changed)map.set(key,JSON.stringify({...journal,name:'changed.pdf'}));return r;}});
  return {flow,map,calls};
 }
 const x=setup();const out=await x.flow.recoverReadback();assert.equal(out.superseded,true);assert.deepEqual(x.calls,[{op:'readback',body:{page:'detail',base:current}}]);assert.equal(x.map.get(key),original);await assert.rejects(x.flow.acknowledgeProjection({...out,proof:{...out.proof,rev:99}}));assert.equal(x.map.get(key),original);
 await x.flow.acknowledgeProjection(out);assert.equal(x.map.has(key),false);assert.equal(x.map.get('unrelated-mutation'),'keep');
 for(const opt of [{denied:true},{changed:true},{alter:r=>r.attachment='wrong'},{alter:r=>r.row.rev++},{alter:r=>r.row.deleted=true},{alter:r=>r.target={...target,replyUid:'other'}},{alter:r=>r.rev++}]){
  const y=setup(opt);await assert.rejects(y.flow.recoverReadback());assert.ok(y.map.has(key));assert.equal(y.calls.length,1);
 }
 for(const base of [{...current,previousAttachment:'different'},{...current,rev:19},{...current,updatedAt:19}]){
  const y=setup({base});const out=await y.flow.recoverReadback();assert.notEqual(out.superseded,true);assert.equal(y.map.get(key),original);assert.equal(y.calls[0].body.base.rev,20);
 }
 const z=setup({base:{...current,target:{...target,direction:'發文'}}});await assert.rejects(z.flow.recoverReadback());assert.equal(z.calls.length,0);
 const noReceipt=setup();await assert.rejects(noReceipt.flow.acknowledgeProjection({journal,proof:{ok:true},superseded:true}));assert.equal(noReceipt.map.get(key),original);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,copyFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
for(const path of ['汐東收發文明細表.html','汐東收發文登錄表.html']){
 test(path+' mounts shared wizard only in the R715 document-number dialog',()=>{
  const s=read(path);
  assert.match(s,/id="btnR715DocNoDrive" type="button">文件上傳<\/button>/);
  assert.match(s,/id="rOfficialDocumentAttachmentHost"/);
  assert.match(s,/r715ShowModal\("r715DocNoModal"\);rOfficialDocumentAttachmentOpen\(input\)/);
  assert.match(s,/if\(id==="r715DocNoModal"\)rOfficialDocumentAttachmentClose\(\)/);
  assert.match(s,/getElementById\("btnR715DocNoDrive"\)\.addEventListener\("click",rOfficialDocumentAttachmentStart\)/);
  assert.match(s,/getElementById\("btnR715FileDrive"\)\.addEventListener\("click",r715OpenDrive\)/);
  assert.match(s,/if\(!rOfficialDocumentAttachmentCanApply\(url\)\)return/);
  assert.match(s,/verifyProjection\(x\)/);
  assert.match(s,/if\(!form\|\|!\["editForm","r706StageForm"\]\.includes\(form\.id\)\)return null/);
 });
}
test('wizard uses explicit ordered actions and cannot acknowledge until projection succeeds',()=>{
 const s=read('official-document-attachment-wizard.mjs');
 for(const label of ['開啟本端檔案 1','開啟 Dropbox 2','新增子目錄 2-2','重新整理 2-3','上傳附件 3','確認附件 4','儲存 5'])assert.ok(s.includes(label));
 assert.match(s,/if\(await project\(result\)!==true\)throw/);
 assert.ok(s.indexOf('await flow.acknowledgeProjection(result)')>s.indexOf('await project(result)'));
});
test('modal controller requires exact persisted target and never starts upload for an unsaved document',()=>{
 const s=read('official-document-attachment-modal.mjs');
 assert.match(s,/if\(!locator\)\{notify\(/);
 assert.match(s,/if\(matches\.length!==1\)throw/);
 assert.match(s,/resolveOfficialDocumentAttachment\(row,target\)/);
 assert.match(s,/data\.officialDocumentAttachmentEnabled!==true/);
 assert.match(s,/resolveOfficialDocumentAttachment\(candidate,target\)\.previousAttachment===proof\.attachment/);
});

test('saved registration entry reuses exact cloud row and original saved seed',()=>{
 const s=read('汐東收發文登錄表.html');
 assert.match(s,/id="btnOfficialSavedDocumentUpload" type="button">文件上傳/);
 assert.match(s,/r950ShowRegisterSaveComplete\(resolved,savedSeed\)/);
 const fn=s.slice(s.indexOf('async function rOfficialSavedDocumentUpload('),s.indexOf('function r950BindRegisterSaveComplete('));
 assert.match(fn,/remote\[0\]\.rev!==local\[0\]\.rev/);
 assert.match(fn,/resolveOfficialDocumentAttachment\(row,target\)/);
 assert.match(fn,/controls\.length!==1/);
 assert.match(fn,/r715OpenDocNoModal\(controls\[0\]\)/);
 assert.doesNotMatch(fn,/saveRegister\(|cloudMerge\(/);
});

// Both Pages build workflows exclude tasun-api from the public site.
test('public attachment module graph does not depend on excluded Worker source',()=>{
 const paths=['official-document-attachment-target.mjs','official-document-attachment-modal.mjs','official-document-attachment-wizard.mjs','official-document-attachment-flow.mjs'];
 for(const path of paths){const source=read(path);assert.doesNotMatch(source,/['"]\.\/tasun-api\//);}
 const register=read('汐東收發文登錄表.html');assert.ok(register.includes('import("./official-document-attachment-target.mjs")'));
 assert.match(read('tasun-api/official-document-attachment-target-candidate.mjs'),/from '\.\.\/official-document-attachment-target\.mjs'/);
});

test('published-file fixture can load the actual controller module without Worker directory',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'official-doc-pages-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 for(const name of ['official-document-attachment-target.mjs','official-document-attachment-flow.mjs','official-document-attachment-wizard.mjs','official-document-attachment-modal.mjs'])copyFileSync(new URL('../'+name,import.meta.url),join(dir,name));
 const mod=await import(pathToFileURL(join(dir,'official-document-attachment-modal.mjs')).href);
 assert.equal(typeof mod.createOfficialDocumentModalController,'function');
});

test('register start direction edit synchronizes only the active start mirror',()=>{
 const s=read('汐東收發文登錄表.html');
 const begin=s.indexOf('function rOfficialSyncStartDirection('),end=s.indexOf('async function saveEdit(',begin);
 assert.ok(begin>=0&&end>begin);
 const sync=Function(s.slice(begin,end)+'\nreturn rOfficialSyncStartDirection;')();
 const start={階段類型:'起始文件',階段UID:'s1','收/發文':'收文',rev:7,updatedAt:9,文號__url:'old-link'};
 const follow={階段類型:'監造回覆',階段UID:'s2','收/發文':'收文',rev:8,updatedAt:10};
 const deleted={...start,階段UID:'old',deleted:true};
 const row={'收/發文':'發文'};
 const next=sync(row,[start,follow,deleted],20);
 assert.deepEqual(next[0],{...start,'收/發文':'發文',rev:20,updatedAt:20});
 assert.equal(next[1],follow);assert.equal(next[2],deleted);
 assert.equal(start['收/發文'],'收文');
 assert.equal(sync(row,[start,{...start,階段UID:'duplicate'}],20),null);
 const save=s.slice(end,s.indexOf('function r706FindParentByDocNo(',end));
 assert.match(save,/rOfficialSyncStartDirection\(row,r706StageHistory\(row,false\),now\)/);
 assert.ok(save.indexOf('row[R706_STAGE_HISTORY_KEY]=history')<save.indexOf('r706ApplySummary(row)'));
});

test('subject modal reuses existing option authority and document upload, not a second attachment field',()=>{
 const s=read('汐東收發文登錄表.html');
 assert.match(s,/id="rOfficialSubjectSelect"/);
 assert.match(s,/id="btnOfficialSubjectUpload"[^>]*>文件上傳/);
 assert.match(s,/r715NormalizeOptionItems\(r727FieldOptions\("主旨",form,form\?\.dataset\.r706StageType\)\)/);
 assert.match(s,/r783WriteFormField\(form,subject\?input\.name:field,nextValue,undefined/);
 const code=s.slice(s.indexOf('function rOfficialSubjectControls('),s.indexOf('function r727ShowFieldOptionModal('));
 assert.match(code,/doc\.closest\("\.r908ReplyEntryCard"\)===card/);
 assert.match(code,/matches\.length===1\?matches\[0\]:null/);
 assert.match(code,/if\(changed\|\|!locator\|\|!rOfficialSubjectFormClean\(controls\.form\)\)/);
 assert.match(code,/r727HideFieldOptionModal\(\);r715OpenDocNoModal\(doc\)/);
 assert.doesNotMatch(code,/saveRegister\(|cloudMerge\(|fetch\(|__url/);
});
test('subject shortcut chooses only the exact reply and rejects stale or ambiguous controls',()=>{
 const s=read('汐東收發文登錄表.html');
 const source=s.slice(s.indexOf('function rOfficialSubjectControls('),s.indexOf('function rOfficialRefreshSubjectOptions('));
 const resolve=Function('r715FieldKey','r783FindFormControl','r909IsOwnDocumentControl',source+'\nreturn rOfficialSubjectControls;')(x=>x,(form,name)=>form.controls.find(x=>x.name===name),x=>x.dataset.r908Field==='文號'||x.name==='文號');
 const form={id:'r706StageForm',isConnected:true,controls:[],querySelectorAll(){return this.controls;}};
 const a={dataset:{}},b={dataset:{}};
 const control=(name,field,card)=>({name,dataset:{r908Field:field},isConnected:true,closest(q){return q==='form'?form:card;}});
 const subject=control('reply_b_subject','主旨',b),first=control('reply_a_no','文號',a),second=control('reply_b_no','文號',b);
 form.controls=[subject,first,second];const ctx={field:'主旨',form,input:subject};
 assert.equal(resolve(ctx).doc,second);
 form.controls.push(control('other_b_no','文號',b));assert.equal(resolve(ctx).doc,null);
 b.dataset.r908Deleted='1';assert.equal(resolve(ctx),null);delete b.dataset.r908Deleted;
 subject.isConnected=false;assert.equal(resolve(ctx),null);
});

// A1-4 isolated regression fixtures; no real requests or data.
function makeA14Fixture(source,initial,second=initial){
 const nodes={r715DocNoUrl:{value:'old-link',readOnly:false},btnR715DocNoDrive:{disabled:false},rOfficialDocumentAttachmentHint:{textContent:''},r715DocNoModal:{classList:{contains:()=>true}},rOfficialDocumentAttachmentHost:{replaceChildren(){}},r715DocNoName:{value:'QA-1'}};
 const input={isConnected:true,value:'QA-1',dataset:{url:'old-link'}};
 let legacy=0,reads=0,actor={user:'fixture',role:'admin'},bearer='fixture-bearer',apiBase='https://fixture.invalid';
 const document={getElementById:id=>nodes[id]};
 const code=source.replace(/^import .*\n/gm,'').replace(/\bexport /g,'');
 const factory=Function('document','createOfficialAttachmentTransport','mountOfficialDocumentAttachmentWizard','resolveOfficialDocumentAttachment','resolveOfficialDocumentDirection',code+'\nreturn createOfficialDocumentModalController;')(document,...Array(4).fill(()=>{throw Error('unexpected attachment operation');}));
 const controller=factory({page:'detail',getSession:()=>actor,getApiBase:()=>apiBase,getBearer:()=>bearer,readCloud:async()=>{const value=reads++===0?initial:second;if(value instanceof Error)throw value;return value;},locate:()=>null,isClean:()=>true,project:()=>false,onComplete:()=>{},legacyDrive:()=>{legacy++;},notify:()=>{}});
 return {nodes,input,controller,legacy:()=>legacy,reads:()=>reads,setContext:(next)=>{actor=next.actor??actor;bearer=next.bearer??bearer;apiBase=next.apiBase??apiBase;}};
}
const fixtureGood={ok:true,resourceKey:'official-documents',rows:[],officialDocumentAttachmentEnabled:true,officialDocumentAttachmentProtected:true,officialDocumentAttachmentWriteHold:false};
const fixtureLegacy={...fixtureGood,officialDocumentAttachmentEnabled:false,officialDocumentAttachmentProtected:false};
const fixtureMissing={ok:true,resourceKey:'official-documents',rows:[]};
function makeA14Read(source,calls){
 const match=source.match(/readCloud:(async\(\)=>\{[^\n]+\}),\n\s+locate:rOfficialDocumentAttachmentLocate/);
 if(!match)throw Error('missing callback');
 const canonical=async(...args)=>{calls.push(args);return {data:fixtureGood};};
 return Function('r880OptionPlainPost','r774FetchJson','cloudPostR508','cloudPayloadR508','RESOURCE_KEY','return ('+match[1]+')')(async()=>{throw Error('fixture R880 denied');},canonical,canonical,x=>x,'official-documents');
}

test('A1-4 canonical raw read for both pages even when R880 fails',async()=>{
 for(const path of ['汐東收發文明細表.html','汐東收發文登錄表.html']){
  const calls=[];assert.equal(await makeA14Read(read(path),calls)(),fixtureGood);assert.equal(calls.length,1);assert.ok(calls[0].includes('/api/tasun/read'));assert.ok(!calls[0].includes('/api/tasun/merge'));
 }
 const s=read('汐東收發文登錄表.html'),saved=s.slice(s.indexOf('async function rOfficialSavedDocumentUpload('),s.indexOf('function r950BindRegisterSaveComplete('));
 assert.match(saved,/cloudPostR508\("\/api\/tasun\/read"/);assert.doesNotMatch(saved,/r880OptionPlainPost/);
});
test('A1-4 absent or malformed flags and wrong resource fail closed',async()=>{
 for(const data of [fixtureMissing,{...fixtureGood,officialDocumentAttachmentWriteHold:undefined},{...fixtureGood,officialDocumentAttachmentEnabled:'1'},{...fixtureGood,resourceKey:'other'},{...fixtureGood,rows:null}]){
  const f=makeA14Fixture(read('official-document-attachment-modal.mjs'),data);
  await f.controller.open(f.input);await f.controller.start();
  assert.equal(f.nodes.r715DocNoUrl.readOnly,true);assert.equal(f.legacy(),0);assert.equal(f.controller.canApply('different-link'),false);assert.match(f.nodes.rOfficialDocumentAttachmentHint.textContent,/FLAGS_INVALID|INVALID_RESPONSE/);
 }
});
test('A1-4 explicit legacy state requires fresh read, rejects changed state',async()=>{
 const s=read('official-document-attachment-modal.mjs'),f=makeA14Fixture(s,fixtureLegacy);
 await f.controller.open(f.input);await f.controller.start();assert.equal(f.legacy(),1);assert.equal(f.reads(),2);
 const changed=makeA14Fixture(s,fixtureLegacy,fixtureGood);
 await changed.controller.open(changed.input);await changed.controller.start();assert.equal(changed.legacy(),0);assert.equal(changed.nodes.r715DocNoUrl.readOnly,true);
});
test('A1-4 protection, hold, and sanitized errors preserve the link',async()=>{
 const {officialAttachmentDiagnostic}=await import('../official-document-attachment-modal.mjs');
 const error=Object.assign(Error('fixture-private-token'),{status:401,variantFailures:[{status:403,error:'fixture-private-body'}]});
 assert.deepEqual(officialAttachmentDiagnostic(error),{code:'HTTP_403',statuses:[401,403]});
 assert.equal(officialAttachmentDiagnostic(Object.assign(Error('fixture-private-token'),{name:'AbortError'})).code,'TIMEOUT');
 for(const data of [fixtureGood,{...fixtureGood,officialDocumentAttachmentWriteHold:true},error]){
  const f=makeA14Fixture(read('official-document-attachment-modal.mjs'),data);
  await f.controller.open(f.input);await f.controller.start();assert.equal(f.nodes.r715DocNoUrl.readOnly,true);assert.equal(f.legacy(),0);assert.equal(f.controller.canApply('different-link'),false);assert.doesNotMatch(f.nodes.rOfficialDocumentAttachmentHint.textContent,/fixture-private/);
 }
});

test('R1250 overlapping modal initialization shares only pending read',async()=>{
 const f=makeA14Fixture(read('official-document-attachment-modal.mjs'),fixtureLegacy);
 await Promise.all([f.controller.open(f.input),f.controller.open(f.input)]);
 assert.equal(f.reads(),1);
 assert.equal(f.nodes.r715DocNoUrl.readOnly,false);
 await f.controller.start();
 assert.equal(f.reads(),2);
});
test('R1250 timeout permits one explicit safe recovery and no further reads',async()=>{
 const timeout=Object.assign(Error('fixture timeout'),{name:'TimeoutError'});
 const f=makeA14Fixture(read('official-document-attachment-modal.mjs'),timeout);
 await f.controller.open(f.input);
 await f.controller.start();
 await f.controller.start();
 assert.equal(f.reads(),2);
 assert.equal(f.nodes.r715DocNoUrl.readOnly,true);
 assert.equal(f.controller.canApply('old-link'),true);
 assert.equal(f.controller.canApply('different-link'),false);
 assert.equal(f.legacy(),0);
});
test('R1250 successful recovery only restores verified state, never starts upload',async()=>{
 const f=makeA14Fixture(read('official-document-attachment-modal.mjs'),Object.assign(Error('fixture timeout'),{name:'TimeoutError'}),fixtureLegacy);
 await f.controller.open(f.input);
 await f.controller.start();
 assert.equal(f.reads(),2);
 assert.equal(f.legacy(),0);
 assert.equal(f.nodes.r715DocNoUrl.readOnly,false);
});
test('R1250 authorization failure is not retried',async()=>{
 const f=makeA14Fixture(read('official-document-attachment-modal.mjs'),Object.assign(Error('denied'),{status:403}),fixtureLegacy);
 await f.controller.open(f.input);
 await f.controller.start();
 assert.equal(f.reads(),1);
 assert.equal(f.nodes.r715DocNoUrl.readOnly,true);
});

test('R1250 pending initialization never crosses changed authorization context',async()=>{
 for(const change of [{bearer:'fixture-new-bearer'},{actor:{user:'other',role:'admin'}},{actor:{user:'fixture',role:'write'}},{apiBase:'https://other.invalid'}]){
  let resolveOld;
  const old=new Promise(resolve=>{resolveOld=resolve;});
  const f=makeA14Fixture(read('official-document-attachment-modal.mjs'),old,fixtureGood);
  const first=f.controller.open(f.input);
  await Promise.resolve();
  f.setContext(change);
  const second=f.controller.open(f.input);
  await second;
  resolveOld(fixtureLegacy);
  await first;
  assert.equal(f.reads(),2);
  assert.equal(f.nodes.r715DocNoUrl.readOnly,true);
  assert.equal(f.controller.canApply('different-link'),false);
  assert.equal(f.legacy(),0);
 }
});
test('R1250 read role cannot initialize or apply document changes',async()=>{
 const f=makeA14Fixture(read('official-document-attachment-modal.mjs'),fixtureLegacy);
 f.setContext({actor:{user:'fixture',role:'read'}});
 await f.controller.open(f.input);
 await f.controller.start();
 assert.equal(f.reads(),0);
 assert.equal(f.controller.canApply('old-link'),false);
 assert.equal(f.nodes.r715DocNoUrl.readOnly,true);
});


// Real shared flow + presentation fixture: replacing options resets the selected
// value just as a browser does. No live Dropbox or D1 operations.
async function nestedFolderFixture(page,role){
 const {createOfficialAttachmentFlow}=await import('../official-document-attachment-flow.mjs');
 class Element{
  constructor(tag){this.tag=tag;this.children=[];this.listeners={};this.style={};this.value='';this.textContent='';}
  setAttribute(k,v){this[k]=v;}
  addEventListener(k,fn){this.listeners[k]=fn;}
  append(...items){this.children.push(...items);}
  appendChild(item){this.children.push(item);return item;}
  replaceChildren(...items){this.children=[...items];if(this.tag==='select')this.value=items[0]?.value??'';}
  querySelectorAll(){return [];}
  remove(){}
 }
 const host=new Element('div'),document={createElement:tag=>new Element(tag)};
 const source=read('official-document-attachment-wizard.mjs').replace(/^import .*\n/gm,'').replace(/\bexport /g,'');
 const mount=Function('document','createOfficialAttachmentFlow',source+'\nreturn mountOfficialDocumentAttachmentWizard;')(document,createOfficialAttachmentFlow);
 const root=role==='write'?'/qa/receive/write':'/qa/receive';
 const design=root+'/設計',mid=design+'/期中',end=design+'/期末',deep=mid+'/A版';
 const paths=new Map([[root,[design]],[design,[mid,end]],[mid,[deep]],[end,[]],[deep,[]]]);
 const calls=[],store=new Map();
 const base={target:{rowUid:'qa-row',stageUid:'qa-stage',stageType:'起始文件',replyUid:'',docNo:'QA-1',field:'文號',direction:'收文'},rev:1,updatedAt:2,previousAttachment:'old-link'};
 const wizard=mount({host,project:()=>{throw Error('unexpected project');},onComplete:()=>{throw Error('unexpected completion');},flowOptions:{page,base,formId:'qa-form',getSession:()=>({user:'fixture',role}),isCurrent:()=>true,isEnabled:()=>true,storage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)},locks:{request:async(k,o,fn)=>fn()},request:async(op,body)=>{
  calls.push({op,body});
  if(op==='capability')return {ok:true,enabled:true,user:'fixture',direction:'收文',target:base.target,rev:1,updatedAt:2,maxBytes:1024};
  assert.equal(op,'folders');
  const path=body.path??root;assert.ok(paths.has(path),'unexpected directory '+path);
  return {ok:true,path,root,folders:paths.get(path).map(path=>({path,name:path.split('/').at(-1)}))};
 }}});
 const panel=host.children[0],controls=panel.children[3],select=controls.children.find(n=>n.tag==='select'),file=controls.children.find(n=>n.tag==='input');
 const button=label=>controls.children.find(n=>n.textContent===label);
 const tick=()=>new Promise(resolve=>setImmediate(resolve));
 await tick();
 file.files=[{name:'qa.pdf',size:100}];file.listeners.change();
 await button('開啟 Dropbox 2').listeners.click();await tick();
 const pick=async path=>{select.value=path;select.listeners.change();await tick();};
 const listed=()=>select.children.map(n=>n.value);
 return {wizard,root,design,mid,end,deep,calls,pick,listed,button,current:()=>panel.children[2].textContent,hint:()=>panel.children[4].textContent,store,tick};
}
for(const [page,role] of [['detail','admin'],['register','write']]){
 test('nested folder selection survives synchronous render and supports arbitrary depth: '+page,async()=>{
  const f=await nestedFolderFixture(page,role);
  assert.deepEqual(f.listed(),['',f.design]);
  await f.pick(f.design);
  assert.ok(f.current().endsWith(f.design));
  assert.deepEqual(f.listed(),['',f.mid,f.end]);
  await f.pick(f.mid);assert.ok(f.current().endsWith(f.mid));assert.deepEqual(f.listed(),['',f.deep]);
  await f.pick(f.deep);assert.ok(f.current().endsWith(f.deep));assert.deepEqual(f.listed(),['']);
  await f.button('返回上層').listeners.click();assert.ok(f.current().endsWith(f.mid));
  await f.button('返回上層').listeners.click();assert.ok(f.current().endsWith(f.design));
  await f.pick(f.end);assert.ok(f.current().endsWith(f.end));
  await f.button('重新整理 2-3').listeners.click();assert.ok(f.current().endsWith(f.end));
  await f.button('返回上層').listeners.click();await f.button('返回上層').listeners.click();assert.ok(f.current().endsWith(f.root));
  assert.equal(f.button('返回上層').disabled,true);
  const before=f.calls.length;
  await f.pick('/outside');assert.equal(f.calls.length,before);
  assert.ok(f.current().endsWith(f.root));
  assert.equal(f.store.size,0);
  assert.ok(f.calls.every(c=>['capability','folders'].includes(c.op)));
  f.wizard.close();
 });
}


// Modal-only cloud reads must not be aborted by the unrelated synchronization
// terminal lease, nor inherit the short interactive-sync transport deadline.
function attachmentReadTransportFixture(page){
 const detail=page==='detail',source=read(detail?'汐東收發文明細表.html':'汐東收發文登錄表.html');
 const fetchName=detail?'r837FetchResponseJson':'r852FetchResponseJson',abortName=detail?'r837AbortActiveCloudRequests':'r852AbortActiveCloudRequests';
 const mapName=detail?'r837ActiveFetchControllers':'r852ActiveCloudControllers',seqName=detail?'r837FetchSequence':'r852CloudFetchSequence';
 const normalize=detail?'r866DetailNormalizeCloudError':'r866NormalizeCloudError',abortError=detail?'r866DetailAbortError':'r866CloudAbortError';
 const start=source.indexOf('async function '+fetchName+'('),end=source.indexOf('\n',source.indexOf('function '+abortName+'(',start));
 assert.ok(start>=0&&end>start);
 const requests=[],timers=[],registry=new Map();
 const fetch=(_url,opts)=>new Promise((resolve,reject)=>{
  requests.push({opts,resolve});
  opts.signal.addEventListener('abort',()=>reject(opts.signal.reason),{once:true});
 });
 const api=Function('fetch','setTimeout','clearTimeout','safeJson',normalize,abortError,mapName,'window','R852_OPERATION_TIMEOUT_MS',
  'let '+seqName+'=0;\n'+source.slice(start,end)+'\nreturn {read:'+fetchName+',abort:'+abortName+'};'
 )(fetch,(fn,ms)=>{timers.push({fn,ms});return timers.length;},()=>{},JSON.parse,e=>e,(code)=>Object.assign(Error(code),{code}),registry,{},4200);
 return {api,requests,timers,registry};
}
for(const page of ['detail','register']){
 test('attachment read survives sync terminal cancellation with a bounded independent deadline: '+page,async()=>{
  const f=attachmentReadTransportFixture(page);
  const normal=f.api.read('https://fixture.invalid/api/tasun/read',{method:'POST'},12000,'sync');
  const normalRejected=assert.rejects(normal,/R866_TERMINAL_ABORT/);
  const isolated=f.api.read('https://fixture.invalid/api/tasun/read',{method:'POST'},12000,'attachment',true);
  const isolatedResult=isolated.catch(e=>e);
  assert.equal(f.timers[0].ms,6500);
  assert.equal(f.timers[1].ms,12000);
  assert.equal(f.registry.size,1);
  assert.equal(f.api.abort('fixture terminal'),1);
  await normalRejected;
  assert.equal(f.requests[1].opts.signal.aborted,false);
  f.requests[1].resolve({ok:true,text:async()=>JSON.stringify(fixtureGood)});
  assert.deepEqual((await isolatedResult).data,fixtureGood);
  const timeout=f.api.read('https://fixture.invalid/api/tasun/read',{method:'POST'},999999,'attachment',true);
  const rejected=assert.rejects(timeout,/OPERATION_TIMEOUT/);
  assert.equal(f.timers.at(-1).ms,12000);
  f.timers.at(-1).fn();await rejected;
  assert.equal(f.registry.size,0);
 });
}
test('both attachment modal callbacks opt in only to their canonical read transport',async()=>{
 for(const path of ['汐東收發文明細表.html','汐東收發文登錄表.html']){
  const calls=[];await makeA14Read(read(path),calls)();
  assert.equal(calls.length,1);
  assert.equal(calls[0].at(-1).officialAttachmentRead,true);
  assert.ok(calls[0].includes('/api/tasun/read'));
 }
});


// Exercise the shared wizard with real flow, fake DOM and provider. No live writes.
async function duplicateWizardFixture({page='detail',legacy=false,changeLink=false,mismatch=false,conflict=false}={}){
 const {createOfficialAttachmentFlow}=await import('../official-document-attachment-flow.mjs');
 class Element{
  constructor(tag){this.tag=tag;this.children=[];this.listeners={};this.style={};this.value='';this.textContent='';this.open=false;this.shows=0;}
  setAttribute(k,v){this[k]=v;}
  addEventListener(k,fn){this.listeners[k]=fn;}
  append(...items){this.children.push(...items);}
  appendChild(item){this.children.push(item);return item;}
  replaceChildren(...items){this.children=[...items];if(this.tag==='select')this.value=items[0]?.value??'';}
  querySelectorAll(){return [];}
  remove(){this.removed=true;}
  showModal(){assert.equal(this.open,false);this.open=true;this.shows++;}
  close(){this.open=false;}
  click(){if(!this.disabled)return this.listeners.click?.();}
 }
 const document={createElement:tag=>new Element(tag)},host=new Element('div');
 const source=read('official-document-attachment-wizard.mjs').replace(/^import .*\n/gm,'').replace(/\bexport /g,'');
 const mount=Function('document','createOfficialAttachmentFlow',source+'\nreturn mountOfficialDocumentAttachmentWizard;')(document,createOfficialAttachmentFlow);
 const folder='/qa/receive',name='qa.pdf',url='https://www.dropbox.com/scl/fi/mock/qa.pdf?rlkey=fixture',chosen=new File([new Uint8Array(25)],name);
 const target={rowUid:'qa-row',stageUid:'qa-stage',stageType:'起始文件',replyUid:'',docNo:'QA-1',field:'文號',direction:'收文'};
 const base={target,rev:1,updatedAt:2,previousAttachment:changeLink?'old-link':url};
 const calls=[],store=new Map();let completed=null,projected=0,exit=null;
 if(legacy)store.set('tasun:official-documents:attachment-journal:v1:fixture',JSON.stringify({owner:'fixture',page,formId:'old-form',base,phase:'upload-pending',folder,name,size:25}));
 const wizard=mount({host,project:async()=>{projected++;return true;},onComplete:r=>completed=r,onClose:r=>exit=r,flowOptions:{page,base,formId:'qa-form',getSession:()=>({user:'fixture',role:page==='detail'?'admin':'write'}),isCurrent:()=>true,isEnabled:()=>true,storage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)},locks:{request:async(k,o,fn)=>fn()},request:async(op,b)=>{
  calls.push({op,b});
  if(op==='capability')return {ok:true,enabled:true,user:'fixture',direction:'收文',target,rev:1,updatedAt:2,maxBytes:1024};
  if(op==='folders')return {ok:true,path:folder,root:folder,folders:[]};
  if(op==='status')return {ok:true,fileState:'present'};
  if(op==='adopt-existing'){if(mismatch||conflict)throw Object.assign(Error('fixture'),{serverCode:conflict?'ATTACHMENT_RESTRICTED_LINK_CONFLICT':'ATTACHMENT_CONTENT_MISMATCH'});return {ok:true,adoptedExisting:true,contentMatched:true,url,audience:'no_one',folder};}
  if(op==='verify')return {ok:true,contentMatched:true,url,audience:'no_one',folder};
  if(op==='save')return {ok:true,uid:target.rowUid,target,rev:b.nextRev,updatedAt:b.nextUpdatedAt,attachment:url};
  if(op==='readback')return {ok:true,uid:target.rowUid,target,rev:b.base.rev,updatedAt:b.base.updatedAt,attachment:b.base.previousAttachment};
  throw Error('unexpected operation '+op);
 }}});
 const panel=host.children[0],controls=panel.children[3],dialog=panel.children[5],dialogFile=dialog.children[2],buttons=dialog.children[4];
 const button=label=>controls.children.find(n=>n.textContent===label);
 const tick=()=>new Promise(resolve=>setImmediate(resolve));await tick();
 if(!legacy){const file=controls.children.find(n=>n.tag==='input');file.files=[chosen];file.listeners.change();await button('開啟 Dropbox 2').click();await button('上傳附件 3').click();}
 return {wizard,calls,store,dialog,dialogFile,chosen,panel,exit:()=>exit,confirm:buttons.children[0],cancel:buttons.children[1],completed:()=>completed,projected:()=>projected};
}
test('one confirmation completes duplicate workflow without another upload; both page contexts',async()=>{
 for(const page of ['detail','register'])for(const changeLink of [false,true]){
  const f=await duplicateWizardFixture({page,changeLink});
  assert.equal(f.dialog.open,true);assert.equal(f.dialog.shows,1);assert.equal(f.dialogFile.hidden,true);assert.equal(f.confirm.disabled,false);
  assert.equal(f.calls.some(c=>c.op==='adopt-existing'||c.op==='save'||c.op==='upload'),false);
  await f.confirm.click();assert.equal(f.dialog.open,false);assert.equal(f.store.size,0);assert.equal(f.projected(),1);assert.ok(f.completed());
  assert.equal(f.calls.filter(c=>c.op==='upload').length,0);assert.equal(f.calls.filter(c=>c.op==='save').length,changeLink?1:0);
  assert.ok(f.calls.some(c=>c.op==='readback'));assert.equal(f.dialog.shows,1);
 }
});
test('legacy pending needs original selection in same dialog; cancel and mismatch never write',async()=>{
 const f=await duplicateWizardFixture({legacy:true});assert.equal(f.dialog.open,true);assert.equal(f.dialogFile.hidden,false);assert.equal(f.confirm.disabled,true);
 f.dialogFile.files=[f.chosen];f.dialogFile.listeners.change();assert.equal(f.confirm.disabled,false);
 await f.confirm.click();assert.equal(f.store.size,0);assert.equal(f.projected(),1);assert.equal(f.dialog.shows,1);
 for(const legacy of [false,true]){
  const c=await duplicateWizardFixture({legacy});await c.cancel.click();assert.equal(c.dialog.open,false);assert.equal(c.panel.removed,true);assert.equal(c.exit().kind,'cancelled');assert.equal(c.store.size,legacy?1:0);
  assert.equal(c.calls.some(x=>['adopt-existing','upload','save'].includes(x.op)),false);
 }
 const bad=await duplicateWizardFixture({mismatch:true});await bad.confirm.click();assert.equal(bad.dialog.open,false);assert.equal(bad.panel.removed,true);assert.equal(bad.store.size,1);assert.equal(bad.projected(),0);assert.equal(bad.exit().kind,'blocked');assert.match(bad.exit().message,/內容或大小不一致/);
 assert.equal(bad.calls.some(x=>['upload','save'].includes(x.op)),false);
});


test('restricted link conflict closes duplicate dialog and upload panel, preserves journal and never writes',async()=>{
 for(const page of ['detail','register'])for(const legacy of [false,true]){
  const f=await duplicateWizardFixture({page,legacy,conflict:true});
  if(legacy){f.dialogFile.files=[f.chosen];f.dialogFile.listeners.change();}
  const before=[...f.store.values()][0];await f.confirm.click();
  assert.equal(f.dialog.open,false);assert.equal(f.panel.removed,true);assert.equal(f.dialog.shows,1);
  assert.equal(f.exit().kind,'blocked');assert.match(f.exit().message,/原超連結/);
  assert.equal([...f.store.values()][0],before);assert.equal(f.projected(),0);assert.equal(f.completed(),null);
  assert.equal(f.calls.filter(c=>c.op==='adopt-existing').length,1);
  assert.ok(f.calls.every(c=>!['upload','save','readback'].includes(c.op)));
 }
});
test('document-number parent retains failure status after attachment panel closes',()=>{
 const s=read('official-document-attachment-modal.mjs');
 assert.match(s,/onClose:result=>\{c\.wizard=null;if\(result\?\.message&&live\(c\)\)\{setHint\(result\.message\);notify\(result\.message\);/);
});


// R1256: a read-only view projection must not be sent as an attachment write.
test('detail sync recognizes only exact, unmodified cloud display projection',()=>{
 const src=read('汐東收發文明細表.html'),start=src.indexOf('function rOfficialSyncSameProjection('),end=src.indexOf('\nfunction r837PersistCanonicalLocalGeneration',start);
 assert.ok(start>=0&&end>start);
 const compare=Function('r792PrepareSyncRows','r774Boolean','r835MetadataEquivalent','RESOURCE_KEY',src.slice(start,end)+'\nreturn rOfficialSyncSameProjection;')(
  (rows,reason,key,opts)=>{assert.equal(opts.cloudRemote,true);return rows.map(r=>({...r,文號URL:r.文號__url,derived:'today'}));},
  v=>v===true||v===1,(a,b)=>a.uid===b.uid&&a.rev===b.rev&&a.updatedAt===b.updatedAt,'official-documents');
 const remote=[{uid:'a',rev:1,updatedAt:2,deleted:false,文號__url:'fixture-link',主旨:'fixture'},{uid:'b',rev:1,updatedAt:2,deleted:true,文號__url:'old-link'}];
 const local=remote.map(r=>({...r,文號URL:r.文號__url,derived:'today'}));
 assert.equal(compare(local,remote,false),true);
 assert.equal(compare(local,remote,true),false);
 assert.equal(compare(local.slice(0,1),remote,false),false);
 for(const edit of [x=>x.文號URL='different',x=>x.主旨='edit',x=>x.rev++,x=>x.deleted=true,x=>x.uid='new',x=>x.項次=8]){
  const modified=structuredClone(local);edit(modified[0]);assert.equal(compare(modified,remote,false),false);
 }
 assert.equal(compare(local,[...remote,remote[0]],false),false);
 assert.equal(compare([],[],false),false);
 assert.equal(Object.hasOwn(remote[0],'文號URL'),false);
 assert.match(src,/rawReadOnlyAuthority:true/);
 assert.match(src,/selected\.rawReadOnlyAuthority===true/);
});
test('known attachment-base rejection is terminal for transport and roundtrip, not a retryable network error',()=>{
 const src=read('汐東收發文明細表.html');
 const start=src.indexOf('function rOfficialSyncBaseRejected('),end=src.indexOf('\nfunction r868DetailUtf8Bytes',start);
 assert.ok(start>=0&&end>start);
 const isRejected=Function(src.slice(start,end)+'\nreturn rOfficialSyncBaseRejected;')();
 assert.equal(isRejected(Object.assign(Error('OFFICIAL_ATTACHMENT_BASE_REQUIRED:/api/tasun/merge:409'),{status:409})),true);
 assert.equal(isRejected(Object.assign(Error('OFFICIAL_ATTACHMENT_BASE_REQUIRED'),{status:500})),false);
 assert.equal(isRejected(Object.assign(Error('OTHER_CONFLICT'),{status:409})),false);
 assert.match(src,/mode==="merge"&&\(rOfficialSyncBaseRejected\(errObj\)\|\|r1092ReadLocalMutation\(\)\)/);
 assert.match(src,/if\(rOfficialSyncBaseRejected\(e\)\)throw e;/);
 assert.match(src,/同步未完成\(附件基準衝突\)/);
});


test('accepted cloud authority with display-only alias projection uses the raw snapshot, not a fabricated merge',()=>{
 const src=read('汐東收發文明細表.html'),start=src.indexOf('function rOfficialSyncRawAuthorityEligible('),end=src.indexOf('\nfunction r837PersistCanonicalLocalGeneration',start);
 assert.ok(start>=0&&end>start);
 // Model the existing cloud ownership comparator, which normalizes both
 // display projections. Root identities/versions and tombstones remain strict.
 const normalize=list=>list.map(r=>({...r,derived:'today',文號URL:r.文號__url})).sort((a,b)=>a.uid.localeCompare(b.uid));
 const owns=(a,b)=>JSON.stringify(normalize(a))===JSON.stringify(normalize(b));
 const eligible=Function('r835IsR506TestProbeRow','r835MetadataEquivalent','r774Boolean','r888CloudOwnsLocalLogicalSet',src.slice(start,end)+'\nreturn rOfficialSyncRawAuthorityEligible;')(
  r=>r.probe===true,(a,b)=>a.uid===b.uid&&a.rev===b.rev&&a.updatedAt===b.updatedAt,v=>v===true||v===1,owns);
 const raw=Array.from({length:32},(_,i)=>({uid:String(i),rev:1,updatedAt:2,deleted:false,文號__url:'fixture-'+i,derived:i<16?'yesterday':'today'}));
 const local=normalize(raw);
 assert.equal(eligible(true,local,raw,false),true);
 assert.equal(eligible(false,local,raw,false),false);
 assert.equal(eligible(true,local,raw,true),false);
 assert.equal(eligible(true,local.slice(1),raw,false),false);
 assert.equal(eligible(true,[...local,local[0]],raw,false),false);
 for(const edit of [x=>x.rev++,x=>x.updatedAt++,x=>x.uid='other',x=>x.deleted=true,x=>x.文號__url='different',x=>x.主旨='new',x=>x.__tasunDuplicateResolutionV1=[{key:'pending'}]]){
  const changed=structuredClone(local);edit(changed[0]);assert.equal(eligible(true,changed,raw,false),false);
 }
 assert.equal(raw[0].derived,'yesterday');assert.equal(Object.hasOwn(raw[0],'文號URL'),false);
 assert.match(src,/cloudReadOnlyCandidate=rOfficialSyncRawAuthorityEligible\(cloudCoversLocal,localPreview,remoteFirst,/);
 assert.match(src,/const rawReadOnly=recovering\|\|\(cloudReadOnlyCandidate&&rOfficialSyncRawAuthorityEligible\(cloudCoversLocal,preview,remoteFirst,/);
 assert.match(src,/const preview=r792PrepareSyncRows\(r835CollapseKnownLocalRows\(JSON\.parse\(JSON\.stringify\(expected\)\)/);
 assert.match(src,/testGenerated\|\|rawReadOnly\?r877VerifyPureWorkerSnapshot\(expected,remoteFirst\)/);
});


test('computed date projection and proven current document link do not create a write; exact business fields remain protected',()=>{
 const src=read('汐東收發文明細表.html'),start=src.indexOf('function rOfficialSyncComputedProjectionEqual('),end=src.indexOf('\nfunction r837PersistCanonicalLocalGeneration',start);
 assert.ok(start>=0&&end>start);
 const compare=Function('r701CurrentProcessingDocSource',src.slice(start,end)+'\nreturn rOfficialSyncComputedProjectionEqual;')((row,list)=>{
  const record=list[0];return {record,field:'統包申請文號',value:record?.統包申請文號,url:record?.統包申請文號__url};
 });
 const raw=Array.from({length:32},(_,i)=>({uid:'row-'+i,rev:1,updatedAt:2,deleted:false,項次:i+1,文號:'fixture-'+i,主旨:'test',
  '距今日天數\n(監造)':'剩2天','現行處理文號':'request-'+i,現行處理文號__url:'https://example.invalid/old',現行處理文號_url:'https://example.invalid/old',現行處理文號URL:'https://example.invalid/old',
  文件處理歷程:[{階段UID:'stage-'+i,統包需回覆距今天數:'剩2天',監造回覆明細清單:[{回覆明細UID:'reply-'+i,統包需回覆距今天數:'剩2天'}]}],
  展延歷程:[{展延紀錄UID:'extension-'+i,統包申請文號:'request-'+i,統包申請文號__url:'https://example.invalid/source',是否逾期:'否',監造審查天數:'2'}]}));
 const local=structuredClone(raw);
 for(let i=0;i<16;i++){local[i]['距今日天數\n(監造)']='剩1天';local[i].文件處理歷程[0].統包需回覆距今天數='剩1天';local[i].文件處理歷程[0].監造回覆明細清單[0].統包需回覆距今天數='剩1天';local[i].展延歷程[0].監造審查天數='3';}
 for(const k of ['現行處理文號__url','現行處理文號_url','現行處理文號URL'])local[0][k]='https://example.invalid/source';
 assert.equal(compare(local,raw,false),true);
 assert.equal(compare(local,raw,true),false);
 for(const edit of [
  x=>x.項次=99,x=>x.rev++,x=>x.updatedAt++,x=>x.deleted=true,x=>x.主旨='edit',x=>x.文號__url='another',
  x=>x.現行處理文號URL='unverified',x=>x.現行處理文號__manual_url='manual',x=>x.展延歷程[0].統包申請文號__url='another',
  x=>x.文件處理歷程[0].rev=9,x=>x.文件處理歷程[0].統包需回覆期限='2026-12-31',
  x=>x.other={統包需回覆距今天數:'not a known field'}
 ]){const changed=structuredClone(local);edit(changed[0]);assert.equal(compare(changed,raw,false),false);}
 assert.equal(compare(local.slice(1),raw,false),false);
 assert.equal(compare([...local,local[0]],raw,false),false);
 const ambiguous=structuredClone(raw);ambiguous[0].展延歷程[0].統包申請文號URL='another';
 assert.equal(compare(local,ambiguous,false),false);
 assert.equal(raw[0].現行處理文號URL,'https://example.invalid/old');
 assert.equal(raw[0]['距今日天數\n(監造)'],'剩2天');
 assert.match(src,/projectionOnly=\(rOfficialSyncSameProjection/);
 assert.match(src,/rOfficialSyncComputedProjectionEqual\(localPreview,remoteFirst,/);
 assert.match(src,/rOfficialSyncComputedProjectionEqual\(preview,remoteFirst,/);
});


test('R859 automatic replay on a protected attachment is deferred atomically, not written or acknowledged',async()=>{
 const src=read('汐東收發文明細表.html');
 const worker=read('tasun-api/official-document-attachment-merge-candidate.mjs');
 const start=src.indexOf('function rOfficialDuplicateReplayAttachmentSafe('),end=src.indexOf('\nlet rOfficialDuplicateReplayBlockedRun=',start);
 assert.ok(start>=0&&end>start);
 const helpers=src.slice(start,end);
 const workerRule=worker.slice(worker.indexOf('const historyKeys='),worker.indexOf('// Separate write candidate'));
 assert.ok(helpers.includes(workerRule.replace('export function assertOfficialOrdinaryAttachmentUnchanged','function assertOfficialOrdinaryAttachmentUnchanged')));
 const {assertOfficialOrdinaryAttachmentUnchanged:serverGuard}=await import('../tasun-api/official-document-attachment-merge-candidate.mjs');
 const {safe,replay}=Function(helpers+'\nreturn {safe:rOfficialDuplicateReplayAttachmentSafe,replay:rOfficialTryDuplicateReplay};')();
 const base={uid:'r859-fixture',rev:100,updatedAt:100,deleted:false,文號:'A',主旨:'fixture',展延歷程:[{展延紀錄UID:'ext',統包實際再送文號:'B',統包實際再送文號__url:'https://example.invalid/attachment',deleted:false,rev:100,updatedAt:100}]};
 const original=structuredClone(base),entry={key:'synthetic-journal',locator:{kind:'extension'}};
 const clear=(row,e)=>{row.展延歷程[0].統包實際再送文號='';row.展延歷程[0].統包實際再送文號__url='';row.rev=200;row.updatedAt=200;row.__tasunDuplicateResolutionV1=[e];return true;};
 const changed=structuredClone(base);clear(changed,entry);
 assert.throws(()=>serverGuard(base,changed),/OFFICIAL_ATTACHMENT_BASE_REQUIRED/);
 assert.equal(replay(base,entry,clear),'deferred');
 assert.deepEqual(base,original);
 for(const mutate of [
  r=>{r.展延歷程[0].統包實際再送文號='C';},
  r=>{r.展延歷程[0].統包實際再送文號__url='https://example.invalid/other';},
  r=>{r.文號URL='https://example.invalid/new';},
  r=>{r.展延歷程[0].deleted=true;},
  r=>{r.主旨='ordinary change';}
 ]){
  const next=structuredClone(original);mutate(next);
  let accepted=true;try{serverGuard(original,next);}catch{accepted=false;}
  assert.equal(safe(original,next),accepted);
 }
 const unlinked=structuredClone(original);delete unlinked.展延歷程[0].統包實際再送文號__url;
 assert.equal(replay(unlinked,entry,clear),'changed');
 assert.equal(unlinked.rev,200);
 assert.equal(replay(base,entry,()=>false),'unchanged');
 assert.match(src,/rOfficialTryDuplicateReplay\(row,entry,r859ApplyResolutionEntryToRow\)/);
 assert.match(src,/rOfficialAssertNoDeferredReplay\(\);[\s\S]*?persistRowsToLocal\(canonical/);
 assert.match(src,/rOfficialAssertNoDeferredReplay\(\);await cloudMerge/);
 assert.match(src,/R859_ATTACHMENT_REPLAY_DEFERRED/);
});


test('R859 replay of 460 historical entries does not bump versions when the retained 128 are unchanged',()=>{
 const src=read('汐東收發文明細表.html'),start=src.indexOf('function r859AttachRowResolution('),end=src.indexOf('\nfunction r860PurgeResolvedMirrorSources',start);
 assert.ok(start>=0&&end>start);
 const field='__tasunDuplicateResolutionV1',attach=Function('r859RowResolutionEntries','R859_DUPLICATE_RESOLUTION_FIELD','R859_DUPLICATE_ROW_MAX',src.slice(start,end)+'\nreturn r859AttachRowResolution;')(row=>row[field]||[],field,128);
 const ledger=Array.from({length:460},(_,i)=>({key:'history-'+String(i).padStart(4,'0'),resolvedAt:i+1}));
 const row={rev:1000,updatedAt:1000,[field]:ledger.slice(-128)},before=structuredClone(row),journalBefore=structuredClone(ledger);
 for(const e of ledger.slice().reverse())if(attach(row,e)){row.rev++;row.updatedAt++;}
 assert.deepEqual(row,before);
 assert.deepEqual(ledger,journalBefore);
 assert.equal(attach(row,{key:'newer',resolvedAt:461}),true);
 assert.equal(row[field].length,128);
 assert.equal(row[field].at(-1).key,'newer');
 assert.equal(attach(row,{key:'newer',resolvedAt:461}),false);
 const sameTime=ledger.map(e=>({...e,resolvedAt:100}));
 const tied={[field]:sameTime.slice(-128)},tiedBefore=structuredClone(tied);
 for(const e of sameTime.slice().reverse())assert.equal(attach(tied,e),false);
 assert.deepEqual(tied,tiedBefore);
 const startApply=src.indexOf('function r859ApplyResolutionEntryToRow('),endApply=src.indexOf('\n// Advisory front-end replay preflight',startApply);
 assert.ok(startApply>=0&&endApply>startApply);
 const actualApply=Function('r859NormalizeResolutionEntry','r859EntryMatchesRow','r862ResolutionMutationStamp','r859AttachRowResolution','r774Boolean','r777MutableExtensionHistory','r860PurgeResolvedMirrorSources','r777DocKey',src.slice(startApply,endApply)+'\nreturn r859ApplyResolutionEntryToRow;')(e=>e,()=>true,()=>2000,attach,v=>!!v,r=>r.展延歷程,()=>false,v=>v);
 const target={...structuredClone(before),展延歷程:[{deleted:false,rev:1000,updatedAt:1000,統包申請文號:'fixture'}]};
 const older={...ledger[0],docKey:'fixture',locator:{kind:'extension',index:0,field:'統包申請文號'}};
 assert.equal(actualApply(target,older,true),true);
 assert.equal(target.展延歷程[0].deleted,true);
 assert.equal(target.rev,2000);
 assert.equal(target[field].length,128);
});


test('local recovery proves only retained-history metadata churn, preserves edits, and backs up before a scoped session write',()=>{
 const src=read('汐東收發文明細表.html'),start=src.indexOf('function rOfficialRecoveryStable('),end=src.indexOf('\nlet rOfficialLocalRecoveryBusy=',start);
 assert.ok(start>=0&&end>start);
 const stable=v=>JSON.stringify(v,Object.keys(v||{}).sort()); // fixture comparison below uses full recursive equality
 const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
 const same=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
 const {plan,commit}=Function('rOfficialSyncComputedProjectionEqual','rOfficialDuplicateReplayAttachmentSafe','r859RowResolutionEntries','r859NormalizeResolutionEntry','r774Boolean','R859_DUPLICATE_ROW_MAX',src.slice(start,end)+'\nreturn {plan:rOfficialRecoveryPlanRow,commit:rOfficialCommitSessionRecovery};')(
  (a,b,pending)=>!pending&&same(a,b),(a,b)=>a.文號URL===b.文號URL,row=>row.__tasunDuplicateResolutionV1||[],e=>e,v=>v===true||v===1,128);
 const journal=Array.from({length:460},(_,i)=>({key:'fixture-'+String(i).padStart(4,'0'),rowUid:'target',resolvedAt:i+1}));
 const cloud={uid:'target',文號:'fixture',rev:1000,updatedAt:1000,deleted:false,主旨:'original',文號URL:'https://example.invalid/original',__tasunDuplicateResolutionV1:journal.slice(-128),展延歷程:[{展延紀錄UID:'ext',rev:1000,deleted:false}]};
 const local={...structuredClone(cloud),rev:1996,updatedAt:1996},before=structuredClone(local),originalJournal=structuredClone(journal);
 const recovery=plan(local,cloud,journal,false);
 assert.ok(recovery);assert.equal(recovery.passes,3);assert.deepEqual(recovery.after,cloud);assert.deepEqual(local,before);
 for(const edit of [r=>r.主旨='human',r=>r.文號URL='https://example.invalid/other',r=>r.項次=5,r=>r.展延歷程[0].rev++,r=>r.deleted=true,r=>r.uid='other',r=>r.rev++]){const changed=structuredClone(local);edit(changed);assert.equal(plan(changed,cloud,journal,false),null);}
 assert.equal(plan(local,cloud,journal,true),null);
 assert.equal(plan(local,cloud,journal.slice(-128),false),null);
 const second={uid:'other',rev:99,主旨:'keep',deleted:false},raw=JSON.stringify([second,local]);
 const db=new Map([['primary',raw],['journal',JSON.stringify(journal)]]),events=[];
 const store={getItem:k=>db.has(k)?db.get(k):null,setItem:(k,v)=>{events.push(k);db.set(k,v);}};
 const args={store,key:'primary',backupKey:'backup',raw,plans:[recovery],confirmed:true,stillCurrent:()=>true};
 assert.equal(commit({...args,confirmed:false}),null);assert.equal(commit({...args,stillCurrent:()=>false}),null);
 assert.equal(commit({...args,raw:'[]'}),null);
 assert.equal(commit({...args,store:{...store,setItem:()=>{throw Error('quota');}}}),null);
 assert.deepEqual(events,[]);
 const next=commit(args);assert.deepEqual(next,[second,cloud]);assert.deepEqual(events,['backup','primary']);
 assert.deepEqual(JSON.parse(db.get('backup')).originals,[before]);
 assert.deepEqual(JSON.parse(db.get('journal')),originalJournal);
 assert.equal(commit(args),null);
 assert.match(src,/if\(rOfficialLocalRecoveryBusy\|\|rOfficialLocalRecoveryHold\)return Promise\.resolve\(false\)/);
 assert.match(src,/rOfficialRecoveryReadCloud\(\)[\s\S]*?window\.confirm\([\s\S]*?rOfficialRecoveryReadCloud\(\)/);
});


test('prepared detail delta survives plan, cloud merge, resource merge and envelope without reprojecting or renumbering',async()=>{
 const src=read('汐東收發文明細表.html');
 const cut=(a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i);assert.ok(i>=0&&j>i,a);return src.slice(i,j);};
 const factory=Function([
  'const RESOURCE_KEY="official-documents",PAGE_KEY="fixture",PAGE_FILE="fixture.html",DB_NAME="fixture",TABLE_ID="fixture";',
  'const window={},unsaved=false,rOfficialLocalRecoveryBusy=false,rOfficialLocalRecoveryHold=false,R868_DETAIL_MERGE_CHUNK_ROWS=64;let r774LastReadMeta=null;const sent=[];',
  'const normalizeText=v=>String(v??""),logicalKey=r=>"doc::"+r.文號,r865PureWorkerLogicalKey=logicalKey,r865PureWorkerRows=r=>r,r774Boolean=Boolean,r865ComparableBusinessSignature=r=>JSON.stringify(r),r835MetadataEquivalent=(a,b)=>a.uid===b.uid&&a.rev===b.rev&&a.updatedAt===b.updatedAt;',
  'const r1092ReadLocalMutation=()=>null,rOfficialMutationSnapshot=()=>"",readSession=()=>({user:"fixture",role:"write"}),r792RecordSyncDiagnostic=()=>{},r774ClearDeviceCloudEndpointOverrides=()=>{},rOfficialAssertNoDeferredReplay=()=>{},r792OrderProtocolIds=r=>r,r792ProtocolByIds=(a,b)=>a.filter(x=>b.includes(x.id)),r868DetailMergeChunks=r=>r.length?[r]:[],r868DetailUtf8Bytes=v=>JSON.stringify(v).length,r792AssertRun=()=>{},r774BridgeBody=x=>x,getApiBase=()=>"fixture",r774ActiveCount=r=>r.length;',
  'const r792PrepareSyncRows=()=>{throw Error("delta was reprojected")},r792FetchRawSpec=async(spec,mode)=>{sent.push({spec,mode});return {data:{ok:true},rows:[],status:200,attempt:"fixture",variant:"fixture"};};',
  'const r701CurrentProcessingDocSource=(r,h)=>({record:h[0],field:"統包申請文號",value:h[0].統包申請文號,url:h[0].統包申請文號URL});',
  cut('function rOfficialSyncComputedProjectionEqual(','\n// R1258 local-only recovery'),
  cut('function rOfficialDuplicateReplayAttachmentSafe(','\nfunction rOfficialTryDuplicateReplay'),
  cut('const rOfficialPreparedDeltaRows=new WeakSet();','\nfunction r836SemanticDatasetDigest'),
  cut('function r792ProtocolSpecs(','\nfunction r792ProtocolByIds'),
  cut('async function r774MergeResource(','\nconst r772ReadResource='),
  cut('async function cloudMerge(','\n\nconst R774_SYNC_RECEIPT_KEY'),
  'return {plan:r837BuildMergePlan,merge:cloudMerge,exact:rOfficialExactDeltaRows,classify:rOfficialClassifyTransportPair,sent};'
 ].join('\n'))();
 const raw={uid:'target',文號:'fixture-A',項次:'17',rev:1000,updatedAt:1000,deleted:false,主旨:'original',現行處理文號:'fixture-B',展延歷程:[{展延紀錄UID:'ext',統包申請文號:'fixture-B',統包申請文號URL:'https://example.invalid/fixture.pdf',rev:1000,updatedAt:1000,deleted:false}]};
 const projected=structuredClone(raw);
 for(const k of ['現行處理文號__url','現行處理文號_url','現行處理文號URL'])projected[k]=raw.展延歷程[0].統包申請文號URL;
 assert.equal(factory.classify(projected,raw,false),'projection');
 const view=factory.plan([projected],[raw],'fixture');assert.equal(view.rows.length,0);assert.equal(view.reasons.projection,1);assert.equal(factory.sent.length,0);
 const edit={...structuredClone(raw),主旨:'valid edit',rev:1001,updatedAt:1001},before=structuredClone(edit);
 assert.equal(factory.classify(edit,raw,true),'business');
 const plan=factory.plan([edit],[raw],'fixture');assert.equal(plan.rows.length,1);
 await factory.merge(plan.rows,['stable-v4'],{});
 assert.equal(factory.sent.length,1);assert.equal(factory.sent[0].mode,'merge');
 assert.deepEqual(factory.sent[0].spec.body.payload.db,[before]);
 assert.equal(factory.sent[0].spec.body.payload.db[0].項次,'17');
 assert.deepEqual(edit,before);
 const wrong=structuredClone(edit);wrong.展延歷程[0].統包申請文號URL='https://example.invalid/changed.pdf';
 assert.equal(factory.classify(wrong,raw,true),'attachment');
 assert.throws(()=>factory.plan([wrong],[raw],'fixture'),/OFFICIAL_ATTACHMENT_BASE_REQUIRED/);
 assert.throws(()=>factory.plan([edit,edit],[raw],'fixture'),/AMBIGUOUS/);
 assert.equal(factory.sent.length,1);
 const second={uid:'second',文號:'fixture-C',項次:'22',rev:1000,updatedAt:1000,deleted:false,主旨:'other'};
 assert.throws(()=>factory.plan([projected,{...second,主旨:'changed'}],[raw,second],'fixture'),/DELTA_SCOPE_UNCONFIRMED/);
});


test('detail full and startup dedupe preserve assigned item numbers, tombstones and original stored item display',()=>{
 const src=read('汐東收發文明細表.html'),cut=(a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i);assert.ok(i>=0&&j>i,a);return src.slice(i,j);};
 const {dedupe,finish,display}=Function('ensureRow','r858MigrateLegacyClearedPrimaryDocNo','logicalKey','r772ChooseIncoming','r773CompareRowsDeterministic',[
  cut('function dedupe(','\nconst R680_SENT_SUMMARY_CACHE_KEY'),
  cut('function r711FinishDedupeMap(','\nasync function r711NormalizeRowsBudgeted'),
  cut('function rOfficialItemText(','\nfunction rOfficialItemNumber('),
  cut('function r1046DetailMotherRowSeq(','\nfunction r710AppendRenderedRow'),
  'return {dedupe,finish:r711FinishDedupeMap,display:r1046DetailMotherRowSeq};'
 ].join('\n'))(r=>structuredClone(r),r=>r,r=>r.uid,(old,r)=>!old||r.rev>old.rev,(a,b)=>b.rev-a.rev);
 const old={uid:'a',項次:'17',rev:1,deleted:false},current={...old,rev:4},other={uid:'b',項次:'22',rev:3,deleted:false},tombstone={uid:'c',項次:'9',rev:2,deleted:true},blank={uid:'d',項次:'',rev:1,deleted:false};
 const source=[old,current,other,tombstone,blank],before=structuredClone(source);
 assert.deepEqual(dedupe(source,true),[current,other,tombstone,blank]);
 assert.deepEqual(finish(new Map([['a',current],['b',other],['c',tombstone],['d',blank]])),[current,other,tombstone,blank]);
 assert.deepEqual(source,before);
 assert.deepEqual(dedupe([other],true),[other]);
 assert.equal(display(other,0),'22');
 assert.equal(display(other,5),'22');
 assert.equal(display(blank,0),'');
 assert.equal(display(tombstone,0),'9');
 assert.equal(other.項次,'22');
});


test('both official document pages confirm newly allocated numbers from a fresh unique UID readback',()=>{
 for(const path of ['汐東收發文明細表.html','汐東收發文登錄表.html']){
  const src=read(path),start=src.indexOf('let rOfficialItemCapability=false;'),end=src.indexOf('async function cloudRead(',start);
  assert.ok(start>=0&&end>start);
  const {uids,assertAssignment}=Function(src.slice(start,end)+'\nreturn {uids:rOfficialNewItemUids,assertAssignment:rOfficialAssertItemAssignments};')();
  const existing={uid:'old',項次:'3',deleted:false},tombstone={uid:'history',項次:'4',deleted:true},fresh={uid:'new',項次:'',deleted:false};
  assert.deepEqual(uids([existing,fresh],[existing,tombstone]),['new']);
  assert.doesNotThrow(()=>assertAssignment([],null,false,'after'));
  assert.throws(()=>assertAssignment(['new'],null,false,'before'),/OFFICIAL_ITEM_ASSIGNMENT_UNCONFIRMED/);
  assert.doesNotThrow(()=>assertAssignment(['new'],null,true,'before'));
  const valid={...fresh,項次:'5'},remote=[existing,tombstone,valid],before=structuredClone(remote);
  assert.doesNotThrow(()=>assertAssignment(['new'],remote,true,'after'));
  assert.deepEqual(remote,before);
  for(const bad of [[],[fresh],[{...valid,項次:'0'}],[{...valid,項次:'3'},existing],[{...valid,項次:'4'},tombstone],[valid,valid],[{...valid,deleted:true}],[{...valid,uid:'other'}]])
   assert.throws(()=>assertAssignment(['new'],bad,true,'after'),/OFFICIAL_ITEM_ASSIGNMENT_UNCONFIRMED/);
  assert.throws(()=>assertAssignment(['new'],remote,false,'after'),/OFFICIAL_ITEM_ASSIGNMENT_UNCONFIRMED/);
  assert.match(src,/rOfficialItemCapability=out\.data\?\.officialDocumentItemNumbers===true/);
  assert.match(src,/rOfficialAssertItemAssignments\(newItemUids,null,rOfficialItemCapability,"before"\)[\s\S]*?await cloudMerge/);
  assert.match(src,/rOfficialAssertItemAssignments\(newItemUids,[^;]+rOfficialItemCapability,"after"\)/);
  assert.match(src,/data\["項次"\]="";const row=\{\.\.\.data,uid:uuid\(\)/);
 }
 const src=read('汐東收發文登錄表.html'),a=src.indexOf('function dedupe('),b=src.indexOf('\nfunction parseCloudRows',a);
 assert.ok(a>=0&&b>a);
 const dedupe=Function('r858MigrateLegacyClearedPrimaryDocNo','ensureRow','logicalKey','r858TimeMs','norm',src.slice(a,b)+'\nreturn dedupe;')(r=>r,r=>structuredClone(r),r=>r.uid,v=>Number(v||0),v=>String(v??''));
 const records=[{uid:'a',項次:'17',rev:3,updatedAt:3,deleted:false},{uid:'b',項次:'22',rev:2,updatedAt:2,deleted:false},{uid:'c',項次:'9',rev:1,updatedAt:1,deleted:true}];
 assert.deepEqual(dedupe(records),records);
 assert.match(src,/active\.forEach\(\(row,index\)=>\{const renderRow=\{\.\.\.row,"項次":rOfficialItemText\(row\)\}/);
 assert.doesNotMatch(src,/active\.forEach\(\(row,index\)=>\{row\["項次"\]=/);
});

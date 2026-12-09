'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const api=require('../tasun-material-dropbox.js');
const page=fs.readFileSync(require('node:path').join(__dirname,'../捷運汐止東湖線-材料查驗管控表.html'),'utf8');
const url='https://www.dropbox.com/scl/fi/example/test.pdf';
const folder='/材料';
function harness(){
 let role='write',owner='user',uploads=0,shares=0,shareFailure=false,uploadFailure=false,switchDuringShare=false;
 const target={value:'old attachment'},nodes={'#formOverlay.open':{},'#attachmentFileInput':{value:'',click(){this.clicked=true;}},'#recoverAttachPath':{value:folder+'/test.txt',dataset:{}},'#attachmentPathNote':{},'#attachmentDialog':{open:false,showModal(){this.open=true;},close(){this.open=false;}},'#attachmentStatus':{},'#attachmentFileSummary':{},'#attachmentFolderSummary':{},'#attachmentUploadSummary':{},'#attachmentRecoverySummary':{},'#attachmentBrowsePath':{},'#attachmentFolderDialog':{open:false,showModal(){this.open=true;},close(){this.open=false;}},'#attachmentFolders':{hidden:true},'#attachmentFolderSelect':{replaceChildren(){this.options=[];},appendChild(o){this.options.push(o);}}};
 const client={existingFile:async p=>({id:'id:existing',path_display:p}),folders:async p=>[{name:'子目錄',path:p+'/子目錄'}],upload:async(p,f)=>{uploads++;if(uploadFailure)throw Error('network');return {id:'id:test',path_display:p+'/'+f.name};},share:async()=>{shares++;if(shareFailure)throw Error('sharing');if(switchDuringShare)owner='other';return url;}};
 const ctx=vm.createContext({attachmentFlow:null,state:{formMode:'edit',formUid:'row-1'},getCurrent:()=>({name:owner,role}),canEdit:()=>role==='write'||role==='admin',qs:k=>nodes[k],formFieldElR570:()=>target,toast(){},window:{prompt:()=>'/QA/test.txt',confirm:()=>true,TasunMaterialDropbox:{DEFAULT_FOLDER:folder,MAX_BYTES:150000000,sessionManager:()=>({get:async(o,check)=>{assert.ok(check());return client;},clear(){}})}},document:{createElement:()=>({})}});
 const start=page.indexOf('    var attachmentSession=null;'),end=page.indexOf('    function scheduleSync(',start);
 assert.ok(start>=0&&end>start);vm.runInContext(page.slice(start,end),ctx);
 async function prepare(){ctx.startAttachmentSelection();assert.equal(nodes['#attachmentFileInput'].clicked,true);assert.equal(ctx.openDropboxDrive({target:{files:[{name:'test.pdf',size:20}]}}),true);assert.equal(await ctx.setupAttachmentFolder(),true);ctx.attachmentUseFolder();}
 return {ctx,target,nodes,prepare,counts:()=>[uploads,shares],role:v=>role=v,owner:v=>owner=v,shareFailure:v=>shareFailure=v,uploadFailure:v=>uploadFailure=v,switchDuringShare:v=>switchDuringShare=v};
}
test('explicit folder confirmation precedes upload and link fill',async()=>{
 const h=harness(),c=h.ctx;await h.prepare();
 assert.equal(h.target.value,'old attachment');assert.deepEqual(h.counts(),[0,0]);
 assert.equal(await c.confirmAttachmentLink(),true);assert.equal(h.target.value,url);assert.deepEqual(h.counts(),[1,1]);
});
test('share retry never uploads the same file twice',async()=>{
 const h=harness();await h.prepare();h.shareFailure(true);
 assert.equal(await h.ctx.confirmAttachmentLink(),false);assert.equal(h.target.value,'old attachment');
 h.shareFailure(false);assert.equal(await h.ctx.confirmAttachmentLink(),true);assert.deepEqual(h.counts(),[1,2]);
});
test('ambiguous network failure stops blind upload retries',async()=>{
 const h=harness();await h.prepare();h.uploadFailure(true);
 assert.equal(await h.ctx.confirmAttachmentLink(),false);assert.equal(await h.ctx.confirmAttachmentLink(),false);
 assert.deepEqual(h.counts(),[1,0]);assert.equal(h.target.value,'old attachment');
});
test('read role, row switch and identity switch cannot replace attachment',async()=>{
 const h=harness();await h.prepare();h.role('read');assert.equal(await h.ctx.confirmAttachmentLink(),false);
 h.role('write');h.ctx.state.formUid='other';assert.equal(await h.ctx.confirmAttachmentLink(),false);
 h.ctx.state.formUid='row-1';h.switchDuringShare(true);assert.equal(await h.ctx.confirmAttachmentLink(),false);assert.equal(h.target.value,'old attachment');
});
test('session reuse, expiry, account isolation and clear',async()=>{
 let count=0,disposals=0,valid=true;
 const manager=api.sessionManager(async check=>{count++;return {valid:()=>valid&&check(),dispose(){disposals++;}};});
 const first=await manager.get('a',()=>true);
 assert.equal(await manager.get('a',()=>true),first);assert.equal(count,1);
 valid=false;await manager.get('a',()=>true);assert.equal(count,2);
 valid=true;await manager.get('b',()=>true);assert.equal(count,3);
 manager.clear();assert.equal(disposals,3);
});
test('reject public links, lookalike hosts and unknown visibility',()=>{
 const restricted={link_permissions:{resolved_visibility:{'.tag':'team_only'}}};
 assert.equal(api.safeLink({...restricted,url}),url);
 assert.equal(api.safeLink({url,link_permissions:{resolved_visibility:{'.tag':'public'}}}),'');
 assert.equal(api.safeLink({url}),'');
 assert.equal(api.safeLink({...restricted,url:'https://www.dropbox.com.evil.example/scl/fi/x/y'}),'');
});
test('attachment UI hooks and no embedded folder sharing URL',()=>{
 for(const id of ['attachmentFileInput','confirmAttachBtn','setupAttachFolderBtn','attachmentFolderSelect','attachmentUseFolderBtn'])assert.ok(page.includes('id="'+id+'"'));
 assert.ok(page.includes('tasun-material-dropbox.js'));
 assert.ok(!page.includes('https://www.dropbox.com/scl/fo/'));
});


test('Dropbox modern audience accepts restricted member viewer but rejects conflicting and editor policies',()=>{
 const make=(permissions)=>({url,link_permissions:permissions});
 assert.equal(api.safeLink(make({effective_audience:{'.tag':'members'},link_access_level:{'.tag':'viewer'}})),url);
 assert.equal(api.safeLink(make({resolved_visibility:{'.tag':'shared_folder_only'}})),url);
 assert.equal(api.safeLink(make({effective_audience:{'.tag':'public_logged_in_only'},resolved_visibility:{'.tag':'team_only'}})),'');
 assert.equal(api.safeLink(make({effective_audience:{'.tag':'members'},resolved_visibility:{'.tag':'public'}})),'');
 assert.equal(api.safeLink(make({effective_audience:{'.tag':'members'},link_access_level:{'.tag':'editor'}})),'');
});
test('share requests existing-access-only no_one audience without deprecated visibility',async()=>{
 const previous=global.fetch;
 let body;
 global.fetch=async(endpoint,options)=>{assert.match(endpoint,/create_shared_link_with_settings$/);body=JSON.parse(options.body);return {ok:true,json:async()=>({url,link_permissions:{effective_audience:{'.tag':'members'},link_access_level:{'.tag':'viewer'}}})};};
 try{
  assert.equal(await api.client('mock-token',()=>true).share({id:'id:mock'}),url);
  assert.deepEqual(body.settings,{audience:{'.tag':'no_one'},access:{'.tag':'viewer'}});
 }finally{global.fetch=previous;}
});

test('recover existing file link without uploading any bytes',async()=>{
 const h=harness();assert.equal(await h.ctx.recoverAttachmentLink(),true);
 assert.equal(h.target.value,url);assert.deepEqual(h.counts(),[0,1]);
});
test('existing file recovery failure or read role preserves attachment',async()=>{
 const h=harness();h.shareFailure(true);assert.equal(await h.ctx.recoverAttachmentLink(),false);
 assert.equal(h.target.value,'old attachment');assert.deepEqual(h.counts(),[0,1]);
 h.role('read');assert.equal(await h.ctx.recoverAttachmentLink(),false);assert.deepEqual(h.counts(),[0,1]);
});
test('existing file metadata lookup uses metadata endpoint, rejects folder',async()=>{
 const previous=global.fetch;let type='file',calls=0;
 global.fetch=async(endpoint,options)=>{calls++;assert.match(endpoint,/files\/get_metadata$/);assert.deepEqual(JSON.parse(options.body),{path:'/QA/test.txt',include_deleted:false});return {ok:true,json:async()=>({'.tag':type,id:'id:existing',path_display:'/QA/test.txt'})};};
 try{const c=api.client('mock-token',()=>true);assert.equal((await c.existingFile('/QA/test.txt')).id,'id:existing');type='folder';await assert.rejects(c.existingFile('/QA/test.txt'));await assert.rejects(c.existingFile('/QA/../test.txt'));assert.equal(calls,2);}finally{global.fetch=previous;}
});

test('recovery uses inline path and direct click rather than native blocking dialogs',()=>{
 const start=page.indexOf('    async function recoverAttachmentLink()'),end=page.indexOf('    function retryAttachmentOpen()',start);
 assert.ok(start>=0&&end>start);
 const code=page.slice(start,end);
 assert.ok(code.includes('qs("#recoverAttachPath")'));
 assert.doesNotMatch(code,/window\.(prompt|confirm)\(/);
 assert.ok(page.includes('id="recoverAttachConfirmBtn"'));
 assert.ok(page.includes('if(b.id==="recoverAttachConfirmBtn"){ ev.preventDefault(); recoverAttachmentLink(); return; }'));
});
test('invalid inline recovery path does not request sharing or upload',async()=>{
 const h=harness();h.nodes['#recoverAttachPath'].value='invalid';
 assert.equal(await h.ctx.recoverAttachmentLink(),false);
 assert.deepEqual(h.counts(),[0,0]);assert.equal(h.target.value,'old attachment');
});


test('409 existing-link metadata recovers only matching restricted file',async()=>{
 const previous=global.fetch,calls=[];
 const link={id:'id:target',url,link_permissions:{effective_audience:{'.tag':'members'},link_access_level:{'.tag':'viewer'}}};
 global.fetch=async(endpoint,options)=>{calls.push([endpoint,JSON.parse(options.body)]);if(endpoint.endsWith('create_shared_link_with_settings'))return {ok:false,status:409,json:async()=>({error:{'.tag':'shared_link_already_exists',shared_link_already_exists:{metadata:link}}})};return {ok:true,json:async()=>({links:[],has_more:false})};};
 try{assert.equal(await api.client('mock-token',()=>true).share({id:'id:target',path_display:'/QA/test.txt'}),url);assert.equal(calls[0][1].path,'/QA/test.txt');assert.equal(calls.length,2);}finally{global.fetch=previous;}
});
test('409 list pagination rejects wrong file and public link then accepts exact restricted file',async()=>{
 const previous=global.fetch,calls=[];
 const link=(id,audience)=>({id,url,link_permissions:{effective_audience:{'.tag':audience},link_access_level:{'.tag':'viewer'}}});
 global.fetch=async(endpoint,options)=>{const arg=JSON.parse(options.body);calls.push(arg);if(endpoint.endsWith('create_shared_link_with_settings'))return {ok:false,status:409,json:async()=>({error:{'.tag':'shared_link_already_exists'}})};return {ok:true,json:async()=>arg.cursor?{links:[link('id:target','members')],has_more:false}:{links:[link('id:other','members'),link('id:target','public')],has_more:true,cursor:'mock-cursor'}};};
 try{assert.equal(await api.client('mock-token',()=>true).share({id:'id:target',path_display:'/QA/test.txt'}),url);assert.deepEqual(calls[2],{cursor:'mock-cursor'});}finally{global.fetch=previous;}
});
test('409 policy rejection preserves reason and candidate diagnostics without accepting public link',async()=>{
 const previous=global.fetch;
 global.fetch=async(endpoint)=>endpoint.endsWith('create_shared_link_with_settings')?{ok:false,status:409,json:async()=>({error:{'.tag':'access_denied'}})}:{ok:true,json:async()=>({links:[{id:'id:target',url,link_permissions:{effective_audience:{'.tag':'public'}}}],has_more:false})};
 try{await assert.rejects(api.client('mock-token',()=>true).share({id:'id:target',path_display:'/QA/test.txt'}),/reason=access_denied, candidates=1.*audience=public.*fileMatch=yes/);}finally{global.fetch=previous;}
});


test('approved B1 policy reuses an exact existing public viewer link without requesting public creation',async()=>{
 const previous=global.fetch,calls=[];
 const link={id:'id:target',url,link_permissions:{resolved_visibility:{'.tag':'public'},effective_audience:{'.tag':'public'},link_access_level:{'.tag':'viewer'}}};
 global.fetch=async(endpoint,options)=>{const arg=JSON.parse(options.body);calls.push([endpoint,arg]);if(endpoint.endsWith('create_shared_link_with_settings'))return {ok:false,status:409,json:async()=>({error:{'.tag':'shared_link_already_exists',shared_link_already_exists:{metadata:link}}})};assert.match(endpoint,/list_shared_links$/);return {ok:true,json:async()=>({links:[link],has_more:false})};};
 try{assert.equal(await api.client('mock-token',()=>true).share({id:'id:target',path_display:'/QA/test.txt'}),url);assert.deepEqual(calls[0][1].settings,{audience:{'.tag':'no_one'},access:{'.tag':'viewer'}});assert.equal(calls.length,2);}finally{global.fetch=previous;}
});
test('newly created public link is rejected even when returned by Dropbox',async()=>{
 const previous=global.fetch;
 global.fetch=async()=>({ok:true,json:async()=>({id:'id:target',url,link_permissions:{resolved_visibility:{'.tag':'public'},effective_audience:{'.tag':'public'},link_access_level:{'.tag':'viewer'}}})});
 try{await assert.rejects(api.client('mock-token',()=>true).share({id:'id:target'}),/未取得符合限制/);}finally{global.fetch=previous;}
});
test('existing public exception rejects mismatched identity, editor, missing access and non-existing conflict',async()=>{
 const previous=global.fetch;
 const base={id:'id:target',url,link_permissions:{resolved_visibility:{'.tag':'public'},effective_audience:{'.tag':'public'},link_access_level:{'.tag':'viewer'}}};
 let reason='shared_link_already_exists',candidate=base;
 global.fetch=async(endpoint)=>endpoint.endsWith('create_shared_link_with_settings')?{ok:false,status:409,json:async()=>({error:{'.tag':reason}})}:{ok:true,json:async()=>({links:[candidate],has_more:false})};
 try{const c=api.client('mock-token',()=>true),file={id:'id:target',path_display:'/QA/test.txt'};
 for(const bad of [{...base,id:'id:other',path_lower:'/qa/test.txt'},{...base,link_permissions:{...base.link_permissions,link_access_level:{'.tag':'editor'}}},{...base,link_permissions:{...base.link_permissions,link_access_level:undefined}},{...base,'.tag':'folder'}]){candidate=bad;await assert.rejects(c.share(file));}
 candidate=base;reason='access_denied';await assert.rejects(c.share(file));
 }finally{global.fetch=previous;}
});


test('new link uses no_one viewer and accepts existing-access-only response',async()=>{
 const previous=global.fetch,calls=[];
 global.fetch=async(endpoint,options)=>{calls.push(JSON.parse(options.body));assert.match(endpoint,/create_shared_link_with_settings$/);return {ok:true,json:async()=>({id:'id:target',url,link_permissions:{effective_audience:{'.tag':'no_one'},resolved_visibility:{'.tag':'no_one'},link_access_level:{'.tag':'viewer'}}})};};
 try{assert.equal(await api.client('mock-token',()=>true).share({id:'id:target',path_display:'/QA/test.pdf'}),url);assert.deepEqual(calls,[{path:'/QA/test.pdf',settings:{audience:{'.tag':'no_one'},access:{'.tag':'viewer'}}}]);}finally{global.fetch=previous;}
});
test('settings rejection reports subtype without any public creation or repeated upload',async()=>{
 const previous=global.fetch,calls=[];
 global.fetch=async(endpoint,options)=>{calls.push([endpoint,JSON.parse(options.body)]);return endpoint.endsWith('create_shared_link_with_settings')?{ok:false,status:409,json:async()=>({error:{'.tag':'settings_error',settings_error:{'.tag':'invalid_settings'}}})}:{ok:true,json:async()=>({links:[],has_more:false})};};
 try{await assert.rejects(api.client('mock-token',()=>true).share({id:'id:target',path_display:'/QA/test.pdf'}),/reason=settings_error, candidates=0, settings=invalid_settings/);assert.equal(calls.length,2);assert.equal(calls[0][1].settings.audience['.tag'],'no_one');assert.match(calls[1][0],/list_shared_links$/);}finally{global.fetch=previous;}
});
test('attachment workflow suffixes are visible without changing click targets',()=>{
 for(const [id,label] of [['openAttachBtn','附件上傳1'],['setupAttachFolderBtn','選擇資料夾2'],['attachmentEnterBtn','進入子目錄2-1'],['attachmentUseFolderBtn','使用目前目錄2-2'],['confirmAttachBtn','確認上傳3'],['recoverAttachBtn','取得既有檔案連結A1'],['recoverAttachConfirmBtn','確認取得既有檔案連結A2']])assert.ok(new RegExp('id="'+id+'"[^>]*>'+label+'</button>').test(page));
});


test('attachment UI separates required normal upload from optional existing-file recovery in order',()=>{
 const start=page.indexOf('id="attachmentUploadGroup"'),split=page.indexOf('id="attachmentRecoveryGroup"'),end=page.indexOf('id="attachmentStatus"',split);
 assert.ok(start>=0&&start<split&&split<end);
 const upload=page.slice(start,split),recovery=page.slice(split,end);
 const ordered=(html,ids)=>{let last=-1;for(const id of ids){const pos=html.indexOf('id="'+id+'"');assert.ok(pos>last,id+' out of order');last=pos;}};
 ordered(upload,['openAttachBtn','setupAttachFolderBtn','attachmentFolders','attachmentParentBtn','attachmentFolderSelect','attachmentEnterBtn','attachmentUseFolderBtn','confirmAttachBtn']);
 ordered(recovery,['recoverAttachBtn','recoverAttachPanel','recoverAttachPath','recoverAttachConfirmBtn']);
 assert.doesNotMatch(upload,/id="recoverAttach/);assert.doesNotMatch(recovery,/id="(?:openAttachBtn|confirmAttachBtn|setupAttachFolderBtn)"/);
 assert.match(recovery,/既有檔案連結補救（選擇性使用）/);assert.match(recovery,/id="recoverAttachPanel" hidden/);
 assert.match(recovery,/A2 成功後返回主表單並儲存，不必再按確認上傳3/);
 assert.match(upload,/必要｜/);assert.match(upload,/上一層（選擇性）/);
 assert.match(page,/\.form #attachmentFolders\[hidden\],\.form #recoverAttachPanel\[hidden\]/);
});


test('attachment dialog opens independently and cannot close while busy',()=>{
 const h=harness(),d=h.nodes['#attachmentDialog'];assert.equal(h.ctx.openAttachmentDialog(),true);assert.equal(d.open,true);
 h.ctx.attachmentFlow={busy:true};assert.equal(h.ctx.closeAttachmentDialog(),false);assert.equal(d.open,true);
 h.ctx.attachmentFlow.busy=false;assert.equal(h.ctx.closeAttachmentDialog(),true);assert.equal(d.open,false);
 h.role('read');assert.equal(h.ctx.openAttachmentDialog(),false);
});
test('planned path autofills and actual Dropbox autorename replaces only automatic text',async()=>{
 const h=harness(),input=h.nodes['#recoverAttachPath'];input.value='';await h.prepare();assert.equal(input.value,folder+'/test.pdf');
 assert.match(h.nodes['#attachmentPathNote'].textContent,/預計路徑/);assert.equal(await h.ctx.recoverAttachmentLink(),false);assert.deepEqual(h.counts(),[0,0]);
 h.ctx.attachmentAutoPath(folder+'/test (1).pdf',true);assert.equal(input.value,folder+'/test (1).pdf');assert.match(h.nodes['#attachmentPathNote'].textContent,/實際路徑/);
 input.value=folder+'/manual/other.pdf';h.ctx.attachmentAutoPath(folder+'/test (2).pdf',true);assert.equal(input.value,folder+'/manual/other.pdf');
});
test('actual upload path is filled even if link generation fails, without repeated upload',async()=>{
 const h=harness(),input=h.nodes['#recoverAttachPath'];input.value='';await h.prepare();h.shareFailure(true);
 assert.equal(await h.ctx.confirmAttachmentLink(),false);assert.equal(input.value,folder+'/test.pdf');assert.match(h.nodes['#attachmentPathNote'].textContent,/實際路徑/);assert.equal(h.target.value,'old attachment');h.shareFailure(false);assert.equal(await h.ctx.confirmAttachmentLink(),true);assert.deepEqual(h.counts(),[1,2]);
});
test('main attachment input and launcher precede native dialog, recovery path is editable',()=>{
 const launcher=page.indexOf('id="attachmentDialogOpenBtn"'),dialog=page.indexOf('<dialog id="attachmentDialog"'),upload=page.indexOf('id="attachmentUploadGroup"'),recovery=page.indexOf('id="attachmentRecoveryGroup"'),picker=page.indexOf('<dialog id="attachmentFolderDialog"',dialog),pickerClose=page.indexOf('</dialog>',picker),close=page.indexOf('</dialog>',pickerClose+9);
 assert.ok(launcher>=0&&launcher<dialog&&dialog<upload&&upload<picker&&picker<pickerClose&&pickerClose<recovery&&recovery<close);
 const path=page.match(/<input type="text" id="recoverAttachPath"[^>]*>/)[0];assert.doesNotMatch(path,/readonly|disabled/);
 assert.match(page,/d\.showModal\(\)/);
});

test('native modal keeps toast feedback visible in its top layer',()=>{assert.match(page,/d&&d\.open\?qs\("#attachmentDialogToast"\):qs\("#toast"\)/);assert.match(page,/id="attachmentDialogToast" role="status"/);});


test('Dropbox folder picker opens separately, displays current path and confirms only on explicit selection',async()=>{
 const h=harness(),c=h.ctx,p=h.nodes['#attachmentFolderDialog'];
 c.openDropboxDrive({target:{files:[{name:'file.pdf',size:20}]}});
 assert.match(h.nodes['#attachmentFileSummary'].textContent,/file.pdf/);
 assert.equal(await c.setupAttachmentFolder(),true);assert.equal(p.open,true);assert.equal(h.nodes['#attachmentBrowsePath'].textContent,folder);
 assert.equal(c.attachmentFlow.selected,false);assert.equal(await c.confirmAttachmentLink(),false);
 await c.browseAttachmentFolder(folder+'/子目錄');assert.equal(c.attachmentFlow.path,folder);
 c.attachmentUseFolder();assert.equal(p.open,false);assert.equal(c.attachmentFlow.path,folder+'/子目錄');
 assert.match(h.nodes['#attachmentFolderSummary'].textContent,/子目錄/);
 await c.setupAttachmentFolder();assert.equal(await c.browseAttachmentFolder(''),false);c.closeAttachmentFolderPicker();
 assert.equal(c.attachmentFlow.path,folder+'/子目錄');assert.equal(c.attachmentFlow.selected,true);assert.equal(p.open,false);
 assert.equal(await c.confirmAttachmentLink(),true);assert.match(h.nodes['#attachmentUploadSummary'].textContent,/上傳成功/);assert.deepEqual(h.counts(),[1,1]);
});
test('folder explorer and selected results remain under respective steps',()=>{
 assert.match(page,/<dialog id="attachmentFolderDialog"/);assert.match(page,/id="attachmentFolderSelect" size="7"/);
 for(const [button,summary] of [['openAttachBtn','attachmentFileSummary'],['setupAttachFolderBtn','attachmentFolderSummary'],['confirmAttachBtn','attachmentUploadSummary'],['recoverAttachConfirmBtn','attachmentRecoverySummary']]){const i=page.indexOf('id="'+button+'"'),j=page.indexOf('id="'+summary+'"');assert.ok(i>=0&&j>i&&j-i<500);}
});

test('B3 frontend blocks parent/sibling and recovery outside root',async()=>{const h=harness();await h.prepare();assert.equal(await h.ctx.browseAttachmentFolder(folder+'-outside'),false);assert.equal(await h.ctx.browseAttachmentFolder(folder+'/../other'),false);h.nodes['#recoverAttachPath'].value='/outside/file.pdf';assert.equal(await h.ctx.recoverAttachmentLink(),false);assert.deepEqual(h.counts(),[0,0]);assert.equal(await h.ctx.attachmentCreateFolder(),false);});

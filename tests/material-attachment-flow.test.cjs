'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const page=fs.readFileSync(require('node:path').join(__dirname,'../捷運汐止東湖線-材料查驗管控表.html'),'utf8');
function harness(){
 const folder='https://www.dropbox.com/scl/fo/example/folder?rlkey=test';
 const file='https://www.dropbox.com/scl/fi/example/test.pdf?rlkey=test';
 const target={value:'old attachment'},store=new Map(),nodes={'#formOverlay.open':{},'#attachmentFileInput':{value:'',click(){this.clicked=true;}},'#attachmentFlowHint':{appendChild(){}}};
 let role=true, admin=false, owner='user',clipboard=file,opened=[],promptValue=folder,confirmed=true;
 const ctx=vm.createContext({URL,Uint8Array,btoa:s=>Buffer.from(s,"binary").toString("base64"),ATTACH_DRIVE_SETTING_KEY:'setting',ATTACH_DRIVE_TAB_NAME:'tab',attachmentFlow:null,state:{formMode:'edit',formUid:'row-1'},getCurrent:()=>({name:owner}),canEdit:()=>role,isAdmin:()=>admin,qs:k=>nodes[k],formFieldElR570:()=>target,toast(){},sessionStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},navigator:{clipboard:{readText:async()=>clipboard}},window:{prompt:()=>promptValue,confirm:()=>confirmed,open:(url)=>{opened.push(url);return {focus(){}};}},document:{createElement:()=>({})}});
 const start=page.indexOf('    function dropboxAttachmentUrl('),end=page.indexOf('    function scheduleSync(',start);
 assert.ok(start>=0&&end>start);vm.runInContext(page.slice(start,end),ctx);
 return {ctx,target,folder,file,opened,nodes,role:v=>role=v,admin:v=>admin=v,owner:v=>owner=v,clipboard:v=>clipboard=v,prompt:v=>promptValue=v,confirm:v=>confirmed=v};
}
test('attachment workflow keeps folder configuration session scoped and fills only confirmed file URL',async()=>{
 const h=harness(),c=h.ctx;
 c.startAttachmentSelection();assert.equal(h.nodes['#attachmentFileInput'].clicked,true);
 assert.equal(c.configuredAttachmentFolder(),h.folder);
 assert.equal(c.openDropboxDrive({target:{files:[{name:'test.pdf'}]}}),true);
 assert.deepEqual(h.opened,[h.folder]);
 assert.equal(await c.confirmAttachmentLink(),true);assert.equal(h.target.value,h.file);
 h.owner('another');assert.equal(c.configuredAttachmentFolder(),'');
});
test('reject folder and unsafe URLs; preserve old link on cancellation or account/row switch',async()=>{
 const h=harness(),c=h.ctx;
 assert.equal(c.dropboxAttachmentUrl(h.folder,'file'),'');
 assert.equal(c.dropboxAttachmentUrl('https://www.dropbox.com.evil.example/scl/fi/a/b','file'),'');
 assert.equal(c.dropboxAttachmentUrl('http://www.dropbox.com/scl/fi/a/b','file'),'');
 c.startAttachmentSelection();c.openDropboxDrive({target:{files:[{name:'test.pdf'}]}});
 h.clipboard(h.folder);h.prompt(h.folder);assert.equal(await c.confirmAttachmentLink(),false);assert.equal(h.target.value,'old attachment');
 h.clipboard(h.file);h.confirm(false);assert.equal(await c.confirmAttachmentLink(),false);assert.equal(h.target.value,'old attachment');
 h.confirm(true);c.state.formUid='other';assert.equal(await c.confirmAttachmentLink(),false);assert.equal(h.target.value,'old attachment');
});
test('clipboard denial has manual fallback; read role cannot start or confirm',async()=>{
 const h=harness(),c=h.ctx;c.startAttachmentSelection();c.openDropboxDrive({target:{files:[{name:'test.pdf'}]}});
 c.navigator.clipboard.readText=async()=>{throw Error('denied');};h.prompt(h.file);
 assert.equal(await c.confirmAttachmentLink(),true);assert.equal(h.target.value,h.file);
 h.role(false);assert.equal(c.setupAttachmentFolder(),'');assert.equal(await c.confirmAttachmentLink(),false);
});
test('attachment UI hooks are present and config never embeds a shared folder URL',()=>{
 assert.match(page,/data-menu="attachment">附件上傳/);
 assert.match(page,/id="attachmentFileInput" hidden/);
 assert.match(page,/id="confirmAttachBtn">確認/);
 assert.match(page,/id="setupAttachFolderBtn"/);
 assert.match(page,/navigator\.clipboard\.readText\(\)/);
 assert.match(page,/sessionStorage\.setItem\(attachmentFolderKey\(\),url\)/);
 assert.doesNotMatch(page,/https:\/\/www\.dropbox\.com\/scl\/fo\//);
});

test('candidate verification is disabled by default and legacy flow makes no candidate request',async()=>{
 const h=harness(),c=h.ctx;let calls=0;c.apiPost=async()=>{calls++;throw Error('unexpected');};
 assert.equal(c.materialAttachmentCandidateEnabled(),false);
 c.startAttachmentSelection();c.openDropboxDrive({target:{files:[{name:'test.pdf'}]}});
 assert.equal(await c.confirmAttachmentLink(),true);assert.equal(calls,0);assert.equal(h.target.value,h.file);
});
test('candidate verifies server response before replacing attachment and never falls back on denial',async()=>{
 const h=harness(),c=h.ctx;c.materialAttachmentCandidateEnabled=()=>true;
 c.startAttachmentSelection();c.openDropboxDrive({target:{files:[{name:'test.pdf'}]}});
 for(const result of [{ok:false,error:'ATTACHMENT_DISABLED'},{ok:true,url:h.file,audience:'public',folder:'/example'},{ok:true,url:h.file+'x',audience:'no_one',folder:'/example'},{ok:true,url:h.file,audience:'no_one'}]){
  c.apiPost=async()=>result;assert.equal(await c.confirmAttachmentLink(),false);assert.equal(h.target.value,'old attachment');
 }
 c.apiPost=async(path,body)=>{assert.equal(path,'/api/tasun/material/attachment/verify');assert.equal(body.name,'test.pdf');assert.equal(body.url,h.file);assert.equal(body.uid,'row-1');assert.equal(Object.keys(body).length,3);return {ok:true,url:h.file,audience:'no_one',folder:'/example'};};
 assert.equal(await c.confirmAttachmentLink(),true);assert.equal(h.target.value,h.file);
});
test('candidate rejects stale account, row and edited field during asynchronous verification',async()=>{
 for(const change of [h=>h.owner('other'),h=>{h.ctx.state.formUid='other';},h=>{h.target.value='edited';},h=>h.role(false)]){
  const h=harness(),c=h.ctx;c.materialAttachmentCandidateEnabled=()=>true;
  c.startAttachmentSelection();c.openDropboxDrive({target:{files:[{name:'test.pdf'}]}});
  c.apiPost=async()=>{change(h);return {ok:true,url:h.file,audience:'no_one',folder:'/example'};};
  assert.equal(await c.confirmAttachmentLink(),false);assert.notEqual(h.target.value,h.file);
 }
});
test('candidate prevents duplicate verification while request is pending',async()=>{
 const h=harness(),c=h.ctx;c.materialAttachmentCandidateEnabled=()=>true;
 c.startAttachmentSelection();c.openDropboxDrive({target:{files:[{name:'test.pdf'}]}});
 let resolve,started,calls=0;const ready=new Promise(r=>started=r);
 c.apiPost=()=>{calls++;started();return new Promise(r=>resolve=r);};
 const first=c.confirmAttachmentLink();await ready;
 assert.equal(await c.confirmAttachmentLink(),false);assert.equal(calls,1);
 resolve({ok:true,url:h.file,audience:'no_one',folder:'/example'});
 assert.equal(await first,true);
});

test('directory candidate is dormant and when enabled uses server root, uploads once, verifies before refill',async()=>{
 const h=harness(),c=h.ctx;assert.equal(c.materialAttachmentDirectoryCandidateEnabled(),false);
 c.materialAttachmentDirectoryCandidateEnabled=()=>true;
 const root='/example/material',calls=[];h.prompt('0');
 c.apiPost=async(path,body)=>{
  calls.push(path);
  if(path.endsWith('/folders')){assert.equal(body.uid,'row-1');assert.equal(Object.keys(body).length,1);return {ok:true,path:root,root,folders:[],maxBytes:100};}
  if(path.endsWith('/upload')){assert.equal(body.folder,root);assert.equal(body.base64,'QUI=');return {ok:true,url:h.file,audience:'no_one',folder:root};}
  assert.equal(body.folder,root);return {ok:true,url:h.file,audience:'no_one',folder:root};
 };
 c.startAttachmentSelection();assert.equal(c.configuredAttachmentFolder(),'');
 assert.equal(await c.openDropboxDrive({target:{files:[{name:'test.pdf',size:2,arrayBuffer:async()=>Uint8Array.from([65,66]).buffer}]}}),true);
 assert.equal(h.target.value,'old attachment');assert.deepEqual(h.opened,[]);
 assert.equal(await c.confirmAttachmentLink(),true);assert.equal(h.target.value,h.file);
 assert.deepEqual(calls.map(x=>x.split('/').pop()),['folders','upload','verify']);
});
test('directory candidate denies invalid folder response, excessive size and uncertain upload without fallback',async()=>{
 for(const mode of ['wrong-root','size','upload-failure']){
  const h=harness(),c=h.ctx;c.materialAttachmentDirectoryCandidateEnabled=()=>true;h.prompt('0');
  let uploads=0;
  c.apiPost=async(path)=>{
   if(path.endsWith('/folders'))return {ok:true,root:'/example',path:mode==='wrong-root'?'/other':'/example',folders:[],maxBytes:mode==='size'?1:10};
   if(path.endsWith('/status'))return {ok:true,fileState:'absent'};
   uploads++;return {ok:false};
  };
  assert.equal(await c.openDropboxDrive({target:{files:[{name:'test.pdf',size:2,arrayBuffer:async()=>Uint8Array.from([65,66]).buffer}]}}),false);
  assert.equal(await c.confirmAttachmentLink(),false);assert.equal(h.target.value,'old attachment');assert.deepEqual(h.opened,[]);
  assert.equal(uploads,mode==='upload-failure'?1:0);
 }
});

test('candidate save guard preserves existing links and blocks unverified changed links',async()=>{
 const h=harness(),c=h.ctx;c.state.formInitial=JSON.stringify({'附件':'old attachment'});
 assert.equal(c.materialAttachmentSaveAllowed(h.file),true);
 c.materialAttachmentCandidateEnabled=()=>true;
 assert.equal(c.materialAttachmentSaveAllowed('old attachment'),true);
 assert.equal(c.materialAttachmentSaveAllowed(''),true);
 assert.equal(c.materialAttachmentSaveAllowed(h.file),false);
 c.startAttachmentSelection();c.openDropboxDrive({target:{files:[{name:'test.pdf'}]}});
 c.apiPost=async()=>({ok:true,url:h.file,audience:'no_one',folder:'/example'});
 assert.equal(await c.confirmAttachmentLink(),true);
 assert.equal(c.materialAttachmentSaveAllowed(h.file),true);
 assert.equal(c.materialAttachmentSaveAllowed(h.file+'x'),false);
 h.owner('other');assert.equal(c.materialAttachmentSaveAllowed(h.file),false);
 h.owner('user');c.state.formUid='other';assert.equal(c.materialAttachmentSaveAllowed(h.file),false);
});
test('candidate save guard blocks pending requests and form lifecycle clears proof',()=>{
 const h=harness(),c=h.ctx;c.materialAttachmentDirectoryCandidateEnabled=()=>true;
 c.state.formInitial=JSON.stringify({'附件':'old attachment'});
 for(const pending of [{uploadBusy:true},{candidateVerifyBusy:true}]){
  c.attachmentFlow=pending;assert.equal(c.materialAttachmentSaveAllowed('old attachment'),false);
 }
 assert.match(page,/function closeOverlay\(id\)\{ if\(id==="#formOverlay"\)\{attachmentFlow=null;materialAttachmentVerified=null;/);
 assert.match(page,/attachmentFlow=null;materialAttachmentVerified=null;materialCapabilityGrant=null;\s*state.formMode=row/);
 assert.match(page,/if\(!materialAttachmentSaveAllowed\(data\["附件"\]\)\)/);
});

test('explicit attachment opt-in waits for server capability and never falls back after denial',async()=>{
 const h=harness(),c=h.ctx;
 c.window.__TASUN_MATERIAL_ATTACHMENT_ENABLED__=true;
 c.apiPost=async()=>({ok:false,error:'ATTACHMENT_DISABLED'});
 c.startAttachmentSelection();assert.equal(h.nodes['#attachmentFileInput'].clicked,undefined);
 assert.equal(await c.refreshMaterialCapability(),false);
 assert.equal(c.materialAttachmentSaveAllowed(h.file),false);
 assert.equal(c.openDropboxDrive({target:{files:[{name:'test.pdf'}]}}),false);
 assert.deepEqual(h.opened,[]);
});
test('attachment capability binds confirmed grant to active actor, row and form',async()=>{
 const h=harness(),c=h.ctx;c.window.__TASUN_MATERIAL_ATTACHMENT_ENABLED__=true;
 c.apiPost=async(path,body)=>{assert.equal(path,'/api/tasun/material/attachment/capability');return {ok:true,enabled:true,user:'user',uid:body.uid};};
 assert.equal(await c.refreshMaterialCapability(),true);
 assert.equal(c.materialAttachmentDirectoryCandidateEnabled(),true);
 c.startAttachmentSelection();assert.equal(h.nodes['#attachmentFileInput'].clicked,true);
 h.owner('other');assert.equal(c.materialAttachmentDirectoryCandidateEnabled(),false);
 h.owner('user');c.state.formUid='other';assert.equal(c.materialAttachmentDirectoryCandidateEnabled(),false);
});

test('candidate opt-in does not block unchanged attachment or empty new form while grant is unavailable',()=>{
 const h=harness(),c=h.ctx;c.window.__TASUN_MATERIAL_ATTACHMENT_ENABLED__=true;
 c.state.formInitial=JSON.stringify({'附件':'old attachment'});
 assert.equal(c.materialAttachmentSaveAllowed('old attachment'),true);
 assert.equal(c.materialAttachmentSaveAllowed(h.file),false);
 c.state.formMode='add';c.state.formUid='';c.state.formInitial='{}';
 assert.equal(c.materialAttachmentSaveAllowed(''),true);
 assert.equal(c.materialAttachmentSaveAllowed(h.file),false);
});

test('attachment dialog has all numbered steps in one form and real UI uses the dialog',()=>{
 const start=page.indexOf('<dialog id="attachmentUploadDialog"'),end=page.indexOf('</dialog>',start),html=page.slice(start,end);
 let cursor=0;for(const label of ['開啟本端檔案 1','開啟 Dropbox 2','上傳附件 3','確認附件 4']){const i=html.indexOf(label);assert.ok(i>cursor,label);cursor=i;}
 assert.match(page,/id="formSaveBtn" type="button">儲存 5/);
 assert.match(page,/if\(b.id==="openAttachBtn"\)\{ ev.preventDefault\(\); openAttachmentWizard\(\)/);
 assert.match(page,/if\(attachmentWizard\)attachmentWizardFile\(ev\)/);
});
function wizardHarness(){
 const h=harness(),c=h.ctx;
 for(const id of ['attachStep1','attachStep2','attachStep3','attachStep4','attachWizardCancel','attachFolderUrl','attachLegacyFolder','attachSelectedName','attachFileLink','attachServerDirectory','attachManualLink','attachCurrentPath','attachFolderChoice','attachWizardStatus','attachFolderActions','attachCreateFolderControls','attachDeleteFolderCheckBtn','attachNewFolderName','attachNewFolderBtn','attachRefreshFolderBtn'])h.nodes['#'+id]={value:'',textContent:'',replaceChildren(){this.children=[];this.value='0';},appendChild(o){this.children.push(o);}};
 h.nodes['#attachmentUploadDialog']={open:false,showModal(){this.open=true;},close(){this.open=false;}};
 c.materialCandidateJournalRead=()=>null;
 return h;
}
test('dialog legacy sequence selects file without automatic external open, then explicit open and confirm',async()=>{
 const h=wizardHarness(),c=h.ctx;
 assert.equal(c.openAttachmentWizard(),true);assert.equal(c.attachmentWizardPick(),true);
 assert.equal(c.attachmentWizardFile({target:{files:[{name:'test.pdf'}]}}),true);assert.deepEqual(h.opened,[]);
 h.nodes['#attachFolderUrl'].value=h.folder;
 assert.equal(c.attachmentWizardOpenDropbox(),true);assert.deepEqual(h.opened,[h.folder]);
 h.nodes['#attachFileLink'].value=h.file;
 assert.equal(await c.attachmentWizardConfirm(),true);assert.equal(h.target.value,h.file);
 assert.equal(h.nodes['#attachmentUploadDialog'].open,false);
});
test('dialog candidate uses explicit folder choice, no native prompts or automatic upload, and verifies before refill',async()=>{
 const h=wizardHarness(),c=h.ctx,root='/fixture/material',calls=[];
 c.window.__TASUN_MATERIAL_ATTACHMENT_ENABLED__=true;
 c.window.prompt=()=>{throw Error('unexpected prompt');};c.window.confirm=()=>{throw Error('unexpected confirm');};
 c.apiPost=async(path,body)=>{
  calls.push(path.split('/').pop());
  if(path.endsWith('/capability'))return {ok:true,enabled:true,user:'user',uid:body.uid};
  if(path.endsWith('/folders'))return {ok:true,path:root,root,folders:[],maxBytes:100};
  assert.equal(body.folder,root);return {ok:true,url:h.file,audience:'no_one',folder:root};
 };
 await c.refreshMaterialCapability();assert.equal(c.openAttachmentWizard(),true);
 c.attachmentWizardFile({target:{files:[{name:'test.pdf',size:2,arrayBuffer:async()=>Uint8Array.from([65,66]).buffer}]}});
 assert.deepEqual(calls,['capability']);assert.equal(h.nodes['#attachLegacyFolder'].hidden,true);assert.equal(c.attachmentWizardChoose(),false);
 assert.equal(c.attachmentWizardOpenDropbox(),true);
 await new Promise(r=>setImmediate(r));assert.deepEqual(calls,['capability','folders']);assert.equal(h.target.value,'old attachment');
 assert.equal(c.attachmentWizardChoose(),true);await new Promise(r=>setImmediate(r));
 assert.deepEqual(calls,['capability','folders','upload']);assert.equal(h.target.value,'old attachment');
 assert.equal(await c.attachmentWizardConfirm(),true);assert.equal(h.target.value,h.file);
 assert.deepEqual(calls,['capability','folders','upload','verify']);
});
test('dialog rejects account switch and cancel during directory selection makes no upload',async()=>{
 const h=wizardHarness(),c=h.ctx,root='/fixture/material',calls=[];
 c.window.__TASUN_MATERIAL_ATTACHMENT_ENABLED__=true;
 c.apiPost=async(path,body)=>{calls.push(path.split('/').pop());return path.endsWith('/capability')?{ok:true,enabled:true,user:'user',uid:body.uid}:{ok:true,path:root,root,folders:[],maxBytes:100};};
 await c.refreshMaterialCapability();c.openAttachmentWizard();c.attachmentWizardFile({target:{files:[{name:'test.pdf',size:2}]}});
 assert.equal(c.attachmentWizardOpenDropbox(),true);
 await new Promise(r=>setImmediate(r));h.owner('other');assert.equal(c.attachmentWizardChoose(),false);assert.equal(c.closeAttachmentWizard(false),true);
 await new Promise(r=>setImmediate(r));assert.deepEqual(calls,['capability','folders']);assert.equal(h.target.value,'old attachment');
});

test('step 2 browses authorized folders and parent; step 3 alone uploads to selected child',async()=>{
 const h=wizardHarness(),c=h.ctx,root='/fixture/material',child=root+'/sub',calls=[];
 c.window.__TASUN_MATERIAL_ATTACHMENT_ENABLED__=true;
 c.apiPost=async(path,body)=>{
  calls.push({op:path.split('/').pop(),path:body.path,folder:body.folder});
  if(path.endsWith('/capability'))return {ok:true,enabled:true,user:'user',uid:body.uid};
  if(path.endsWith('/folders')){const at=body.path||root;return {ok:true,path:at,root,folders:at===root?[{path:child}]:[],maxBytes:100};}
  return {ok:true,url:h.file,audience:'no_one',folder:child};
 };
 await c.refreshMaterialCapability();c.openAttachmentWizard();
 c.attachmentWizardFile({target:{files:[{name:'test.pdf',size:2,arrayBuffer:async()=>Uint8Array.from([65,66]).buffer}]}});
 assert.equal(c.attachmentWizardOpenDropbox(),true);await new Promise(r=>setImmediate(r));
 const sel=h.nodes['#attachFolderChoice'];sel.value='1';
 assert.equal(c.attachmentWizardChoose(),false);assert.equal(c.attachmentWizardNavigate(),true);await new Promise(r=>setImmediate(r));
 assert.equal(h.nodes['#attachCurrentPath'].textContent,child);
 sel.value='parent';assert.equal(c.attachmentWizardNavigate(),true);await new Promise(r=>setImmediate(r));
 assert.equal(h.nodes['#attachCurrentPath'].textContent,root);
 sel.value='1';assert.equal(c.attachmentWizardNavigate(),true);await new Promise(r=>setImmediate(r));
 assert.equal(calls.filter(x=>x.op==='upload').length,0);assert.deepEqual(h.opened,[]);
 assert.equal(c.attachmentWizardChoose(),true);await new Promise(r=>setImmediate(r));
 assert.equal(calls.filter(x=>x.op==='upload').length,1);assert.equal(calls.at(-1).folder,child);
 assert.equal(await c.attachmentWizardConfirm(),true);
});

test('candidate wizard shows only current step, keeps filename and streams 50 MiB with row UID',async()=>{
 const h=wizardHarness(),c=h.ctx,root='/fixture/material',calls=[];
 c.window.__TASUN_MATERIAL_ATTACHMENT_ENABLED__=true;
 const file={name:'fixture.pdf',size:52428800,arrayBuffer:async()=>{throw Error('must not buffer');}};
 c.apiPost=async(path,body,raw)=>{
  calls.push(path.split('/').pop());assert.equal(body.uid,'row-1');
  if(path.endsWith('/capability'))return {ok:true,enabled:true,user:'user',uid:body.uid};
  if(path.endsWith('/folders'))return {ok:true,path:root,root,folders:[],maxBytes:52428800};
  if(path.endsWith('/upload')){assert.equal(raw,file);assert.equal(body.size,52428800);assert.equal(body.base64,undefined);}
  return {ok:true,url:h.file,audience:'no_one',folder:root};
 };
 await c.refreshMaterialCapability();c.openAttachmentWizard();
 assert.equal(h.nodes['#attachStep1'].hidden,false);assert.equal(h.nodes['#attachStep2'].hidden,true);
 c.attachmentWizardFile({target:{files:[file]}});
 assert.match(h.nodes['#attachSelectedName'].textContent,/fixture.pdf/);assert.match(h.nodes['#attachSelectedName'].textContent,/50.00 MiB/);
 assert.equal(h.nodes['#attachStep1'].hidden,true);assert.equal(h.nodes['#attachStep2'].hidden,false);assert.equal(h.nodes['#attachStep4'].hidden,true);
 c.attachmentWizardOpenDropbox();await new Promise(r=>setImmediate(r));
 assert.equal(h.nodes['#attachStep3'].hidden,false);assert.equal(h.nodes['#attachStep4'].hidden,true);
 c.attachmentWizardChoose();await new Promise(r=>setImmediate(r));
 assert.equal(h.nodes['#attachStep3'].hidden,true);assert.equal(h.nodes['#attachStep4'].hidden,false);
 assert.equal(await c.attachmentWizardConfirm(),true);assert.equal(h.target.value,h.file);
 assert.deepEqual(calls,['capability','folders','upload','verify']);
});

test('server attachment policy supersedes legacy client flag and is scoped to the active account',async()=>{
 const h=harness(),c=h.ctx;c.state.booted=true;
 assert.equal(c.materialAttachmentPolicyPending(),true);
 c.startAttachmentSelection();assert.equal(h.nodes['#attachmentFileInput'].clicked,undefined);
 c.state.formInitial=JSON.stringify({'附件':'old attachment'});
 assert.equal(c.materialAttachmentSaveAllowed('old attachment'),true);
 assert.equal(c.materialAttachmentSaveAllowed(h.file),false);
 c.state.materialAttachmentPolicy={owner:'user',enabled:true};
 assert.equal(c.materialCandidateRequested(),true);assert.equal(c.materialAttachmentPolicyPending(),false);
 c.apiPost=async(_p,b)=>({ok:true,enabled:true,user:'user',uid:b.uid});
 assert.equal(await c.refreshMaterialCapability(),true);
 c.window.__TASUN_MATERIAL_ATTACHMENT_ENABLED__=true;
 c.state.materialAttachmentPolicy={owner:'user',enabled:false};
 assert.equal(c.materialCandidateRequested(),false);assert.equal(c.materialAttachmentDirectoryCandidateEnabled(),false);
 h.owner('other');assert.equal(c.materialAttachmentPolicyPending(),true);
});


test('folder creation controls require authoritative capability for both editors; Write can refresh, browse and upload',async()=>{
 for(const [admin,grant] of [[false,false],[false,true],[true,false],[true,true]]){
  const h=wizardHarness(),c=h.ctx,root='/fixture/material',child=root+'/sub',calls=[];
  h.admin(admin);c.window.__TASUN_MATERIAL_ATTACHMENT_ENABLED__=true;
  c.apiPost=async(path,body)=>{
   const op=path.split('/').pop();calls.push(op);
   if(op==='capability')return {ok:true,enabled:true,user:'user',uid:body.uid,canCreateFolder:grant};
   if(op==='folders'){const at=body.path||root;return {ok:true,path:at,root,folders:at===root?[{path:child}]:[],maxBytes:100};}
   if(op==='create-folder'){assert.equal(grant,true);assert.equal(body.name,'new');return {ok:true,path:root+'/new'};}
   return {ok:true,url:h.file,audience:'no_one',folder:child};
  };
  await c.refreshMaterialCapability();c.openAttachmentWizard();
  c.attachmentWizardFile({target:{files:[{name:'test.pdf',size:2,arrayBuffer:async()=>Uint8Array.from([65,66]).buffer}]}});
  assert.equal(c.attachmentWizardOpenDropbox(),true);await new Promise(r=>setImmediate(r));
  assert.equal(h.nodes['#attachCreateFolderControls'].hidden,!(grant));
  assert.equal(h.nodes['#attachNewFolderBtn'].disabled,!(grant));
  assert.equal(h.nodes['#attachFolderActions'].hidden,false);
  h.nodes['#attachNewFolderName'].value='new';
  if(grant){
   assert.equal(c.attachmentWizardDeleteCheck(),false); // root cannot be checked
   assert.equal(calls.includes('create-folder'),false);
   assert.equal(c.attachmentWizardFolderAction(true),true);await new Promise(r=>setImmediate(r));
   assert.equal(calls.filter(x=>x==='create-folder').length,1);
   assert.equal(h.nodes['#attachCurrentPath'].textContent,root+'/new');
   c.closeAttachmentWizard(false);await new Promise(r=>setImmediate(r));
  }else{
   assert.equal(c.attachmentWizardFolderAction(true),false);
   assert.equal(calls.includes('create-folder'),false);
   assert.equal(c.attachmentWizardFolderAction(false),true);await new Promise(r=>setImmediate(r));
   h.nodes['#attachFolderChoice'].value='1';assert.equal(c.attachmentWizardNavigate(),true);await new Promise(r=>setImmediate(r));
   assert.equal(c.attachmentWizardChoose(),true);await new Promise(r=>setImmediate(r));
   assert.equal(await c.attachmentWizardConfirm(),true);
   assert.equal(calls.filter(x=>x==='upload').length,1);
   assert.equal(calls.includes('create-folder'),false);
  }
 }
});


test('Admin alone sees deletion safety check inside a child; no deletion request',async()=>{
 for(const admin of [true,false]){
  const h=wizardHarness(),c=h.ctx,root='/fixture/material',child=root+'/sub',calls=[];
  h.admin(admin);c.window.__TASUN_MATERIAL_ATTACHMENT_ENABLED__=true;
  c.apiPost=async(path,body)=>{
   const op=path.split('/').pop();calls.push(op);
   if(op==='capability')return {ok:true,enabled:true,user:'user',uid:body.uid,canCreateFolder:true,canCheckFolderDeletion:admin};
   if(op==='folders'){const at=body.path||root;return {ok:true,path:at,root,folders:at===root?[{path:child}]:[],maxBytes:100};}
   assert.equal(op,'delete-folder-check');assert.equal(body.path,child);return {ok:true,empty:true,deletionEnabled:false};
  };
  await c.refreshMaterialCapability();c.openAttachmentWizard();
  assert.equal(c.attachmentWizardFile({target:{files:[{name:'test.pdf',size:2}]}}),true);
  c.attachmentWizardOpenDropbox();await new Promise(r=>setImmediate(r));
  assert.equal(h.nodes['#attachDeleteFolderCheckBtn'].hidden,true);
  h.nodes['#attachFolderChoice'].value='1';c.attachmentWizardNavigate();await new Promise(r=>setImmediate(r));
  assert.equal(h.nodes['#attachDeleteFolderCheckBtn'].hidden,!admin);
  assert.equal(c.attachmentWizardDeleteCheck(),admin);await new Promise(r=>setImmediate(r));
  assert.equal(calls.includes('delete-folder-check'),admin);
  assert.equal(calls.includes('delete-folder'),false);
  if(admin)assert.match(h.nodes['#attachWizardStatus'].textContent,/尚未啟用實際刪除/);
  c.closeAttachmentWizard(false);await new Promise(r=>setImmediate(r));
 }
});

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
 let role=true, owner='user',clipboard=file,opened=[],promptValue=folder,confirmed=true;
 const ctx=vm.createContext({URL,ATTACH_DRIVE_SETTING_KEY:'setting',ATTACH_DRIVE_TAB_NAME:'tab',attachmentFlow:null,state:{formMode:'edit',formUid:'row-1'},getCurrent:()=>({name:owner}),canEdit:()=>role,qs:k=>nodes[k],formFieldElR570:()=>target,toast(){},sessionStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},navigator:{clipboard:{readText:async()=>clipboard}},window:{prompt:()=>promptValue,confirm:()=>confirmed,open:(url)=>{opened.push(url);return {focus(){}};}},document:{createElement:()=>({})}});
 const start=page.indexOf('    function dropboxAttachmentUrl('),end=page.indexOf('    function scheduleSync(',start);
 assert.ok(start>=0&&end>start);vm.runInContext(page.slice(start,end),ctx);
 return {ctx,target,folder,file,opened,nodes,role:v=>role=v,owner:v=>owner=v,clipboard:v=>clipboard=v,prompt:v=>promptValue=v,confirm:v=>confirmed=v};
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
 c.apiPost=async(path,body)=>{assert.equal(path,'/api/tasun/material/attachment/verify');assert.equal(body.name,'test.pdf');assert.equal(body.url,h.file);assert.equal(Object.keys(body).length,2);return {ok:true,url:h.file,audience:'no_one',folder:'/example'};};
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

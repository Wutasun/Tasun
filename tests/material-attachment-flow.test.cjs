'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const page=fs.readFileSync(require('node:path').join(__dirname,'../捷運汐止東湖線-材料查驗管控表.html'),'utf8');
function harness(staging=false){
 const folder='https://www.dropbox.com/scl/fo/example/folder?rlkey=test';
 const file='https://www.dropbox.com/scl/fi/example/test.pdf?rlkey=test';
 const target={value:'old attachment'},store=new Map(),nodes={'#formOverlay.open':{},'#attachmentFileInput':{value:'',click(){this.clicked=true;}},'#attachmentFlowHint':{appendChild(){}}};
 let role=true, owner='user',clipboard=file,opened=[],promptValue=folder,confirmed=true;
 const ctx=vm.createContext({URL,Uint8Array,btoa,ATTACH_DRIVE_SETTING_KEY:'setting',ATTACH_DRIVE_TAB_NAME:'tab',attachmentFlow:null,state:{formMode:'edit',formUid:'row-1'},getCurrent:()=>({name:owner,role:role?'write':'read'}),canEdit:()=>role,qs:k=>nodes[k],formFieldElR570:()=>target,toast(){},sessionStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},navigator:{clipboard:{readText:async()=>clipboard}},window:{prompt:()=>promptValue,confirm:()=>confirmed,open:(url)=>{opened.push(url);return {focus(){}};}},document:{createElement:()=>({})}});
 const setupStart=page.indexOf('    var b1VerifiedAttachment=null'),setupEnd=page.indexOf('    var ATTACH_DRIVE_TAB_NAME',setupStart);
 assert.ok(setupStart>=0&&setupEnd>setupStart);
 ctx.location={hostname:staging?'tasun-g3-pr104-preview.pages.dev':'wutasun.github.io'};
 ctx.API_BASE=staging?'https://tasun-worker-staging.wutasun.workers.dev':'https://tasun-worker.wutasun.workers.dev';
 ctx.apiPost=async()=>({ok:false});
 vm.runInContext(page.slice(setupStart,setupEnd),ctx);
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

test('B1 staging rejects failed verification and only fills verified restricted URL',async()=>{
 const h=harness(true),c=h.ctx;
 c.startAttachmentSelection();c.openDropboxDrive({target:{files:[{name:'Tasun-B1-QA-20261209.txt'}]}});
 assert.equal(await c.confirmAttachmentLink(),false);assert.equal(h.target.value,'old attachment');
 c.apiPost=async(path,body)=>{assert.equal(path,'/api/tasun/b1/attachment/restrict');return {ok:true,audience:'no_one',url:body.url};};
 assert.equal(await c.confirmAttachmentLink(),true);assert.equal(h.target.value,h.file);
 assert.equal(c.b1Verified(h.file),true);
 h.owner('another');assert.equal(c.b1Verified(h.file),false);
});

test('B1 private App Folder URL is accepted only on isolated preview and Staging API',()=>{
 const h=harness(true),c=h.ctx;
 const privateUrl='https://dropbox.com/home/應用程式/Tasun-B1-Staging-QA';
 const canonical=new URL(privateUrl).href;
 assert.equal(c.dropboxAttachmentUrl(privateUrl,'folder'),canonical);
 assert.equal(c.dropboxAttachmentUrl('https://www.dropbox.com/home/Apps/Tasun-B1-Staging-QA','folder'),'https://www.dropbox.com/home/Apps/Tasun-B1-Staging-QA');
 assert.equal(c.dropboxAttachmentUrl(privateUrl,'file'),'');
 h.prompt(privateUrl);assert.equal(c.setupAttachmentFolder(),canonical);c.startAttachmentSelection();
 assert.equal(h.nodes['#attachmentFileInput'].clicked,true);
 assert.equal(c.configuredAttachmentFolder(),canonical);
 assert.equal(c.openDropboxDrive({target:{files:[{name:'Tasun-B1-QA-20261210.txt'}]}}),true);
 assert.deepEqual(h.opened,[canonical]);
 h.owner('another');assert.equal(c.configuredAttachmentFolder(),'https://www.dropbox.com/home/Apps/Tasun-B1-Staging-QA');
 for(const bad of ['https://dropbox.com/home/材料','https://dropbox.com/home/Apps/Other','https://dropbox.com/home/Apps/Tasun-B1-Staging-QA/subfolder','https://dropbox.com.evil.example/home/Apps/Tasun-B1-Staging-QA','https://user@dropbox.com/home/Apps/Tasun-B1-Staging-QA','http://dropbox.com/home/Apps/Tasun-B1-Staging-QA',privateUrl+'?redirect=1',privateUrl+'#test']){
   assert.equal(c.dropboxAttachmentUrl(bad,'folder'),'');
 }
 assert.equal(harness().ctx.dropboxAttachmentUrl(privateUrl,'folder'),'');
 c.API_BASE='https://tasun-worker.wutasun.workers.dev';
 assert.equal(c.dropboxAttachmentUrl(privateUrl,'folder'),'');
});

 test('B1 fresh session opens picker without prompt; default is private and isolated',()=>{
 const h=harness(true),c=h.ctx;
 const defaultFolder='https://www.dropbox.com/home/Apps/Tasun-B1-Staging-QA';
 c.window.prompt=()=>{throw Error('unexpected automatic folder prompt');};
 c.startAttachmentSelection();
 assert.equal(h.nodes['#attachmentFileInput'].clicked,true);
 assert.equal(c.configuredAttachmentFolder(),defaultFolder);
 assert.equal(c.openDropboxDrive({target:{files:[{name:'qa.txt'}]}}),true);
 assert.deepEqual(h.opened,[defaultFolder]);
 c.API_BASE='https://tasun-worker.wutasun.workers.dev';
 assert.equal(c.configuredAttachmentFolder(),'');
 assert.equal(harness().ctx.configuredAttachmentFolder(),'');
 const denied=harness(true);denied.role(false);denied.ctx.startAttachmentSelection();
 assert.equal(denied.nodes['#attachmentFileInput'].clicked,undefined);
 });

function dialogHarness(staging=true){
 const h=harness(staging);
 Object.assign(h.nodes,{'#attachmentUploadDialog':{open:false,showModal(){this.open=true;},close(){this.open=false;}},'#attachmentSelectedName':{},'#attachmentLinkStep':{value:''},'#attachmentDialogStatus':{},'#attachmentFinishStep':{disabled:true},'#cQaFolderPanel':{hidden:true},'#cQaFolderPath':{},'#cQaFolderBack':{},'#cQaFolderChildren':{appendChild(x){(this.options||(this.options=[])).push(x);}}});
 return h;
}
test('C dialog: select within materials, upload once, verify and return to parent',async()=>{
 const h=dialogHarness(),c=h.ctx,root='/Tasun-C-QA/材料',sub=root+'/sub';
 const file={name:'Tasun-B1-QA-20261210-C.txt',size:2,arrayBuffer:async()=>new Uint8Array([65,66]).buffer};
 c.window.prompt=()=>{throw Error('unexpected folder prompt');};
 assert.equal(c.showAttachmentUploadDialog(),true);
 c.pickAttachmentInDialog();assert.equal(h.nodes['#attachmentFileInput'].clicked,true);
 assert.equal(c.handleAttachmentFileSelection({target:{files:[file]}}),true);
 assert.equal(h.nodes['#attachmentSelectedName'].textContent,file.name);
 const calls=[];
 c.apiPost=async(path,body)=>{
  calls.push([path,body]);
  if(path.endsWith('/folders'))return {ok:true,path:body.path,folders:body.path===root?[{path:sub,name:'sub'},{path:'/Tasun-C-QA/other',name:'other'}]:[]};
  if(path.endsWith('/upload'))return {ok:true,url:h.file,audience:'no_one',folder:sub};
  return {ok:true,url:h.file,audience:'no_one',folder:sub};
 };
 assert.equal(await c.openAttachmentDialogDropbox(),true);assert.equal(h.opened.length,0);
 assert.equal(h.nodes['#cQaFolderBack'].disabled,true);
 assert.equal(await c.cQaBrowse('/Tasun-C-QA/other'),false);
 assert.equal(await c.cQaBack(),false);
 assert.equal(await c.cQaBrowse(sub),true);
 await c.verifyAttachmentDialogLink();assert.equal(h.target.value,'old attachment');
 assert.equal(await c.cQaUpload(),true);
 assert.equal(calls.filter(x=>x[0].endsWith('/upload')).length,1);
 assert.equal(calls.find(x=>x[0].endsWith('/upload'))[1].base64,'QUI=');
 assert.equal(await c.cQaUpload(),false);
 await c.pasteAttachmentDialogLink();assert.equal(h.nodes['#attachmentLinkStep'].value,h.file);
 await c.verifyAttachmentDialogLink();assert.equal(h.target.value,h.file);
 assert.equal(h.nodes['#attachmentFinishStep'].disabled,false);
 h.target.focus=()=>{h.target.focused=true;};
 h.nodes['#attachmentLinkStep'].value='https://www.dropbox.com/scl/fi/other/other.txt';assert.equal(c.finishAttachmentDialog(),false);
 h.nodes['#attachmentLinkStep'].value=h.file;h.owner('another');assert.equal(c.finishAttachmentDialog(),false);h.owner('user');
 assert.equal(c.finishAttachmentDialog(),true);assert.equal(c.attachmentDialogOpen(),false);assert.equal(h.target.focused,true);assert.equal(h.target.value,h.file);assert.ok(h.nodes['#formOverlay.open']);
});
test('C dialog: inaccessible folders fail closed, cancel preserves original link and Read is denied',async()=>{
 const h=dialogHarness(),c=h.ctx;
 c.showAttachmentUploadDialog();c.pickAttachmentInDialog();c.handleAttachmentFileSelection({target:{files:[{name:'Tasun-B1-QA-20261210-C.txt'}]}});
 assert.equal(await c.openAttachmentDialogDropbox(),false);assert.equal(h.opened.length,0);
 assert.equal(h.nodes['#cQaFolderPanel'].hidden,true);
 c.cancelAttachmentDialog();assert.equal(h.target.value,'old attachment');assert.equal(c.attachmentDialogOpen(),false);
 h.role(false);assert.equal(c.showAttachmentUploadDialog(),false);
 assert.equal(dialogHarness(false).ctx.showAttachmentUploadDialog(),false);
});
test('numbered dialog buttons appear in workflow order',()=>{
 let previous=-1;
 for(const [id,label] of [['attachmentPickStep','開啟本端檔案（1）'],['attachmentDropboxStep','開啟 Dropbox（2）'],['attachmentPasteStep','貼上分享連結（3）'],['attachmentVerifyStep','確認附件（4）'],['attachmentFinishStep','確定並返回輸入表單（5）']]){
  const at=page.indexOf('id="'+id+'"');assert.ok(at>previous);assert.ok(page.slice(at,at+120).includes(label));previous=at;
 }
});

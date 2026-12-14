'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const page=fs.readFileSync(require('node:path').join(__dirname,'../捷運汐止東湖線-材料查驗管控表.html'),'utf8');
async function selectAndUpload(c,ev){if(!c.openDropboxDrive(ev))return false;return c.chooseSelectedMaterialFolder();}
function harness(){
 const folder='https://www.dropbox.com/scl/fo/example/folder?rlkey=test';
 const file='https://www.dropbox.com/scl/fi/example/test.pdf?rlkey=test';
 const target={value:'old attachment'},store=new Map(),nodes={'#formOverlay.open':{},'#attachmentFileInput':{value:'',click(){this.clicked=true;}},'#attachmentFlowHint':{appendChild(){}}};
 let role=true, owner='user',clipboard=file,opened=[],promptValue=folder,confirmed=true;
 const ctx=vm.createContext({URL,Uint8Array,btoa:s=>Buffer.from(s,"binary").toString("base64"),ATTACH_DRIVE_SETTING_KEY:'setting',ATTACH_DRIVE_TAB_NAME:'tab',attachmentFlow:null,state:{formMode:'edit',formUid:'row-1'},getCurrent:()=>({name:owner}),canEdit:()=>role,qs:k=>nodes[k],formFieldElR570:()=>target,toast(){},sessionStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},navigator:{clipboard:{readText:async()=>clipboard}},window:{prompt:()=>promptValue,confirm:()=>confirmed,open:(url)=>{opened.push(url);return {focus(){}};}},document:{createElement:()=>({})}});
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

test('directory candidate is dormant and when enabled uses server root, uploads once, verifies before refill',async()=>{
 const h=harness(),c=h.ctx;assert.equal(c.materialAttachmentDirectoryCandidateEnabled(),false);
 c.materialAttachmentDirectoryCandidateEnabled=()=>true;
 const root='/example/material',calls=[];h.prompt('0');
 c.apiPost=async(path,body)=>{
  calls.push(path);
  if(path.endsWith('/folders')){assert.equal(Object.keys(body).length,0);return {ok:true,path:root,root,folders:[],maxBytes:100};}
  if(path.endsWith('/upload')){assert.equal(body.folder,root);assert.equal(body.base64,'QUI=');return {ok:true,url:h.file,audience:'no_one',folder:root};}
  assert.equal(body.folder,root);return {ok:true,url:h.file,audience:'no_one',folder:root};
 };
 c.startAttachmentSelection();assert.equal(c.configuredAttachmentFolder(),'');
 assert.equal(await selectAndUpload(c,{target:{files:[{name:'test.pdf',size:2,arrayBuffer:async()=>Uint8Array.from([65,66]).buffer}]}}),true);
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
   if(path.endsWith('/status'))return {ok:true,fileState:'present'};
   uploads++;return {ok:false};
  };
  assert.equal(await selectAndUpload(c,{target:{files:[{name:'test.pdf',size:2,arrayBuffer:async()=>Uint8Array.from([65,66]).buffer}]}}),false);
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
 assert.match(page,/attachmentFlow=null;materialAttachmentVerified=null;materialQaGrant=null;\s*state.formMode=row/);
 assert.match(page,/if\(!materialAttachmentSaveAllowed\(data\["附件"\]\)\)/);
});

test('staging attachment capability is bound to exact origin, current user, row and field',async()=>{
 const h=harness(),c=h.ctx;const calls=[];
 c.window.location={protocol:'https:',hostname:'qa.tasun-g3-pr104-preview.pages.dev'};
 c.API_BASE='https://tasun-worker-staging.wutasun.workers.dev';
 c.apiPost=async(path,body)=>{calls.push(path);return {ok:true,enabled:true,user:'user',uid:body.uid};};
 assert.equal(c.materialAttachmentDirectoryCandidateEnabled(),false);
 c.startAttachmentSelection();assert.equal(h.nodes['#attachmentFileInput'].clicked,undefined);
 assert.equal(await c.refreshMaterialQaCapability(),true);
 assert.equal(c.materialAttachmentDirectoryCandidateEnabled(),true);
 c.startAttachmentSelection();assert.equal(h.nodes['#attachmentFileInput'].clicked,true);
 h.owner('other');assert.equal(c.materialAttachmentDirectoryCandidateEnabled(),false);
 h.owner('user');c.state.formUid='other';assert.equal(c.materialAttachmentDirectoryCandidateEnabled(),false);
 c.window.location.hostname='production.example';assert.equal(await c.refreshMaterialQaCapability(),false);
 assert.equal(calls.length,1);
});
test('staging capability rejects stale or denied response without falling back to manual attachment',async()=>{
 const h=harness(),c=h.ctx;
 c.window.location={protocol:'https:',hostname:'qa.tasun-g3-pr104-preview.pages.dev'};
 c.API_BASE='https://tasun-worker-staging.wutasun.workers.dev';
 c.apiPost=async()=>{h.owner('other');return {ok:true,enabled:true,user:'user',uid:'row-1'};};
 assert.equal(await c.refreshMaterialQaCapability(),false);
 assert.equal(c.openDropboxDrive({target:{files:[{name:'test.pdf'}]}}),false);
 assert.equal(c.materialAttachmentSaveAllowed(h.file),false);
 assert.deepEqual(h.opened,[]);
});

test('folder chooser navigates, returns, creates a child, refreshes and uploads only to selected folder',async()=>{
 const h=harness(),c=h.ctx;c.materialAttachmentDirectoryCandidateEnabled=()=>true;
 const root='/example/material',sub=root+'/sub',created=root+'/new',calls=[],choices=['1','u','n','new','r','0'];
 c.window.prompt=()=>choices.shift();
 c.apiPost=async(path,body)=>{
  calls.push([path.split('/').pop(),body.path||body.folder||'']);
  if(path.endsWith('/folders'))return {ok:true,root,path:body.path||root,folders:!body.path||body.path===root?[{path:sub,name:'sub'}]:[],maxBytes:100};
  if(path.endsWith('/create-folder')){assert.equal(body.path,root);assert.equal(body.name,'new');return {ok:true,path:created,name:'new'};}
  assert.equal(body.folder,created);return {ok:true,url:h.file,audience:'no_one',folder:created};
 };
 c.startAttachmentSelection();
 assert.equal(await selectAndUpload(c,{target:{files:[{name:'test.pdf',size:2,arrayBuffer:async()=>Uint8Array.from([65,66]).buffer}]}}),true);
 assert.deepEqual(calls,[['folders',''],['folders',sub],['folders',root],['create-folder',root],['folders',created],['folders',created],['upload',created]]);
 assert.equal(choices.length,0);assert.equal(h.target.value,'old attachment');
});

test('staging folder controls display stable trailing step numbers without changing choices',async()=>{
 const h=harness(),c=h.ctx,labels=[];
 let dialog;
 function element(tag){
  const e={style:{},events:{},setAttribute(){},appendChild(child){if(child.type==='button')labels.push(child);},addEventListener(name,fn){this.events[name]=fn;},showModal(){},close(){this.events.close();},remove(){}};
  if(tag==='dialog')dialog=e;return e;
 }
 c.document={body:{appendChild(){}},createElement:element};
 const result=c.chooseMaterialFolder({path:'/example/material'},[{path:'/example/material/sub',name:'sub'}],true);
 assert.deepEqual(labels.map(b=>b.textContent),['↑ 上一層 2-1','＋ 新增子目錄 2-2','重新整理 2-3','📁 sub  › 2-4','使用目前目錄 2-5','取消 2-6']);
 labels[4].events.click();assert.equal(await result,'0');
 labels.length=0;
 const rootResult=c.chooseMaterialFolder({path:'/example/material'},[],false);
 assert.deepEqual(labels.map(b=>b.textContent),['＋ 新增子目錄 2-2','重新整理 2-3','使用目前目錄 2-5','取消 2-6']);
 labels[3].events.click();assert.equal(await rootResult,null);
 for(const id of ['#openAttachBtn','#confirmAttachBtn','#formSaveBtn'])h.nodes[id]={};
 c.labelMaterialQaSteps(true);
 assert.deepEqual(['#openAttachBtn','#confirmAttachBtn','#formSaveBtn'].map(id=>h.nodes[id].textContent),['附件上傳 1','確認附件 4','儲存 5']);
 c.labelMaterialQaSteps(false);
 assert.deepEqual(['#openAttachBtn','#confirmAttachBtn','#formSaveBtn'].map(id=>h.nodes[id].textContent),['附件上傳','確認','儲存']);
});

test('attachment modal stays until explicit button, ignores Escape, mouse departure and blur',async()=>{
 const h=harness(),c=h.ctx,buttons=[];let dialog,closed=0;
 function element(tag){
  const e={style:{},events:{},children:[],setAttribute(){},appendChild(child){this.children.push(child);if(child.type==='button')buttons.push(child);},addEventListener(name,fn){this.events[name]=fn;},showModal(){},close(){closed++;this.events.close();},remove(){}};
  if(tag==='dialog')dialog=e;return e;
 }
 c.document={body:{appendChild(){}},createElement:element};
 let settled=false;
 const result=c.materialAttachmentDialog('上傳附件 3','name and path','確定上傳 3','取消').then(v=>{settled=true;return v;});
 let prevented=false;dialog.events.cancel({preventDefault(){prevented=true;}});
 assert.equal(prevented,true);
 for(const event of ['mouseleave','mouseout','blur','click'])dialog.events[event]?.({});
 await Promise.resolve();assert.equal(settled,false);assert.equal(closed,0);
 assert.deepEqual(buttons.map(b=>b.textContent),['取消','確定上傳 3']);
 buttons[1].events.click();assert.equal(await result,true);assert.equal(closed,1);
 buttons.length=0;
 const cancel=c.materialAttachmentDialog('上傳附件 3','name and path','確定上傳 3','取消');
 buttons[0].events.click();assert.equal(await cancel,false);
 buttons.length=0;
 const notice=c.materialAttachmentDialog('上傳結果未確認','請勿重複上傳','關閉');
 assert.deepEqual(buttons.map(b=>b.textContent),['關閉']);
 buttons[0].events.click();assert.equal(await notice,true);
});
test('directory upload does not send bytes until explicit confirmation, and cancellation preserves attachment',async()=>{
 const h=harness(),c=h.ctx;c.materialAttachmentDirectoryCandidateEnabled=()=>true;h.prompt('0');
 let decide,shown,uploads=0;const ready=new Promise(r=>shown=r);
 c.materialAttachmentDialog=(title)=>{assert.equal(title,'上傳附件 3');shown();return new Promise(r=>decide=r);};
 c.apiPost=async(path)=>{if(path.endsWith('/folders'))return {ok:true,root:'/example',path:'/example',folders:[],maxBytes:100};uploads++;return {ok:false};};
 c.startAttachmentSelection();
 const pending=selectAndUpload(c,{target:{files:[{name:'test.pdf',size:2,arrayBuffer:async()=>Uint8Array.from([65,66]).buffer}]}});
 await ready;assert.equal(uploads,0);decide(false);
 assert.equal(await pending,false);assert.equal(uploads,0);assert.equal(h.target.value,'old attachment');
});

test('uncertain upload automatically checks status once and never repeats upload or changes attachment',async()=>{
 const h=harness(),c=h.ctx;c.materialAttachmentDirectoryCandidateEnabled=()=>true;h.prompt('0');
 const calls=[],notices=[];
 c.materialAttachmentDialog=async(title,message)=>{notices.push([title,message]);return true;};
 c.apiPost=async(path,body)=>{
  calls.push(path.split('/').pop());
  if(path.endsWith('/folders'))return {ok:true,root:'/example',path:'/example',folders:[],maxBytes:100};
  if(path.endsWith('/upload'))return {ok:false,error:'DROPBOX_SCOPE_MISSING',stage:'share',uploadConfirmed:true};
  assert.equal(body.folder,'/example');assert.equal(body.name,'test.pdf');return {ok:true,fileState:'present'};
 };
 c.startAttachmentSelection();
 assert.equal(await selectAndUpload(c,{target:{files:[{name:'test.pdf',size:2,arrayBuffer:async()=>Uint8Array.from([65,66]).buffer}]}}),false);
 assert.deepEqual(calls,['folders','upload','status']);assert.equal(h.target.value,'old attachment');
 assert.match(notices[1][1],/DROPBOX_SCOPE_MISSING/);assert.match(notices[1][1],/分享連結/);assert.match(notices[1][1],/同名檔案存在/);
 assert.equal(await c.confirmAttachmentLink(),false);
});

test('large attachment uses raw file without Base64 buffering and rejects over 50 MB',async()=>{
 for(const size of [52_428_800,52_428_801]){
  const h=harness(),c=h.ctx;c.materialAttachmentDirectoryCandidateEnabled=()=>true;h.prompt('0');
  let calls=0;const file={name:'large.pdf',size,arrayBuffer:async()=>{throw Error('must not buffer large file');}};
  c.apiPost=async(path,body,raw)=>{
   if(path.endsWith('/folders'))return {ok:true,root:'/example',path:'/example',folders:[],maxBytes:52_428_800};
   calls++;assert.equal(path.split('/').pop(),'upload');assert.equal(raw,file);assert.equal(body.size,size);assert.equal(body.base64,undefined);
   return {ok:true,url:h.file,audience:'no_one',folder:'/example'};
  };
  c.startAttachmentSelection();
  assert.equal(await selectAndUpload(c,{target:{files:[file]}}),size===52_428_800);
  assert.equal(calls,size===52_428_800?1:0);
 }
});

test('staging attachment UI reveals only the next step and retains filename through verification',async()=>{
 const h=harness(),c=h.ctx;c.materialAttachmentDirectoryCandidateEnabled=()=>true;h.prompt('0');
 for(const id of ['#openAttachBtn','#chooseAttachFolderBtn','#confirmAttachBtn','#cancelAttachFlowBtn','#formSaveBtn','#selectedAttachInfo'])h.nodes[id]={style:{}};
 let calls=[];const file={name:'測試圖說.pdf',size:2,arrayBuffer:async()=>Uint8Array.from([65,66]).buffer};
 c.apiPost=async(path,body)=>{calls.push(path.split('/').pop());if(path.endsWith('/folders'))return {ok:true,root:'/example',path:'/example',folders:[],maxBytes:52_428_800};return {ok:true,url:h.file,audience:'no_one',folder:'/example'};};
 c.renderMaterialQaFlow();
 const visible=id=>!h.nodes[id].hidden;
 assert.equal(visible('#openAttachBtn'),true);assert.equal(visible('#confirmAttachBtn'),false);
 c.startAttachmentSelection();assert.equal(c.openDropboxDrive({target:{files:[file]}}),true);
 assert.deepEqual(calls,[]);assert.equal(visible('#chooseAttachFolderBtn'),true);assert.equal(visible('#openAttachBtn'),false);assert.equal(visible('#confirmAttachBtn'),false);assert.equal(visible('#formSaveBtn'),false);
 assert.match(h.nodes['#selectedAttachInfo'].textContent,/測試圖說.pdf/);
 c.state.formInitial=JSON.stringify({'附件':'old attachment'});
 assert.equal(c.materialAttachmentSaveAllowed('old attachment'),false);
 assert.equal(await c.confirmAttachmentLink(),false);
 assert.equal(await c.chooseSelectedMaterialFolder(),true);
 assert.deepEqual(calls,['folders','upload']);assert.equal(visible('#chooseAttachFolderBtn'),false);assert.equal(visible('#confirmAttachBtn'),true);assert.equal(visible('#formSaveBtn'),false);
 assert.equal(await c.confirmAttachmentLink(),true);
 assert.equal(visible('#confirmAttachBtn'),false);assert.equal(visible('#formSaveBtn'),true);assert.equal(h.nodes['#formSaveBtn'].textContent,'儲存 5');
 assert.match(h.nodes['#selectedAttachInfo'].textContent,/測試圖說.pdf/);
 assert.equal(h.target.value,h.file);
});

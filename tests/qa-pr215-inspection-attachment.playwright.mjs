// QA-only. Actual candidate functions and Worker; synthetic accounts, SQLite
// database and intercepted Dropbox provider. Never touches a real cloud service.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash,webcrypto} from 'node:crypto';
import {createRequire} from 'node:module';
import {DatabaseSync} from 'node:sqlite';
import worker from '../tasun-api/worker_tasun.js';
const {chromium}=createRequire(import.meta.url)('playwright');
if(!globalThis.crypto)globalThis.crypto=webcrypto;
const origin='https://pr215-fixture.invalid',resourceKey='sxdh-inspection-control',root='/fixture/construction';
const html=readFileSync(new URL('../捷運汐止東湖線-施工查驗管控表.html',import.meta.url),'utf8');
function segment(a,b){const i=html.indexOf(a),j=html.indexOf(b,i+1);assert.ok(i>=0&&j>i,a);return html.slice(i,j);}
const fields=JSON.parse(html.match(/var FIELDS = (\[[^\n]+\]);/)[1]);
const source=[
 segment('    function openOverlay(', '    function openView('),
 segment('    async function apiPost(', '    function mergeIncoming('),
 segment('    function applyInspectionAttachmentPolicy(', '    async function manualCloudRoundtrip('),
 segment('    function dropboxAttachmentUrl(', '    function scheduleSync(')
].join('\n');
const markup=segment('  <div id="formOverlay"', '  <div id="viewOverlay"');
const styles=Array.from(html.matchAll(/<style(?:\s[^>]*)?>[\s\S]*?<\/style>/gi),m=>m[0]).join('\n');
function clientFixture(){
 var FIELDS=window.fixtureFields,FORM_FIELDS_ORDER_R572=FIELDS.filter(f=>f!=='項次'),DATE_FIELDS=['檢查日期','抽查申請單申請日期'],FORM_DATA_DATALIST_FIELDS_R575=[],RESOURCE_KEY='sxdh-inspection-control',PAGE_KEY=RESOURCE_KEY,PAGE_FILE='捷運汐止東湖線-施工查驗管控表.html',API_BASE=location.origin;
 var ATTACH_DRIVE_URL='',ATTACH_DRIVE_TAB_NAME='fixture-tab',attachmentFlow=null;
 var state={rows:[],allRows:[],formMode:'add',formUid:'',formInitial:'',booted:true,syncing:false};
 var tombs=[];
 function qs(s){return document.querySelector(s);}
 function n(v){return String(v??'').trim();}
 function cjk(v){return n(v);}
 function esc(v){return n(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
 function now(){return Date.now();}
 function getCurrent(){return {name:'fixture-'+window.fixtureRole,role:window.fixtureRole};}
 function canEdit(){return window.fixtureRole!=='read';}
 function isAdmin(){return window.fixtureRole==='admin';}
 function formFieldElR570(f){return document.getElementById('f'+f);}
 function ensureFormFieldMappingR572(){}
 function ensureAddOptionOverlayR570(){}
 function isFormDropdownFieldR570(){return false;}
 function fillFormSelectR570(){}
 function addOptionButtonTextR570(){return '新增';}
 function refreshOptions(){}
 function rowByUid(uid){return state.rows.find(r=>r.uid===uid);}
 function normRow(r){return {...r};}
 function uuid(){return 'new-'+window.fixtureRole;}
 function deletedRows(){return tombs;}
 function dedupeRows(rows){const m=new Map();for(const r of rows){const old=m.get(r.uid);if(!old||Number(r.updatedAt)>=Number(old.updatedAt))m.set(r.uid,{...r});}return [...m.values()];}
 function saveLocal(rows){state.allRows=dedupeRows(rows);state.rows=state.allRows.filter(r=>!r.deleted);tombs=state.allRows.filter(r=>r.deleted);}
 function storageRows(){return state.rows;}
 async function idbSave(){return true;}
 async function idbRows(){return state.allRows;}
 function mergeIncoming(local,incoming){saveLocal(local.concat(incoming));}
 function filteredRows(){return state.rows;}
 function renderRows(){qs('#rows').textContent=String(state.rows.length);}
 function setBadge(id,v){qs(id).textContent=v;}
 function toast(v){qs('#status').textContent=v;}
 function authHeaders(){return {'Content-Type':'application/json'};}
 function openLegacyDropboxDrive(){throw Error('legacy fallback must not run when enabled');}
 window.fixtureOpen=uid=>openForm(uid?rowByUid(uid):null);
 window.fixtureJournal=()=>inspectionCandidateJournalRead();
 window.fixtureSync=()=>mutationSync('online');
 async function startFixture(){
  await cloudPull('fixture-boot');
  const actions={openAttachBtn:openAttachmentWizard,attachStep1:attachmentWizardPick,attachStep2:attachmentWizardOpenDropbox,attachNewFolderBtn:()=>attachmentWizardFolderAction(true),attachRefreshFolderBtn:()=>attachmentWizardFolderAction(false),attachStep3:attachmentWizardChoose,attachStep4:attachmentWizardConfirm,attachWizardCancel:()=>closeAttachmentWizard(false),confirmAttachBtn:confirmAttachmentLink,formSaveBtn:saveForm,inspectionAttachmentRecoverBtn:inspectionCandidateRecoverAttachment};
  document.addEventListener('click',e=>{const b=e.target.closest('button');if(b&&actions[b.id]){e.preventDefault();actions[b.id]();}});
  document.addEventListener('change',e=>{if(e.target.id==='attachmentFileInput')attachmentWizardFile(e);else if(e.target.id==='attachFolderChoice')attachmentWizardNavigate();});
  window.fixtureReady=true;
 }
}
const fn=clientFixture.toString(),client=fn.slice(fn.indexOf('{')+1,fn.lastIndexOf('}'));
const sqlite=new DatabaseSync(':memory:');
const DB={prepare(sql){function st(args){return {bind:(...p)=>st(p),all:async()=>({results:sqlite.prepare(sql).all(...args)}),first:async()=>sqlite.prepare(sql).get(...args)??null,run:()=>{const r=sqlite.prepare(sql).run(...args);return {success:true,meta:{changes:Number(r.changes)}};}};}return st([]);},async batch(stmts){sqlite.exec('BEGIN');try{const results=stmts.map(x=>x.run());sqlite.exec('COMMIT');return results;}catch(e){sqlite.exec('ROLLBACK');throw e;}}};
const env={DB,AUTH_SECRET:'synthetic-test-only-pr215-not-live',CORS_ALLOW_ORIGINS:origin,TASUN_ALLOW_BROWSER_SESSION_BRIDGE:'0',
 TASUN_INSPECTION_ATTACHMENT_ENABLED:'1',TASUN_INSPECTION_ATTACHMENT_POLICY:'explicit-page-grant-v1',TASUN_INSPECTION_ATTACHMENT_ORIGIN:origin,
 TASUN_INSPECTION_ATTACHMENT_ADMIN_ROOT:root,TASUN_INSPECTION_ATTACHMENT_WRITE_ROOT:root,TASUN_INSPECTION_ATTACHMENT_MAX_BYTES:'65536',TASUN_INSPECTION_ATTACHMENT_MAX_REQUEST_BYTES:'100000',TASUN_INSPECTION_ATTACHMENT_EXTENSIONS:'pdf',
 TASUN_MATERIAL_DROPBOX_APP_KEY:'synthetic-key',TASUN_MATERIAL_DROPBOX_APP_SECRET:'synthetic-secret',TASUN_MATERIAL_DROPBOX_REFRESH_TOKEN:'synthetic-refresh'};
const files=new Map(),links=new Map(),providerCalls=[];
const folder=p=>({'.tag':'folder',name:p.split('/').pop(),path_lower:p});
const oldFetch=globalThis.fetch;
globalThis.fetch=async(input,init)=>{
 const u=new URL(input);providerCalls.push(u.pathname);
 assert.equal(init.redirect,'manual');
 if(u.href==='https://api.dropboxapi.com/oauth2/token')return Response.json({access_token:'synthetic-access',token_type:'bearer',expires_in:3600});
 assert.equal(init.headers.Authorization,'Bearer synthetic-access');
 if(u.href==='https://content.dropboxapi.com/2/files/upload'){
  const a=JSON.parse(init.headers['Dropbox-API-Arg']);assert.ok(a.path.startsWith(root+'/'));assert.equal(a.mode,'add');assert.equal(a.autorename,false);assert.equal(a.strict_conflict,true);
  if(files.has(a.path))return Response.json({error:{'.tag':'path',path:{'.tag':'conflict'}}},{status:409});
  const f={'.tag':'file',id:'id:synthetic-'+files.size,path_lower:a.path,name:a.path.split('/').pop(),size:init.body.length};files.set(a.path,f);return Response.json(f);
 }
 assert.equal(u.origin,'https://api.dropboxapi.com');const body=JSON.parse(init.body);
 switch(u.pathname){
  case '/2/files/get_metadata':if(body.path===root||body.path===root+'/qa')return Response.json(folder(body.path));assert.ok(files.has(body.path));return Response.json(files.get(body.path));
  case '/2/files/list_folder':assert.ok([root,root+'/qa'].includes(body.path));return Response.json({entries:body.path===root?[folder(root+'/qa')]:[],has_more:false});
  case '/2/sharing/create_shared_link_with_settings':{
   const f=[...files.values()].find(f=>f.id===body.path);assert.ok(f);assert.equal(body.settings.audience['.tag'],'no_one');
   const l={...f,url:'https://www.dropbox.com/scl/fi/fixture-'+links.size+'/'+f.name+'?rlkey=synthetic',link_permissions:{effective_audience:{'.tag':'no_one'},resolved_visibility:{'.tag':'no_one'}}};links.set(l.url,l);return Response.json(l);
  }
  case '/2/sharing/get_shared_link_metadata':assert.ok(links.has(body.url));return Response.json(links.get(body.url));
  default:throw Error('Unexpected synthetic provider operation');
 }
};
async function call(p,b,token){const r=await worker.fetch(new Request(origin+p,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(b)}),env);return {status:r.status,body:await r.json()};}
let browser;
try{
 await call('/api/tasun/login',{},null);
 const password='synthetic-test-password',hash=createHash('sha256').update(password).digest('hex'),grants={users:{}},tokens={};
 for(const role of ['admin','write','read']){
  const username='fixture-'+role;
  sqlite.prepare('INSERT INTO tasun_users(username,pass_hash,role,enabled) VALUES(?,?,?,1)').run(username,hash,role);
  sqlite.prepare('INSERT INTO tasun_auth(username,role) VALUES(?,?)').run(username,role);
  grants.users[username]={'汐東文件管理表.html':{xidong_inspection_control:true}};
 }
 sqlite.prepare('INSERT INTO tasun_store(id,json) VALUES(?,?)').run('auth-table:permMatrix',JSON.stringify(grants));
 for(const [uid,num] of [['admin-row',1],['write-row',2]]){
  const data=Object.fromEntries(fields.map(f=>[f,'']));Object.assign(data,{uid,'項次':num,'抽查項目':'synthetic-'+uid,createdAt:100});
  sqlite.prepare('INSERT INTO tasun_rows(resourceKey,uid,data,updatedAt,rev,deleted) VALUES(?,?,?,?,?,0)').run(resourceKey,uid,JSON.stringify(data),100,100);
 }
 for(const role of ['admin','write','read']){const r=await call('/api/tasun/login',{username:'fixture-'+role,password});assert.equal(r.status,200);tokens[role]=r.body.token;}
 browser=await chromium.launch({headless:true});
 for(const role of ['admin','write','read']){
  const context=await browser.newContext({viewport:role==='write'?{width:390,height:844}:{width:1280,height:850},serviceWorkers:'block'});
  let uploads=0,merges=0,reads=0;
  try{
   await context.route('**/*',async r=>{
    const u=new URL(r.request().url());if(u.origin!==origin)return r.abort();
    if(u.pathname==='/'){
     const body='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+styles+'<main id="rows"></main><span id="cloudText"></span><output id="status"></output><button id="inspectionAttachmentRecoverBtn" hidden>附件同步確認</button>'+markup+'<script>window.fixtureRole='+JSON.stringify(role)+';window.fixtureFields='+JSON.stringify(fields)+';'+client+'\n'+source+'\nstartFixture().catch(e=>toast(String(e)));</script>';
     return r.fulfill({contentType:'text/html; charset=utf-8',body});
    }
    if(!u.pathname.startsWith('/api/tasun/'))return r.abort();
    if(u.pathname.endsWith('/upload'))uploads++;
    if(u.pathname.endsWith('/merge'))merges++;
    if(u.pathname.endsWith('/read'))reads++;
    const response=await call(u.pathname,JSON.parse(r.request().postData()),tokens[role]);return r.fulfill({status:response.status,contentType:'application/json',body:JSON.stringify(response.body)});
   });
   const page=await context.newPage();page.on('pageerror',e=>console.error('fixture browser error: '+e.message));
   await page.goto(origin+'/');await page.waitForFunction(()=>window.fixtureReady===true);
   if(role==='read'){
    await page.evaluate(()=>window.fixtureOpen('admin-row'));
    assert.equal(await page.locator('#formOverlay').evaluate(e=>e.classList.contains('open')),false);
    assert.equal(uploads,0);assert.equal(merges,0);
   }else{
    if(role==='admin'){
     await page.evaluate(()=>window.fixtureOpen(null));await page.locator('#openAttachBtn').click();
     assert.match(await page.locator('#status').textContent(),/請先儲存新增/);
     assert.equal(await page.locator('#attachmentUploadDialog').evaluate(e=>e.open),false);
    }
    const uid=role+'-row';await page.evaluate(uid=>window.fixtureOpen(uid),uid);
    assert.equal(await page.locator('#f項次').count(),role==='admin'?1:0);
    await page.locator('#openAttachBtn').click();await page.locator('#attachStep1').waitFor({state:'visible'});
    await page.waitForFunction(()=>!document.querySelector('#attachStep1').disabled);
    await page.locator('#attachmentFileInput').setInputFiles({name:role+'.pdf',mimeType:'application/pdf',buffer:Buffer.from('synthetic-pdf')});
    await page.locator('#attachStep2').click();
    await page.locator('#attachFolderChoice').waitFor({state:'visible'});
    await page.waitForFunction(()=>document.querySelector('#attachFolderChoice').options.length>1);
    await page.locator('#attachFolderChoice').selectOption('1');
    await page.waitForFunction(()=>document.querySelector('#attachCurrentPath').textContent.endsWith('/qa')&&!document.querySelector('#attachStep3').disabled);
    await page.locator('#attachStep3').click();
    await page.locator('#attachStep4').waitFor({state:'visible'});
    await page.waitForFunction(()=>!document.querySelector('#attachStep4').disabled);
    await page.locator('#attachStep4').click();
    await page.waitForFunction(()=>!document.querySelector('#attachmentUploadDialog').open);
    assert.match(await page.locator('#f附件').inputValue(),/https:\/\/www\.dropbox\.com\/scl\/fi\/fixture-/);
    await page.locator('#formSaveBtn').click();
    await page.waitForFunction(()=>document.querySelector('#cloudText').textContent==='同步'&&window.fixtureJournal()===null);
    assert.equal(uploads,1);assert.equal(merges,1);assert.ok(reads>=2);
    const fresh=(await call('/api/tasun/read',{resourceKey},tokens[role])).body.rows.find(r=>r.uid===uid);
    assert.match(fresh['附件'],new RegExp(role+'\\.pdf'));
    await page.reload();await page.waitForFunction(()=>window.fixtureReady===true);await page.evaluate(uid=>window.fixtureOpen(uid),uid);
    assert.equal(await page.locator('#f附件').inputValue(),fresh['附件']);assert.equal(uploads,1);assert.equal(merges,1);
   }
   console.log('PASS Chromium construction fixture '+role+' '+(role==='write'?'390x844':'desktop'));
  }finally{await context.close();}
 }
 assert.equal(files.size,2);assert.equal(links.size,2);
 console.log('PASS actual Worker + SQLite + intercepted Dropbox: isolated upload, restriction, merge, independent readback, reopen');
}finally{if(browser)await browser.close();globalThis.fetch=oldFetch;sqlite.close();}

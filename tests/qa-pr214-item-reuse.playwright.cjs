'use strict';
// QA-only, no cloud deployment or real credentials.
(function runFixture(){
 const assert=require('node:assert/strict');
 const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
 const {createHash}=require('node:crypto');
 const {createRequire}=require('node:module');
 const {chromium}=require('playwright');
 const wranglerRequire=createRequire(require.resolve('wrangler'));
 const {Miniflare}=wranglerRequire('miniflare');
 const {build}=wranglerRequire('esbuild');
 const origin='https://pr214-fixture.invalid',resourceKey='sxdh-material-inspection-control';
 const html=fs.readFileSync(path.resolve(__dirname,'..','捷運汐止東湖線-材料查驗管控表.html'),'utf8');
 function segment(start,end){const a=html.indexOf(start),b=html.indexOf(end,a+1);assert.ok(a>=0&&b>a,start);return html.slice(a,b);}
 const fields=JSON.parse(html.match(/var FIELDS = (\[[^\n]+\]);/)[1]);
 const source=[
 html.match(/function formFieldsR1171\(\)\{[^\n]+\}/)[0],
 segment('    function validItemNumberR1171(', '    function seedRows('),
 segment('    function buildForm(', '    function openForm('),
 segment('    function saveForm(', '    function openView(')
 ].join('\n');
 // The relevant form functions are extracted unchanged. Unrelated dropdown,
 // login UI, table rendering and sync adapters are intentionally fixture stubs.
 function fixtureClient(){
 var FIELDS=window.fixtureFields, FORM_FIELDS_ORDER_R572=FIELDS.filter(f=>f!=='項次');
 var DATE_FIELDS=['檢查日期','抽查申請單申請日期'],FORM_SUGGEST_FIELDS_R1171=['進料數量','單位'],FORM_EDITABLE_DROPDOWN_FIELDS_R1172=['抽查申請單編號'],RESOURCE_KEY='sxdh-material-inspection-control',PAGE_KEY='xidong-material-inspection-control',PAGE_FILE='捷運汐止東湖線-材料查驗管控表.html';
 var state={rows:[],formMode:'edit',formUid:'a',serverNextItemNo:0,materialItemReuseEnabled:false};
 var tombs=[];
 function n(v){return String(v??'').trim();}
 function cjk(v){return n(v);}
 function esc(v){return n(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
 function qs(s){return document.querySelector(s);}
 function now(){return Date.now();}
 function parse(s,f){try{return JSON.parse(s);}catch{return f;}}
 function isAdmin(){return window.fixtureRole==='admin';}
 function canEdit(){return window.fixtureRole!=='read';}
 function attachmentOwner(){return window.fixtureRole;}
 function formFieldElR570(f){return document.getElementById('f'+f);}
 function ensureFormFieldMappingR572(){}
 function ensureAddOptionOverlayR570(){}
 function isFormDropdownFieldR570(){return false;}
 function addOptionButtonTextR570(){return '新增';}
 function fillFormSelectR570(){}
 function fillFormSuggestionsR1171(){}
 function normRow(r){return {...r};}
 function dedupeRows(rows){return rows.filter(r=>!r.deleted);}
 function deletedRows(){return tombs;}
 function rowByUid(uid){return state.rows.find(r=>r.uid===uid);}
 function materialCandidateRequested(){return true;}
 function materialCandidateJournalRead(){return null;}
 function materialAttachmentSaveAllowed(){return true;}
 function applyMaterialAttachmentPolicy(){}
 function setBadge(){}
 function refreshOptions(){}
 function filteredRows(){return state.rows;}
 function toast(s){qs('#status').textContent=s;}
 function closeOverlay(){qs('#formOverlay').classList.remove('open');}
 function renderRows(rows){qs('#rows').textContent=rows.map(r=>r['項次']).join(',');}
 function mergeIncoming(local,incoming){tombs=incoming.filter(r=>r.deleted);state.rows=renumber(incoming.filter(r=>!r.deleted),tombs);}
 function saveLocal(){throw Error('ordinary item change must not write optimistic cache');}
 function mutationSync(){throw Error('ordinary item change must not start bulk sync');}
 async function apiPost(p,b){return (await fetch(p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)})).json();}
 async function openFixture(){
  const read=await apiPost('/api/tasun/read',{resourceKey:RESOURCE_KEY});
  if(!read.ok)throw Error('read rejected');
  state.materialItemReuseEnabled=read.materialItemReuseEnabled===true;
  rememberServerNextItemNumberR1171(read.nextItemNumber);
  mergeIncoming([],read.rows);renderRows(state.rows);
  const row=rowByUid('a');state.candidateFormBase={uid:row.uid,updatedAt:row.updatedAt,rev:row.rev,previousAttachment:row['附件']??''};
  buildForm();setFormData(row);
  qs('#formOverlay').classList.add('open');
  qs('#formSaveBtn').disabled=!canEdit();
  qs('#formSaveBtn').onclick=()=>Promise.resolve(saveForm()).then(v=>window.lastSaveResult=v).catch(e=>toast(String(e)));
  window.fixtureReady=true;
 }
 }
 const fn=fixtureClient.toString(),client=fn.slice(fn.indexOf('{')+1,fn.lastIndexOf('}'));
 (async()=>{
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'tasun-pr214-'));
  let mf,browser;
  try{
   const bundle=path.join(temp,'worker.mjs');
   await build({entryPoints:[path.resolve(__dirname,'../tasun-api/worker_tasun.js')],bundle:true,format:'esm',platform:'browser',target:'es2022',outfile:bundle});
   mf=new Miniflare({workers:[{name:'pr214-fixture',modules:true,scriptPath:bundle,compatibilityDate:'2026-02-14',d1Databases:{DB:'pr214-ephemeral'},bindings:{
    AUTH_SECRET:'synthetic-only-pr214-fixture-not-a-deployed-secret',CORS_ALLOW_ORIGINS:origin,
    TASUN_ALLOW_BROWSER_SESSION_BRIDGE:'0',TASUN_MATERIAL_ATTACHMENT_ENABLED:'1',TASUN_MATERIAL_ATTACHMENT_POLICY:'explicit-page-grant-v1',TASUN_MATERIAL_ATTACHMENT_ORIGIN:origin
   }}]});
   async function call(route,body,token){
    const res=await mf.dispatchFetch(origin+route,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});
    return {status:res.status,body:await res.json()};
   }
   await call('/api/tasun/login',{},null);
   const db=await mf.getD1Database('DB','pr214-fixture'),password='synthetic-pr214-password',hash=createHash('sha256').update(password).digest('hex');
   const grants={users:{}},tokens={};
   for(const role of ['admin','write','read']){
    const name='fixture-'+role;
    await db.prepare('INSERT INTO tasun_users(username,pass_hash,role,enabled) VALUES(?,?,?,1)').bind(name,hash,role).run();
    await db.prepare('INSERT INTO tasun_auth(username,role) VALUES(?,?)').bind(name,role).run();
    grants.users[name]={'汐東文件管理表.html':{xidong_material_inspection_control:true}};
   }
   await db.prepare('INSERT INTO tasun_store(id,json) VALUES(?,?)').bind('auth-table:permMatrix',JSON.stringify(grants)).run();
   for(const [uid,num,deleted] of [['a',4,0],['b',9,0],['c',10,0],['history',1,1]]){
    const data=Object.fromEntries(fields.map(f=>[f,'']));Object.assign(data,{uid,'項次':num,'抽查項目':'synthetic-'+uid,'附件':uid==='a'?'https://www.dropbox.com/scl/fi/synthetic/pr214.pdf':''});
    await db.prepare('INSERT INTO tasun_rows(resourceKey,uid,data,updatedAt,rev,deleted) VALUES(?,?,?,?,?,?)').bind(resourceKey,uid,JSON.stringify(data),100,100,deleted).run();
   }
   const history=await db.prepare('SELECT * FROM tasun_rows WHERE resourceKey=? AND uid=?').bind(resourceKey,'history').first();
   for(const role of ['admin','write','read']){
    const result=await call('/api/tasun/login',{username:'fixture-'+role,password});
    assert.equal(result.status,200);assert.ok(result.body.token);tokens[role]=result.body.token;
   }
   browser=await chromium.launch({headless:true});
   for(const role of ['admin','write','read']){
    const context=await browser.newContext({serviceWorkers:'block'});
    let writes=0;
    try{
     await context.route('**/*',async route=>{
      const u=new URL(route.request().url());
      if(u.origin!==origin)return route.abort();
      if(u.pathname==='/'){
       const body='<!doctype html><meta charset="utf-8"><main id="rows"></main><div id="formOverlay"><div id="formFields"></div><button id="formSaveBtn">儲存</button></div><output id="status"></output><script>window.fixtureRole='+JSON.stringify(role)+';window.fixtureFields='+JSON.stringify(fields)+';'+client+'\n'+source+'\nopenFixture().catch(e=>toast(String(e)));</script>';
       return route.fulfill({contentType:'text/html; charset=utf-8',body});
      }
      if(!['/api/tasun/read','/api/tasun/merge'].includes(u.pathname))return route.abort();
      if(u.pathname.endsWith('/merge'))writes++;
      const res=await call(u.pathname,JSON.parse(route.request().postData()),tokens[role]);
      return route.fulfill({status:res.status,contentType:'application/json',body:JSON.stringify(res.body)});
     });
     const page=await context.newPage();
     await page.goto(origin+'/');await page.waitForFunction(()=>window.fixtureReady===true);
     assert.equal(await page.locator('#f項次').count(),role==='admin'?1:0);
     if(role==='admin'){
      assert.equal(await page.locator('#rows').textContent(),'4,9,10');
      await page.locator('#f項次').fill('9');await page.locator('#formSaveBtn').click();
      await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('其他有效資料'));
      assert.equal(writes,0);
      await page.locator('#f項次').fill('1');await page.locator('#formSaveBtn').click();
      await page.waitForFunction(()=>window.lastSaveResult===true);
      assert.equal(writes,1);assert.equal(await page.locator('#rows').textContent(),'1,9,10');
      await page.reload();await page.waitForFunction(()=>window.fixtureReady===true);
      assert.equal(await page.locator('#f項次').inputValue(),'1');assert.equal(await page.locator('#rows').textContent(),'1,9,10');
     }else if(role==='read'){assert.equal(await page.locator('#formSaveBtn').isDisabled(),true);}
     console.log('PASS Chromium targeted form and readback: '+role);
    }finally{await context.close();}
   }
   const live=(await call('/api/tasun/read',{resourceKey},tokens.admin)).body.rows.find(r=>r.uid==='a');
   assert.equal(live['項次'],1);assert.equal(live['附件'],'https://www.dropbox.com/scl/fi/synthetic/pr214.pdf');
   assert.deepEqual(await db.prepare('SELECT * FROM tasun_rows WHERE resourceKey=? AND uid=?').bind(resourceKey,'history').first(),history);
   const edited={...live,'項次':9,updatedAt:Math.max(Date.now(),live.updatedAt+1),rev:live.rev+1};
   const base={uid:'a',updatedAt:live.updatedAt,rev:live.rev,previousItemNumber:1};
   const duplicate=await call('/api/tasun/merge',{resourceKey,payload:{rows:[edited],itemNumberBase:base}},tokens.admin);
   assert.equal(duplicate.status,409);
   const write=await call('/api/tasun/merge',{resourceKey,payload:{rows:[edited]}},tokens.write);
   assert.equal(write.status,200);
   assert.equal((await call('/api/tasun/read',{resourceKey},tokens.admin)).body.rows.find(r=>r.uid==='a')['項次'],1);
   assert.equal((await call('/api/tasun/merge',{resourceKey,payload:{rows:[edited]}},tokens.read)).status,403);
   console.log('PASS actual Worker / D1 emulator: vacant number, duplicate denial, Write/Read restriction, historical row and attachment retained');
  }finally{
   if(browser)await browser.close();
   if(mf)await mf.dispose();
   fs.rmSync(temp,{recursive:true,force:true});
  }
 })().catch(e=>{console.error(e.message);process.exitCode=1;});
})();

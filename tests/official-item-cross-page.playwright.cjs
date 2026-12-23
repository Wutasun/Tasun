'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {DatabaseSync}=require('node:sqlite');
const {createHash}=require('node:crypto');
const {chromium}=require('playwright');
const origin='https://official-item-browser.fixture.invalid',resourceKey='official-documents';
const sources=['汐東收發文明細表.html','汐東收發文登錄表.html'].map(file=>{
 const source=fs.readFileSync(path.resolve(__dirname,'..',file),'utf8');
 const start=source.indexOf('let rOfficialItemCapability=false;'),end=source.indexOf('async function cloudRead(',start);
 assert.ok(start>=0&&end>start);
 return source.slice(start,end);
});
// Real Chromium contexts, actual page helper source and actual Worker HTTP
// handler. The surrounding test UI/controller is a fixture, not the full pages.
(async()=>{
 const {default:worker}=await import('../tasun-api/worker_tasun.js');
 const sql=new DatabaseSync(':memory:');
 const DB={prepare(query){function stmt(args){return {bind:(...a)=>stmt(a),all:async()=>({results:sql.prepare(query).all(...args)}),first:async()=>sql.prepare(query).get(...args)??null,run:()=>({success:true,meta:{changes:Number(sql.prepare(query).run(...args).changes)}})};}return stmt([]);},async batch(s){sql.exec('BEGIN');try{const r=s.map(x=>x.run());sql.exec('COMMIT');return r;}catch(e){sql.exec('ROLLBACK');throw e;}}};
 const env={DB,AUTH_SECRET:'fictional-browser-fixture-signing-key-not-for-deployment',CORS_ALLOW_ORIGINS:origin,TASUN_OFFICIAL_ATTACHMENT_PROTECT:'1',TASUN_OFFICIAL_ITEM_NUMBERS:'1'};
 const originalFetch=globalThis.fetch;
 let external=0,merges=0;
 globalThis.fetch=async()=>{external++;throw Error('Unexpected external API');};
 const call=(url,body)=>worker.fetch(new Request(origin+url,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)}),env);
 const browser=await chromium.launch({headless:true});
 try{
  assert.equal((await call('/api/tasun/login',{})).status,400);
  const password='fictional-browser-password',hash=createHash('sha256').update(password).digest('hex');
  for(const name of ['browser-detail','browser-register']){
   sql.prepare('INSERT INTO tasun_users(username,pass_hash,role,enabled) VALUES(?,?,?,1)').run(name,hash,'write');
   sql.prepare('INSERT INTO tasun_auth(username,role) VALUES(?,?)').run(name,'write');
  }
  const make=(uid,item='',deleted=false)=>({uid,文號:uid,項次:item,主旨:'fictional',rev:100,updatedAt:100,deleted});
  for(const row of [make('existing','3'),make('history','4',true)])sql.prepare('INSERT INTO tasun_rows(resourceKey,uid,data,updatedAt,rev,deleted) VALUES(?,?,?,?,?,?)').run(resourceKey,row.uid,JSON.stringify(row),row.updatedAt,row.rev,Number(row.deleted));
  const pageKeys=['xidong-official-doc-detail','xidong-official-doc-register'];
  const clients=[];
  for(let i=0;i<2;i++){
   const name=i?'browser-register':'browser-detail';
   const login=await call('/api/tasun/login',{username:name,password});assert.equal(login.status,200);
   const token=(await login.json()).token;assert.ok(token);
   const context=await browser.newContext({serviceWorkers:'block',viewport:i?{width:390,height:844}:{width:1280,height:800}});
   await context.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url());
    if(u.origin!==origin){external++;return route.abort();}
    if(u.pathname==='/'&&req.method()==='GET')return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><button id="save">fixture save</button><output id="state"></output>'});
    if(!['/api/tasun/read','/api/tasun/merge'].includes(u.pathname)||req.method()!=='POST'){external++;return route.abort();}
    const body=req.postDataJSON();assert.equal(body.resourceKey,resourceKey);assert.equal(body.pageKey,pageKeys[i]);
    if(u.pathname.endsWith('/merge'))merges++;
    const response=await worker.fetch(new Request(req.url(),{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',Authorization:'Bearer '+token},body:req.postData()}),env);
    return route.fulfill({status:response.status,contentType:'application/json',body:await response.text()});
   });
   const page=await context.newPage();await page.goto(origin+'/');
   async function install(){
    await page.addScriptTag({content:sources[i]});
    await page.evaluate(({key,row})=>{
     const rpc=async(mode,rows)=>{const res=await fetch('/api/tasun/'+mode,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({resourceKey:'official-documents',pageKey:key,...(rows?{payload:{db:rows}}:{})})});if(!res.ok)throw Error('HTTP '+res.status);return res.json();};
     window.fixtureRead=()=>rpc('read');
     window.fixtureCheck=(uids,raw,cap)=>rOfficialAssertItemAssignments(uids,raw,cap,'after');
     window.fixtureRow=row;
     document.querySelector('#save').onclick=async()=>{
      const out=document.querySelector('#state');out.textContent='pending';
      localStorage.setItem('fixture-pending',JSON.stringify(row));
      try{
       const before=await rpc('read'),uids=rOfficialNewItemUids([row],before.rows);
       rOfficialAssertItemAssignments(uids,null,before.officialDocumentItemNumbers,'before');
       await rpc('merge',[row]);
       const after=await rpc('read');
       rOfficialAssertItemAssignments([row.uid],after.rows,after.officialDocumentItemNumbers,'after');
       localStorage.setItem('fixture-confirmed',JSON.stringify(after.rows.find(x=>x.uid===row.uid)));
       localStorage.removeItem('fixture-pending');out.textContent='verified';
      }catch(e){out.textContent='unconfirmed';}
     };
    },{key:pageKeys[i],row:make('browser-new-'+i)});
   }
   await install();clients.push({page,context,install});
  }
  await Promise.all(clients.map(c=>c.page.locator('#save').click()));
  for(const c of clients)await c.page.waitForFunction(()=>document.querySelector('#state').textContent==='verified');
  const stored=await Promise.all(clients.map(c=>c.page.evaluate(()=>JSON.parse(localStorage.getItem('fixture-confirmed')))));
  assert.deepEqual(stored.map(r=>String(r.項次)).sort(),['5','6']);assert.equal(merges,2);
  for(const [i,c] of clients.entries()){
   await c.page.reload();await c.install();
   const read=await c.page.evaluate(()=>window.fixtureRead());
   assert.equal(read.officialDocumentItemNumbers,true);
   assert.equal(String(read.rows.find(r=>r.uid===stored[i].uid).項次),String(stored[i].項次));
   assert.equal(await c.page.evaluate(()=>localStorage.getItem('fixture-pending')),null);
   assert.equal(await c.page.evaluate(({uids,raw})=>{try{window.fixtureCheck(uids,raw,true);return true;}catch{return false;}},{uids:[stored[i].uid],raw:read.rows}),true);
   for(const bad of [[],[{...stored[i],項次:''}],[stored[i],{...stored[i],uid:'collision'}]]){
    assert.equal(await c.page.evaluate(({uid,raw})=>{try{window.fixtureCheck([uid],raw,true);return true;}catch{return false;}},{uid:stored[i].uid,raw:bad}),false);
   }
   await c.context.close();
  }
  assert.equal(external,0);
  console.log('PASS real Chromium two independent contexts, both page item helpers, actual Worker HTTP, reload/readback, invalid assignment refusal; external requests=0');
 }finally{await browser.close();globalThis.fetch=originalFetch;sql.close();}
})().catch(e=>{console.error('Official browser fixture failed:',e.message);process.exitCode=1;});

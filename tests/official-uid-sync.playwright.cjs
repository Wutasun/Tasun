'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {DatabaseSync}=require('node:sqlite');
const {createHash}=require('node:crypto');
const {chromium}=require('playwright');
const origin='https://official-uid-sync.fixture.invalid',resourceKey='official-documents';
const paths=['汐東收發文明細表.html','汐東收發文登錄表.html','汐東文件統計表.html','汐東文件管理表.html'];
const sources=paths.map(p=>fs.readFileSync(path.resolve(__dirname,'..',p),'utf8'));
function cut(src,name,end='\n'){const a=src.indexOf('function '+name+'('),b=src.indexOf(end,a);assert.ok(a>=0&&b>a,name);return src.slice(a,b);}
const deps='const norm=v=>String(v??"").trim(),normalizeText=norm,r706Text=norm,summaryNormalize=norm,field=(r,k)=>r?.[k],summaryField=field,FIELDS={docNo:"文號",docDate:"日期",receiveDate:"收文日期"},SUMMARY_FIELDS={docNo:"文號"},r774HashText=x=>x,r772TimeMs=Number,r858TimeMs=v=>Number(v||0),r775TimeMs=r858TimeMs,r775StableSignature=JSON.stringify,r775DeletedBool=Boolean,r774Boolean=Boolean,rOfficialItemCompare=(a,b)=>Number(a.項次)-Number(b.項次),ensureRow=r=>structuredClone(r),normalizeRow=ensureRow,r858MigrateLegacyClearedPrimaryDocNo=r=>r,r772ChooseIncoming=(a,b)=>!a||b.updatedAt>a.updatedAt||b.updatedAt===a.updatedAt&&b.rev>=a.rev,r773CompareRowsDeterministic=()=>0;';
const pageCode=sources.map((s,i)=>{
 const key=i===3?'summaryLogicalKey':'logicalKey',d=i===3?'summaryDedupe':'dedupe';
 const identity=i===0?cut(s,key,'\n// UID scope:'):cut(s,key);
 const dedupe=i===0?cut(s,d,'\nconst R680_SENT_SUMMARY_CACHE_KEY'):cut(s,d);
 let extra='';
 if(i<3)extra=cut(s,'rOfficialUidScope','\nfunction rOfficialAssertUidScope')+'\n'+cut(s,'r859EntryMatchesRow')+'\n'+cut(s,'r860ResolutionGroupKeys');
 else extra=cut(s,'summaryPersistLocal');
 if(i<2){const p=i===0?'r865PureWorker':'r865RegisterPureWorker',k=i===0?'r865PureWorkerLogicalKey':'r865RegisterPureLogicalKey';extra+='\n'+[k,p+'RowClone',p+'IncomingWins',p+'Rows'].map(n=>cut(s,n)).join('\n')+'\nwindow.rawProjection='+p+'Rows;';}
 return deps+'\n'+identity+'\n'+dedupe+'\n'+extra+'\nwindow.fixtureDedupe='+d+';';
});
const make=(uid,doc,item,deleted=false)=>({uid,文號:doc,項次:String(item),主旨:'fictional',rev:100,updatedAt:1700000000000,deleted});
const baseline=[...Array.from({length:31},(_,i)=>make('u'+i,'DOC-'+i,i+1)),...Array.from({length:3},(_,i)=>({...make('dup'+i,'SAME',32+i),文號__url:'https://example.invalid/fixture-'+i+'.pdf'})),...Array.from({length:149},(_,i)=>make('hist'+i,i===0?'SAME':'OLD-'+i,i+100,true))];
(async()=>{
 const {default:worker}=await import('../tasun-api/worker_tasun.js');
 const sql=new DatabaseSync(':memory:');
 const DB={prepare(q){function stmt(a){return {bind:(...v)=>stmt(v),all:async()=>({results:sql.prepare(q).all(...a)}),first:async()=>sql.prepare(q).get(...a)??null,run:()=>({success:true,meta:{changes:Number(sql.prepare(q).run(...a).changes)}})};}return stmt([]);},async batch(stmts){sql.exec('BEGIN');try{const r=stmts.map(s=>s.run());sql.exec('COMMIT');return r;}catch(e){sql.exec('ROLLBACK');throw e;}}};
 const env={DB,AUTH_SECRET:'fictional-uid-browser-signing-key-not-for-deployment',CORS_ALLOW_ORIGINS:origin,TASUN_OFFICIAL_ATTACHMENT_PROTECT:'1',TASUN_OFFICIAL_ITEM_NUMBERS:'1'};
 const originalFetch=globalThis.fetch;
 let external=0,merges=0,reads=0;
 globalThis.fetch=async()=>{external++;throw Error('Unexpected external API');};
 const workerCall=(url,body,token)=>worker.fetch(new Request(origin+url,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)}),env);
 const browser=await chromium.launch({headless:true});
 try{
  assert.equal((await workerCall('/api/tasun/login',{})).status,400);
  const username='uid-browser-fixture',password='fictional-uid-browser-password';
  sql.prepare('INSERT INTO tasun_users(username,pass_hash,role,enabled) VALUES(?,?,?,1)').run(username,createHash('sha256').update(password).digest('hex'),'write');
  sql.prepare('INSERT INTO tasun_auth(username,role) VALUES(?,?)').run(username,'write');
  for(const row of baseline)sql.prepare('INSERT INTO tasun_rows(resourceKey,uid,data,updatedAt,rev,deleted) VALUES(?,?,?,?,?,?)').run(resourceKey,row.uid,JSON.stringify(row),row.updatedAt,row.rev,Number(row.deleted));
  const login=await workerCall('/api/tasun/login',{username,password});assert.equal(login.status,200);const token=(await login.json()).token;assert.ok(token);
  const contexts=[];
  for(let i=0;i<4;i++){
   const context=await browser.newContext({serviceWorkers:'block',viewport:i%2?{width:390,height:844}:{width:1280,height:800}});
   contexts.push(context);
   await context.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.origin!==origin){external++;return route.abort();}
    if(url.pathname==='/'&&req.method()==='GET')return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><main>UID fixture</main>'});
    if(!['/api/tasun/read','/api/tasun/merge'].includes(url.pathname)||req.method()!=='POST'){external++;return route.abort();}
    const body=req.postDataJSON();assert.equal(body.resourceKey,resourceKey);
    if(url.pathname.endsWith('/merge'))merges++;else reads++;
    const response=await workerCall(url.pathname,body,token);
    return route.fulfill({status:response.status,contentType:'application/json',body:await response.text()});
   });
   const page=await context.newPage();await page.goto(origin+'/');await page.addScriptTag({content:pageCode[i]});
   const result=await page.evaluate(async i=>{
    const rpc=async(mode,rows)=>{const r=await fetch('/api/tasun/'+mode,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({resourceKey:'official-documents',pageKey:i===1?'xidong-official-doc-register':'xidong-official-doc-detail',...(rows?{payload:{db:rows}}:{})})});return{status:r.status,data:await r.json()};};
    window.fixtureRpc=rpc;
    const {status,data}=await rpc('read');if(status!==200||data.ok!==true)throw Error('fixture read failed');
    const remote=data.rows,prior=remote.filter(r=>!['dup1','dup2'].includes(r.uid)),before=JSON.stringify(remote);
    const visible=fixtureDedupe(remote,true),active=visible.filter(r=>!r.deleted),raw=window.rawProjection?rawProjection(remote,'fixture'):null;
    const scope=i<3?rOfficialUidScope(prior,remote,[]):null,foreign=i<3?rOfficialUidScope([{uid:'foreign',文號:'SAME'}],remote,[]):null,unbound=i<3?rOfficialUidScope(prior,remote,[{rowKey:'doc::same'}]):null;
    const wrong=i<3?r859EntryMatchesRow({rowUid:'dup0',rowKey:'doc::same'},remote.find(r=>r.uid==='dup1')):null;
    const priorCache='fixture-preserve-mirror';localStorage.setItem('tasun_official_documents_rows_v1',priorCache);
    if(i===3)summaryPersistLocal(remote);
    return {total:remote.length,active:active.length,visible:visible.length,same:active.filter(r=>r.文號==='SAME').length,raw:raw?.length??null,scope,foreign,unbound,wrong,untouched:before===JSON.stringify(remote),cache:localStorage.getItem('tasun_official_documents_rows_v1')===priorCache};
   },i);
   assert.equal(result.total,183);assert.equal(result.active,34);assert.equal(result.visible,i===3?34:183);assert.equal(result.same,3);assert.equal(result.untouched,true);assert.equal(result.cache,true);
   if(i<2)assert.equal(result.raw,183);
   if(i<3){assert.equal(result.scope,'');assert.equal(result.foreign,'LOCAL_UID_DOCUMENT_CONFLICT');assert.equal(result.unbound,'JOURNAL_UID_UNCONFIRMED');assert.equal(result.wrong,false);}
   if(i===0){
    const writes=await page.evaluate(async()=>{
     const before=(await fixtureRpc('read')).data.rows;
     const target=before.find(r=>r.uid==='dup0'),next={...target,主旨:'fictional approved edit',updatedAt:Date.now(),rev:Number(target.rev)+1};
     const accepted=await fixtureRpc('merge',[next]);const after=(await fixtureRpc('read')).data.rows,stored=after.find(r=>r.uid===target.uid);
     const wrong={...stored,文號__url:'https://example.invalid/forbidden.pdf',updatedAt:stored.updatedAt+1000,rev:Number(stored.rev)+1};
     const rejected=await fixtureRpc('merge',[wrong]);const final=(await fixtureRpc('read')).data.rows;
     const stable=(rows)=>JSON.stringify(rows.filter(r=>r.uid!==target.uid).sort((a,b)=>a.uid.localeCompare(b.uid)));
     return {accepted:accepted.status,rejected:rejected.status,error:rejected.data.error,sameOthers:stable(before)===stable(after),item:stored.項次===target.項次,link:stored.文號__url===target.文號__url,unchangedAfterReject:JSON.stringify(after)===JSON.stringify(final),total:final.length};
    });
    assert.deepEqual(writes,{accepted:200,rejected:409,error:'OFFICIAL_ATTACHMENT_BASE_REQUIRED',sameOthers:true,item:true,link:true,unchangedAfterReject:true,total:183});
   }
   console.log('PASS isolated Chromium UID '+paths[i]+'; active=34; same document UID=3; source rows=183; no external requests');
  }
  for(const c of contexts)await c.close();
  assert.equal(external,0);assert.equal(merges,2);assert.equal(reads,7);
  console.log('PASS actual Worker in-memory fixture: ordinary edit preserved other 182 rows, attachment alteration rejected, 4 independent Chromium contexts; external=0');
 }finally{await browser.close();globalThis.fetch=originalFetch;sql.close();}
})().catch(e=>{console.error('UID Chromium fixture failed:',e.message);process.exitCode=1;});

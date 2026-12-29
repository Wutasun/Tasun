'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const {ORIGIN,API,FILE,installGuard,isAllowedRequest,fieldProfile,buildDiagnosticPage}=require('../tools/official-a1-diagnostic.cjs');
(async()=>{
 const b=await chromium.launch({headless:true});
 try{
  const c=await b.newContext({serviceWorkers:'block'}),page=await c.newPage();
  const intercepted=[];
  await c.route('**/*',async route=>{
   const r=route.request(),u=new URL(r.url());
   if(u.origin===ORIGIN&&u.pathname==='/guard-fixture')return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset=utf-8><title>fixture</title>'});
   if(u.origin===API){intercepted.push({path:u.pathname,method:r.method()});return route.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':ORIGIN,'access-control-allow-credentials':'true'},body:'{"ok":true,"rows":[]}'});}
   return route.abort();
  });
  await page.goto(ORIGIN+'/guard-fixture');
  await page.addScriptTag({content:'('+installGuard.toString()+')('+JSON.stringify(ORIGIN)+','+JSON.stringify(API)+','+isAllowedRequest.toString()+','+fieldProfile.toString()+');'});
  const result=await page.evaluate(async api=>{
   const diag=window.__TASUN_A1_READONLY_DIAGNOSTIC__;
   diag.captureInput(1,0,0,false,false,false,false);
   let failed=0;
   for(const [suffix,key] of [['merge','official-documents'],['merge','official-documents-dropdown-options'],['auth/upsert','official-documents'],['read','other']]){
    try{await fetch(api+'/api/tasun/'+suffix,{method:'POST',body:JSON.stringify({resourceKey:key})});}catch(_){failed++;}
   }
   try{await fetch('https://tasun-worker.wutasun.workers.dev/api/tasun/read',{method:'POST',body:'{"resourceKey":"official-documents"}'});}catch(_){failed++;}
   try{new XMLHttpRequest();}catch(_){failed++;}
   const read=await fetch(api+'/api/tasun/read',{method:'POST',body:'{"resourceKey":"official-documents"}'});
   return {failed,read:read.ok,summary:diag.summary()};
  },API);
  assert.equal(result.failed,6);assert.equal(result.read,true);
  assert.deepEqual(intercepted,[{path:'/api/tasun/read',method:'POST'}]);
  assert.equal(result.summary.readRequests,1);
  console.log('A1_TRANSPORT_GUARD_PASS');
  await c.close();
  // Verify the full generated HTML is never executed on a wrong origin, and
  // the exact-origin parser installs its guard ahead of application scripts.
  const full=buildDiagnosticPage(fs.readFileSync(path.resolve(__dirname,'..',FILE),'utf8'));
  const d=await b.newContext({serviceWorkers:'block'}),p=await d.newPage();
  const stages=[],errors={page:0,console:0};let writes=0,allowedReads=0,documents=0;
  const markers=new Set(['A1_WRONG_ORIGIN','A1_WRAPPER_ALLOWED','A1_WRAPPER_PAYLOAD_READY','A1_WRAPPER_LOAD_FAILED','A1_GUARD_READY']);
  p.on('console',msg=>{if(markers.has(msg.text()))stages.push(msg.text());else if(msg.type()==='error')errors.console++;});
  p.on('pageerror',()=>errors.page++);
  // Synthetic session only: same fixture semantics as the #906 full page
  // test. Never alter the application login checks or use a real credential.
  await d.addInitScript(({origin,file})=>{
   if(location.origin!==origin)return;
   const user='a1-synthetic-user',at=Date.now();
   sessionStorage.setItem('tasunCurrentUser_v1',JSON.stringify({user,username:user,role:'write',at,token:'fictional-a1-fixture-token'}));
   sessionStorage.setItem('tasunIndexLoginVerifiedAt_v1',String(at));
   sessionStorage.setItem('tasunIndexLoginVerifiedUser_v1',user);
   sessionStorage.setItem('tasunIndexSessionAuthed_v2','1');
   sessionStorage.setItem('tasun_direct_open_verified_r710::'+file,JSON.stringify({ok:true,user,at}));
  },{origin:ORIGIN,file:FILE});
  await d.route('**/*',async route=>{
   const r=route.request(),u=new URL(r.url()),method=r.method(),name=decodeURIComponent(u.pathname.slice(1));
   if([ORIGIN,'https://wrong-origin.invalid'].includes(u.origin)&&name===FILE&&method==='GET'){documents++;return route.fulfill({contentType:'text/html; charset=utf-8',body:full});}
   if(u.origin===ORIGIN&&method==='GET'&&/^[a-z0-9_-]+\.(js|css|json)$/i.test(name)){
    const file=path.resolve(__dirname,'..',name);
    if(fs.existsSync(file)&&fs.statSync(file).isFile())return route.fulfill({path:file});
   }
   if(u.origin===API){
    const cors={'access-control-allow-origin':ORIGIN,'access-control-allow-credentials':'true','access-control-allow-methods':'POST,GET,HEAD,OPTIONS','access-control-allow-headers':r.headers()['access-control-request-headers']||'content-type,authorization'};
    if(method==='OPTIONS')return route.fulfill({status:204,headers:cors,body:''});
    let key;try{key=JSON.parse(r.postData()||'{}').resourceKey;}catch(_){}
    if(isAllowedRequest(ORIGIN,API,u,method,key)){
     allowedReads++;
     return route.fulfill({status:200,headers:cors,contentType:'application/json',body:JSON.stringify({ok:true,resourceKey:key,rows:[],user:'a1-synthetic-user',role:'write'})});
    }
   }
   if(method!=='GET'&&method!=='HEAD')writes++;
   return route.abort();
  });
  const stamp=fs.readFileSync(path.resolve(__dirname,'..',FILE),'utf8').match(/"BUILD":"([^"]+)"/)?.[1];
  assert.ok(stamp,'fixture build');
  await p.goto('https://wrong-origin.invalid/'+encodeURIComponent(FILE));
  assert.equal(await p.evaluate(()=>!!window.__TASUN_A1_READONLY_DIAGNOSTIC__),false);
  assert.ok(stages.includes('A1_WRONG_ORIGIN'),'wrong-origin wrapper must reject');
  await p.goto(ORIGIN+'/'+encodeURIComponent(FILE)+'?v='+encodeURIComponent(stamp)+'&_from=xidong-doc-manager',{waitUntil:'domcontentloaded'});
  let ready=false;
  try{
   await p.waitForFunction(()=>window.__TASUN_A1_READONLY_DIAGNOSTIC__?.summary().active===true,null,{timeout:10000});
   ready=true;
  }catch(_){}
  // Never print page errors, URLs, source, response/payload or session values.
  console.log('A1_BOOT_EVIDENCE '+JSON.stringify({stages,errors,ready,writes,allowedReads,documents}));
  assert.equal(ready,true,'generated page guard must be active');
  assert.ok(stages.includes('A1_WRAPPER_ALLOWED')&&stages.includes('A1_WRAPPER_PAYLOAD_READY')&&stages.includes('A1_GUARD_READY'),'ordered wrapper and guard evidence');
  assert.ok(stages.indexOf('A1_WRAPPER_ALLOWED')<stages.indexOf('A1_WRAPPER_PAYLOAD_READY')&&stages.indexOf('A1_WRAPPER_PAYLOAD_READY')<stages.indexOf('A1_GUARD_READY'),'guard initialization order');
  assert.equal(writes,0,'no unapproved write reached route');
  await d.close();
  console.log('A1 isolated Chromium guard and origin tests PASS; no real network');
 }finally{await b.close();}
})().catch(e=>{console.error('A1 browser fixture failed: '+e.message);process.exitCode=1;});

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
  await c.close();
  // Verify the full generated HTML is never executed on a wrong origin, and
  // the exact-origin parser installs its guard ahead of application scripts.
  const full=buildDiagnosticPage(fs.readFileSync(path.resolve(__dirname,'..',FILE),'utf8'));
  const d=await b.newContext({serviceWorkers:'block'}),p=await d.newPage();let writes=0;
  await d.route('**/*',async route=>{
   const u=new URL(route.request().url()),method=route.request().method();
   if([ORIGIN,'https://wrong-origin.invalid'].includes(u.origin)&&decodeURIComponent(u.pathname)==='/'+FILE&&method==='GET')return route.fulfill({contentType:'text/html; charset=utf-8',body:full});
   if(method!=='GET'&&method!=='HEAD')writes++;
   return route.abort();
  });
  await p.goto('https://wrong-origin.invalid/'+encodeURIComponent(FILE));
  assert.equal(await p.evaluate(()=>!!window.__TASUN_A1_READONLY_DIAGNOSTIC__),false);
  await p.goto(ORIGIN+'/'+encodeURIComponent(FILE),{waitUntil:'domcontentloaded'});
  await p.waitForFunction(()=>window.__TASUN_A1_READONLY_DIAGNOSTIC__?.summary().active===true,{timeout:5000});
  assert.equal(writes,0,'no unapproved write reached route');
  await d.close();
  console.log('A1 isolated Chromium guard and origin tests PASS; no real network');
 }finally{await b.close();}
})().catch(e=>{console.error('A1 browser fixture failed: '+e.message);process.exitCode=1;});

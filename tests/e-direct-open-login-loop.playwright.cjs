'use strict';
const fs=require('node:fs');
const path=require('node:path');
function extract(source,marker){const at=source.indexOf(marker);if(at<0)throw Error("missing script");const start=source.indexOf(">",source.lastIndexOf("<script",at))+1;return source.slice(start,source.indexOf("</script>",at));}
const homeScript=extract(fs.readFileSync(path.resolve(__dirname,'..','index.html'),'utf8'),'if(window.__TASUN_DIRECT_OPEN_LOGIN_RETURN_R458__)');
const materialScript=extract(fs.readFileSync(path.resolve(__dirname,'..','捷運汐止東湖線-材料查驗管控表.html'),'utf8'),'if(window.__TASUN_DIRECT_OPEN_LOGIN_GUARD_R560__)');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
// Real Chromium, fully intercepted fixture routes. No live credentials, no network API, no deployment.
const origin='https://tasun-e-fixture.invalid';
const file='捷運汐止東湖線-材料查驗管控表';
const documentFor=code=>'<!doctype html><meta charset="utf-8"><script>'+code+'</script><main>fixture</main>';
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  for(const prefix of ['/','/Tasun/'])for(const role of ['admin','write','read'])for(const ext of ['', '.html']){
   const context=await browser.newContext({serviceWorkers:'block'});
   try{
    await context.route('**/*',async route=>{
     const u=new URL(route.request().url());
     if(u.origin!==origin)return route.abort();
     const name=decodeURIComponent(u.pathname);
     if(name===prefix||name===prefix+'index.html')return route.fulfill({contentType:'text/html',body:documentFor(homeScript)});
     if(name===prefix+file||name===prefix+file+'.html')return route.fulfill({contentType:'text/html',body:documentFor(materialScript)});
     return route.abort();
    });
    const page=await context.newPage();
    const target=prefix+encodeURIComponent(file+ext)+'?v=qa';
    await page.goto(origin+prefix+'?next='+encodeURIComponent(target));
    await page.evaluate(role=>sessionStorage.setItem('tasunCurrentUser_v1',JSON.stringify({user:'qa-synthetic',role})),role);
    await Promise.all([page.waitForURL(u=>decodeURIComponent(u.pathname)===prefix+file+ext),page.evaluate(()=>{window.__TASUN_CONSUME_PENDING_DIRECT_TARGET_R458__();})]);
    assert.equal(await page.evaluate(()=>window.__TASUN_AUTH_DIRECT_OPEN_VERIFIED_R560__),true);
    assert.equal(await page.evaluate(()=>!!window.__TASUN_AUTH_BLOCKED__),false);
    await page.reload();
    assert.equal(await page.evaluate(()=>window.__TASUN_AUTH_DIRECT_OPEN_VERIFIED_R560__),true);
    console.log('PASS F Chromium fixture '+prefix+' '+role+' '+(ext||'extensionless'));
   }finally{await context.close();}
  }
  const cold=await browser.newContext({serviceWorkers:'block'});
  try{
   await cold.route('**/*',async route=>{const u=new URL(route.request().url());if(u.origin!==origin)return route.abort();const name=decodeURIComponent(u.pathname);if(name==='/index.html'||name==='/')return route.fulfill({contentType:'text/html',body:documentFor(homeScript)});if(name==='/'+file)return route.fulfill({contentType:'text/html',body:documentFor(materialScript)});return route.abort();});
   const page=await cold.newPage();await page.goto(origin+'/'+encodeURIComponent(file));await page.waitForURL(u=>u.pathname==='/index.html'&&u.searchParams.has('next'));console.log('PASS E Chromium cold direct open denied');
  }finally{await cold.close();}
  // Staging origin is only a fixture: intercept every request before any network
  // access. Deliberately invalidate the child entry ticket to reproduce a bounce.
  const stagingOrigin='https://qa.tasun-g3-pr104-preview.pages.dev';
  const loop=await browser.newContext({serviceWorkers:'block'});
  try{
   let homeLoads=0,childLoads=0;
   await loop.route('**/*',async route=>{
    const u=new URL(route.request().url());
    if(u.origin!==stagingOrigin)return route.abort();
    const name=decodeURIComponent(u.pathname);
    if(name==='/'||name==='/index.html'){
     homeLoads++;
     return route.fulfill({contentType:'text/html',body:documentFor(homeScript)});
    }
    if(name==='/'+file||name==='/'+file+'.html'){
     childLoads++;
     const invalidate='sessionStorage.removeItem("tasun_direct_open_verified_r458::'+file+'.html");sessionStorage.removeItem("tasunIndexLoginVerifiedAt_v1");';
     return route.fulfill({contentType:'text/html',body:documentFor(invalidate+materialScript)});
    }
    return route.abort();
   });
   const page=await loop.newPage();
   page.on('dialog',dialog=>dialog.dismiss());
   await page.goto(stagingOrigin+'/?next='+encodeURIComponent('/'+encodeURIComponent(file)));
   await page.evaluate(()=>sessionStorage.setItem('tasunCurrentUser_v1',JSON.stringify({user:'qa-synthetic',role:'write'})));
   await page.evaluate(()=>{setTimeout(()=>window.__TASUN_CONSUME_PENDING_DIRECT_TARGET_R458__(),0);});
   await page.waitForFunction(()=>window.__TASUN_STAGING_LOGIN_RETURN_STOPPED__==='REPEATED_DIRECT_RETURN');
   assert.equal(await page.evaluate(()=>sessionStorage.getItem('tasunCurrentUser_v1')),null);
   assert.equal(new URL(page.url()).searchParams.has('next'),false);
   const result=await page.evaluate(()=>{
    sessionStorage.setItem('tasunCurrentUser_v1',JSON.stringify({user:'qa-synthetic',role:'write'}));
    return window.__TASUN_CONSUME_PENDING_DIRECT_TARGET_R458__();
   });
   assert.equal(result,false);
   assert.equal(childLoads,1);
   assert.equal(homeLoads,2);
   console.log('PASS Staging Chromium repeated forced login stops without granting authentication');
  }finally{await loop.close();}
 }finally{await browser.close();}
})().catch(error=>{console.error('E browser fixture failed:',error.message);process.exitCode=1;});

'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.join(__dirname,'..'),page='捷運汐止東湖線-材料查驗管控表.html',origin='https://fix-material-dropbox-pkce-20.tasun-g3-pr104-preview.pages.dev';
function script(file,id){const html=fs.readFileSync(path.join(root,file),'utf8');const start=html.indexOf('<script id="'+id+'">');assert.ok(start>=0);return html.slice(html.indexOf('>',start)+1,html.indexOf('</script>',start));}
function store(){const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)};}
function fixture(){const sessionStorage=store(),localStorage=store();function run(source,url,referrer=''){const location=new URL(url),redirects=[];location.replace=v=>redirects.push(v);const document={referrer,cookie:'',readyState:'complete',documentElement:{classList:{add(){},remove(){}}},addEventListener(){}};const window={};const ctx={window,document,location,URL,sessionStorage,localStorage,Date,history:{replaceState(){}},setTimeout(){}};vm.runInNewContext(source,ctx);return {window,location,redirects};}return {sessionStorage,localStorage,run};}
const index=script('index.html','tasun-direct-open-login-return-r458'),guard=script(page,'tasun-direct-open-login-guard-r560');
test('R458 actual return script passes exact B2 target and R560 accepts same-tab ticket',()=>{
 const f=fixture(),target=origin+'/'+encodeURIComponent(page)+'?attachment_b2=1',login=new URL(origin+'/');login.searchParams.set('next',target);login.searchParams.set('_forceLogin','1');
 const a=f.run(index,login);f.sessionStorage.setItem('tasunCurrentUser_v1',JSON.stringify({user:'qa',role:'admin'}));f.sessionStorage.setItem('tasunBearerToken_v1','mock-only');
 assert.equal(a.window.__TASUN_CONSUME_PENDING_DIRECT_TARGET_R456__(),true);assert.equal(a.location.href,target);
 const b=f.run(guard,target,origin+'/');assert.equal(b.window.__TASUN_AUTH_DIRECT_OPEN_VERIFIED_R560__,true);assert.equal(b.redirects.length,0);
});
test('R560 rejects unauthenticated and foreign referrer without verified ticket',()=>{
 const target=origin+'/'+encodeURIComponent(page)+'?attachment_b2=1';
 const a=fixture();assert.equal(a.run(guard,target).redirects.length,1);
 const b=fixture();b.sessionStorage.setItem('tasunCurrentUser_v1',JSON.stringify({user:'qa',role:'admin'}));b.sessionStorage.setItem('tasunIndexLoginVerifiedAt_v1',String(Date.now()));b.sessionStorage.setItem('tasunIndexLoginVerifiedUser_v1','qa');assert.equal(b.run(guard,target,'https://example.invalid/').redirects.length,1);
});
test('R560 accepts recent same-tab root login stamp on B2 preview',()=>{
 const f=fixture();f.sessionStorage.setItem('tasunCurrentUser_v1',JSON.stringify({user:'qa',role:'admin'}));f.sessionStorage.setItem('tasunIndexLoginVerifiedAt_v1',String(Date.now()));f.sessionStorage.setItem('tasunIndexLoginVerifiedUser_v1','qa');
 assert.equal(f.run(guard,origin+'/'+encodeURIComponent(page)+'?attachment_b2=1',origin+'/').window.__TASUN_AUTH_DIRECT_OPEN_VERIFIED_R560__,true);
});

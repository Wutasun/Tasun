'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(require('node:path').resolve(__dirname,'../index.html'),'utf8');
const at=html.indexOf('if(window.__TASUN_DIRECT_OPEN_LOGIN_RETURN_R458__)');
const script=html.slice(html.indexOf('>',html.lastIndexOf('<script',at))+1,html.indexOf('</script>',at));
const file='捷運汐止東湖線-材料查驗管控表';
const marker='tasun_direct_return_attempt_v1';
function store(){const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)};}
function fixture({host='fixture.example.invalid',target=file,forced=false,prior=null,ss=store(),ls=store(),blockStorage=false}={}){
 const origin='https://'+host;
 const url=new URL('/',origin);url.searchParams.set('next','/'+encodeURIComponent(target));
 if(forced)url.searchParams.set('_forceLogin','1');
 if(prior)ss.setItem(marker,JSON.stringify(prior));
 const location={href:url.href,origin,hostname:host,protocol:'https:'};
 const window={alert:()=>{}};
 const document={cookie:'',getElementById:()=>null};
 const history={replaceState:(_a,_b,u)=>{location.href=u;}};
 if(blockStorage){const original=ss.setItem;ss.setItem=(k,v)=>{if(k===marker)throw Error('storage unavailable');original(k,v);};}
 vm.runInNewContext(script,{window,location,sessionStorage:ss,localStorage:ls,document,history,setTimeout:f=>f(),URL,Date,JSON});
 return {window,location,ss,ls,login:()=>ss.setItem('tasunCurrentUser_v1',JSON.stringify({user:'qa',role:'write'})),consume:()=>window.__TASUN_CONSUME_PENDING_DIRECT_TARGET_R458__()};
}
test('home return stops forced repeat for same canonical target without granting login',()=>{
 const first=fixture();first.login();assert.equal(first.consume(),true);
 const retry=fixture({ss:first.ss,ls:first.ls,forced:true,target:file+'.html'});
 assert.equal(retry.window.__TASUN_LOGIN_RETURN_STOPPED__,'REPEATED_DIRECT_RETURN');
 assert.equal(retry.ss.getItem('tasunCurrentUser_v1'),null);
 assert.equal(new URL(retry.location.href).searchParams.has('next'),false);
 retry.login();assert.equal(retry.consume(),false);
 assert.equal(new URL(retry.location.href).pathname,'/');
});
test('guard allows initial login, different target and expired attempt',()=>{
 for(const options of [{},{forced:true,target:'other.html',prior:{target:'https://fixture.example.invalid/'+file,at:Date.now()}},{forced:true,prior:{target:'https://fixture.example.invalid/'+file,at:Date.now()-121000}}]){
  const h=fixture(options);assert.equal(h.consume(),false);h.login();assert.equal(h.consume(),true);
 }
});
test('guard fails closed if attempt marker cannot be stored; forced logout never schedules a return',()=>{
 const h=fixture({blockStorage:true});h.login();assert.equal(h.consume(),false);
 assert.equal(new URL(h.location.href).pathname,'/');
 const start=html.indexOf('function forceLogoutAndShowLogin(msg)'),end=html.indexOf('function applyUser(',start);
 assert.ok(start>=0&&end>start);assert.doesNotMatch(html.slice(start,end),/CONSUME_PENDING_DIRECT_TARGET/);
});

test('same-origin guard applies to the production-shaped URL without touching real sites',()=>{
 const first=fixture({host:'wutasun.github.io'});first.login();assert.equal(first.consume(),true);
 const retry=fixture({host:'wutasun.github.io',ss:first.ss,ls:first.ls,forced:true,target:file+'.html'});
 assert.equal(retry.window.__TASUN_LOGIN_RETURN_STOPPED__,'REPEATED_DIRECT_RETURN');assert.equal(retry.ss.getItem('tasunCurrentUser_v1'),null);
});

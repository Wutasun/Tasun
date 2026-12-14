const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { webcrypto } = require('node:crypto');
if (!globalThis.crypto) globalThis.crypto = webcrypto;
const source = fs.readFileSync(path.join(__dirname, '..', 'tasun-api', 'worker_tasun.js'), 'utf8');
test('signed session follows current D1 authority and fails closed after revocation', async () => {
  const worker = (await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'))).default;
  const username = 'qa-fictional';
  const password = 'fictional-test-only';
  const pass_hash = Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(password))).toString('hex');
  const user = {username, role:'admin', enabled:1, pass_hash};
  let authority = {username, role:'admin', btn1:1, btn2:1, btn3:1, btn4:1, btn5:1};
  const env = {AUTH_SECRET:'synthetic-test-secret-not-used-in-any-deployment', DB:{
    prepare(sql) {
      return {bind(){return this;}, async all(){
        if (/FROM tasun_users/i.test(sql)) return {results:[user]};
        if (/FROM tasun_auth/i.test(sql)) return {results:authority?[authority]:[]};
        throw new Error('Unexpected query');
      }};
    },
    async batch(statements){return statements.map(()=>({results:[]}));}
  }};
  const login = await worker.fetch(new Request('https://example.invalid/api/tasun/login', {method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify({username,password})}),env);
  assert.equal(login.status,200);
  const {token} = await login.json();
  const me = () => worker.fetch(new Request('https://example.invalid/api/tasun/me',{headers:{authorization:'Bearer '+token}}),env);
  assert.equal((await (await me()).json()).role,'admin');
  authority = {...authority,role:'write',btn2:0,btn3:0,btn4:0,btn5:0};
  assert.equal((await (await me()).json()).role,'write');
  user.enabled = 0;
  assert.equal((await me()).status,401);
  user.enabled = 1;
  authority = null;
  assert.equal((await me()).status,401,'deleted authority must invalidate an existing session');
});

test('signed-only attachment session skips the browser bridge without reading an untrusted upload body', async () => {
  const {parseSession} = await import('data:text/javascript;base64,' + Buffer.from(source+'\nexport {parseSession};').toString('base64'));
  let clones=0;
  const request={headers:new Headers(),clone(){clones++;throw Error('unexpected body access');}};
  const env={TASUN_ALLOW_BROWSER_SESSION_BRIDGE:'1'};
  assert.equal(await parseSession(request,env,{allowAccessHeader:false,allowBrowserSessionBridge:false}),null);
  assert.equal(clones,0);
  assert.equal(await parseSession(request,env,{allowAccessHeader:false}),null);
  assert.equal(clones,1,'legacy session bridge behavior remains unchanged');
  assert.match(source,/const fresh = \(\) => requireSession\(request, env, \{ allowAccessHeader: false, allowBrowserSessionBridge: false \}\)/);
  assert.match(source,/requireSession: \(\) => requireSession\(request, env, \{ allowAccessHeader: false, allowBrowserSessionBridge: false \}\)/);
});
test('emergency material write hold blocks attachment API and material merge while allowing normal reads', async () => {
  const worker = (await import('data:text/javascript;base64,' + Buffer.from(source+'\n// hold fixture').toString('base64'))).default;
  const username='fixture-hold', password='fixture-password';
  const pass_hash=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(password))).toString('hex');
  const calls=[];
  const env={AUTH_SECRET:'synthetic-hold-fixture-secret-only',TASUN_MATERIAL_ATTACHMENT_ENABLED:'0',TASUN_MATERIAL_ATTACHMENT_WRITE_HOLD:'1',DB:{
    prepare(sql){return {bind(...args){calls.push({sql,args});return this;},async all(){
      if(/FROM tasun_users/i.test(sql))return {results:[{username,role:'write',enabled:1,pass_hash}]};
      if(/FROM tasun_auth/i.test(sql))return {results:[{username,role:'write'}]};
      if(/FROM tasun_rows/i.test(sql))return {results:[]};
      throw Error('unexpected query');
    },async first(){if(/SELECT json FROM tasun_store/i.test(sql))return null;throw Error('unexpected query');}};},
    async batch(statements){return statements.map(()=>({results:[]}));}
  }};
  const req=(path,body,token)=>new Request('https://example.invalid'+path,{method:'POST',headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});
  const login=await worker.fetch(req('/api/tasun/login',{username,password}),env);
  assert.equal(login.status,200);
  const {token}=await login.json();
  const resourceKey='sxdh-material-inspection-control';
  for(const flag of ['0','1']){
    env.TASUN_MATERIAL_ATTACHMENT_ENABLED=flag;
    const a=await worker.fetch(req('/api/tasun/material/attachment/upload',{},token),env);
    assert.equal(a.status,503);assert.equal((await a.json()).error,'MATERIAL_WRITE_HOLD');
    const b=await worker.fetch(req('/api/tasun/merge',{resourceKey,payload:{rows:[]}},token),env);
    assert.equal(b.status,503);assert.equal((await b.json()).error,'MATERIAL_WRITE_HOLD');
    const c=await worker.fetch(req('/api/tasun/read',{resourceKey},token),env);
    assert.equal(c.status,200);assert.equal((await c.json()).ok,true);
  }
  assert.equal(calls.some(x=>/INSERT INTO tasun_rows|UPDATE tasun_rows|INSERT INTO tasun_store|UPDATE tasun_store/i.test(x.sql)),false);
  delete env.TASUN_MATERIAL_ATTACHMENT_WRITE_HOLD;
  const disabled=await worker.fetch(req('/api/tasun/merge',{resourceKey:'fixture-other',payload:{rows:[]}},token),env);
  assert.equal(disabled.status,200);
});

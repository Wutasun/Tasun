const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {webcrypto}=require('node:crypto');
if (!globalThis.crypto) globalThis.crypto=webcrypto;
const source=fs.readFileSync(path.join(__dirname,'..','tasun-api','worker_tasun.js'),'utf8');
test('normalized roster and signed login agree; duplicates never grant authority', async()=>{
  const worker=(await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))).default;
  const password='fictional-test-only';
  const pass_hash=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(password))).toString('hex');
  const users=[{username:' qa ',role:'write',enabled:1,pass_hash}];
  const auth=[{username:' qa ',role:'write',btn1:1,btn2:0,btn3:0,btn4:0,btn5:0}];
  const env={AUTH_SECRET:'synthetic-test-secret-not-used-in-any-deployment',DB:{
    prepare(sql){return {sql, args:[],bind(...args){this.args=args;return this;},async all(){
      const rows=/FROM tasun_users/i.test(sql)?users:/FROM tasun_auth/i.test(sql)?auth:[];
      return {results:rows.filter(row=>!this.args.length||(/TRIM\(username\)/i.test(sql)?row.username.trim():row.username)===this.args[0])};
    },async first(){return (await this.all()).results[0]||null;}};},
    async batch(statements){return Promise.all(statements.map(s=>s.all()));}
  }};
  const request=(url,options)=>worker.fetch(new Request('https://example.invalid'+url,options),env);
  const login=()=>request('/api/tasun/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({username:'qa',password})});
  const roster=async()=> (await (await request('/api/auth/public')).json()).data.auth;
  let rows=await roster();
  assert.equal(rows.length,1);
  assert.equal(rows[0].user,'qa');
  assert.equal(rows[0].enabled,1);
  assert.equal(rows[0].btn2,0);
  const result=await login();
  assert.equal(result.status,200);
  const {token}=await result.json();
  const me=()=>request('/api/tasun/me',{headers:{authorization:'Bearer '+token}});
  assert.equal((await me()).status,200);
  auth.push({username:'qa',role:'admin',btn1:1,btn2:1,btn3:1,btn4:1,btn5:1});
  rows=await roster();
  assert.equal(rows.length,1);
  assert.equal(rows[0].enabled,0);
  assert.equal(rows[0].role,'read');
  assert.equal(rows[0].btn2,0);
  assert.equal((await login()).status,401);
  assert.equal((await me()).status,401);
  auth.pop();
  users.push({username:'qa',role:'write',enabled:0,pass_hash});
  assert.equal((await login()).status,401);
  assert.equal((await me()).status,401);
});

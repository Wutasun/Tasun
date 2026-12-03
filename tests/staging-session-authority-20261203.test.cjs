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

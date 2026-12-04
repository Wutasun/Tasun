const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '..', 'tasun-api', 'worker_tasun.js'), 'utf8');
async function loadWorker() {
  return (await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'))).default;
}
test('public roster uses only SELECT statements in one batch without schema initialization', async () => {
  const worker = await loadWorker();
  const batches = [];
  const env = { DB: {
    prepare(sql) {
      assert.match(sql.trim(), /^SELECT\b/i);
      return { sql, bind(){ return this; } };
    },
    async batch(statements) {
      batches.push(statements);
      return statements.map((_, i) => ({ results: i === 0 ? [{username:'qa', enabled:1, pass_hash:'synthetic-not-a-real-hash'}] : i === 1 ? [{username:'qa', role:'write', btn1:1, btn2:0, btn3:0, btn4:0, btn5:0}] : [] }));
    }
  }};
  const response = await worker.fetch(new Request('https://example.invalid/api/auth/public'), env);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.ok, true);
  assert.equal(batches.length, 1);
  assert.equal(batches[0].length, 8);
  assert.equal(body.data.auth[0].role, 'write');
  assert.equal(body.data.auth[0].btn1, 1);
  assert.equal(body.data.auth[0].btn2, 0);
  assert.ok(!JSON.stringify(body).includes('synthetic-not-a-real-hash'));
});
test('public roster rejects POST before accessing D1', async () => {
  const worker = await loadWorker();
  const response = await worker.fetch(new Request('https://example.invalid/api/auth/public', {method:'POST'}), {});
  assert.equal(response.status, 405);
});
test('health reports revision without touching D1', async () => {
  const worker = await loadWorker();
  const response = await worker.fetch(new Request('https://example.invalid/api/tasun/health'), {});
  assert.equal(response.status, 200);
  assert.equal((await response.json()).workerRevision, 'auth-roster-session-identity-cors-releaseguard-20261204-r6');
});

test('Staging Pages root and single-label preview pass CORS; unrelated origins do not', async () => {
  const worker = await loadWorker();
  const domain = 'tasun-g3-pr104-preview.pages.dev';
  const env = {STAGING_PREVIEW_CORS_PROJECT_DOMAIN:domain};
  for (const origin of ['https://'+domain, 'https://qa.'+domain]) {
    for (const method of ['GET','OPTIONS']) {
      const response = await worker.fetch(new Request('https://example.invalid/api/tasun/health',{method,headers:{Origin:origin}}),env);
      assert.equal(response.headers.get('Access-Control-Allow-Origin'),origin);
    }
  }
  for (const origin of ['http://'+domain,'https://'+domain+':8443','https://'+domain+'.example.invalid','https://a.b.'+domain,'https://unrelated.pages.dev']) {
    const response = await worker.fetch(new Request('https://example.invalid/api/tasun/health',{headers:{Origin:origin}}),env);
    assert.notEqual(response.headers.get('Access-Control-Allow-Origin'),origin);
  }
  const origin='https://'+domain;
  const productionLike = await worker.fetch(new Request('https://example.invalid/api/tasun/health',{headers:{Origin:origin}}),{});
  assert.notEqual(productionLike.headers.get('Access-Control-Allow-Origin'),origin);
});

test('Staging release is denied before any database or external dispatch access', async () => {
  const worker = await loadWorker();
  const cases = [
    ['https://example.invalid', {STAGING_PREVIEW_CORS_PROJECT_DOMAIN:'tasun-g3-pr104-preview.pages.dev'}],
    ['https://tasun-worker-staging.wutasun.workers.dev', {}]
  ];
  for (const [origin, config] of cases) {
    const env = {...config, get DB(){ throw Error('unexpected database access'); }, get GITHUB_TOKEN(){ throw Error('unexpected token access'); }};
    const health = await worker.fetch(new Request(origin+'/api/tasun/health'),env);
    assert.equal((await health.json()).autoVersionRelease,false);
    for (const role of ['admin','write','read']) {
      const response = await worker.fetch(new Request(origin+'/api/tasun/release-version',{method:'POST',headers:{'content-type':'application/json','x-tasun-role':role,'x-tasun-user':'synthetic'},body:JSON.stringify({ref:'main'})}),env);
      assert.equal(response.status,403);
      assert.equal((await response.json()).error,'STAGING_RELEASE_DISABLED');
    }
  }
  const health = await worker.fetch(new Request('https://example.invalid/api/tasun/health'),{});
  assert.equal((await health.json()).autoVersionRelease,true);
});

test('legacy aliases require unique active identity across raw users and authorities', async()=>{
 const worker=await loadWorker();
 const make=async(users,auth,keys)=>{
  const matrix={users:Object.fromEntries(keys.map(k=>[k,{'index.html':{btn1:true}}]))};
  const env={DB:{prepare(sql){return {sql,bind(){return this;}};},async batch(){return [users,auth,[],[],[],[{json:JSON.stringify(matrix)}],[],[]].map(results=>({results}));}}};
  const response=await worker.fetch(new Request('https://example.invalid/api/auth/public'),env);
  assert.equal(response.status,200);
  return (await response.json()).data.legacyMatrixAliases;
 };
 const u=(username,enabled=1)=>({username,enabled});
 const a=username=>({username,role:'write'});
 assert.deepEqual(await make([u('Example')],[a('Example')],['example']),[{name:'Example',key:'example'}]);
 assert.deepEqual(await make([u('Example'),u('example',0)],[a('Example')],['example']),[]);
 assert.deepEqual(await make([u('Example')],[a('Example'),a('example')],['example']),[]);
 assert.deepEqual(await make([u('Example'),u(' Example ')],[a('Example')],['example']),[]);
 assert.deepEqual(await make([u('Example',0)],[a('Example')],['example']),[]);
 assert.deepEqual(await make([u('Example')],[],['example']),[]);
 assert.deepEqual(await make([u('Example')],[a('Example')],['example','EXAMPLE']),[]);
 assert.deepEqual(await make([u('Example')],[a('Example')],['Example']),[]);
});

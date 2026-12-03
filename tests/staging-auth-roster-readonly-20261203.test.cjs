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
  assert.equal((await response.json()).workerRevision, 'auth-roster-session-authority-20261203-r2');
});

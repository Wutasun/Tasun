const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const index = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const worker = fs.readFileSync(path.join(ROOT, 'tasun-api', 'worker_tasun.js'), 'utf8');

function section(source, start, end) {
  const first = source.indexOf(start);
  assert.notEqual(first, -1, 'missing section start: ' + start);
  const last = source.indexOf(end, first);
  assert.notEqual(last, -1, 'missing section end: ' + end);
  return source.slice(first, last);
}

test('production and Staging pages cannot be redirected by a stale browser API override', () => {
  const source = section(index, 'function isStagingPagesHost(', 'function getSharedWorkerToken(){');
  const makeResolver = (hostname, override) => new Function(
    'location', 'localStorage',
    source + '; return getApiBaseLocked;'
  )({ hostname }, { getItem(){ return override; } });

  assert.equal(
    makeResolver('wutasun.github.io', 'https://tasun-worker-staging.wutasun.workers.dev')(),
    'https://tasun-worker.wutasun.workers.dev'
  );
  assert.equal(
    makeResolver('tasun-auth-roster-preview.tasun-g3-pr104-preview.pages.dev', 'https://wrong.example')(),
    'https://tasun-worker-staging.wutasun.workers.dev'
  );
  assert.equal(
    makeResolver('localhost', 'https://custom-worker.example/')(),
    'https://custom-worker.example'
  );
});

test('account roster sync tolerates measured cold Worker latency without changing authority', () => {
  assert.match(index, /const AUTH_TABLE_SYNC_TIMEOUT_MS = 30000;/);
  assert.match(index, /D1 reads are now batched/);
  assert.ok(index.includes("return 'https://tasun-worker.wutasun.workers.dev'"));
});

test('auth snapshot and cold initialization batch D1 round trips', () => {
  const snapshot = section(worker, 'async function buildAuthTableData(env) {', 'async function saveAuthTableData');
  const schema = section(worker, 'async function ensureSchema(env) {', 'async function seedDefaultUsers(env) {');
  const seed = section(worker, 'async function seedDefaultUsers(env) {', 'async function requireReleaseAdmin');
  assert.ok(snapshot.includes('await env.DB.batch(['));
  assert.ok(snapshot.includes('STORE_KEYS.permMatrix'));
  assert.ok(snapshot.includes('readStoreSnapshot(permMatrixResult'));
  assert.ok(!snapshot.includes('storeGetJson(env, STORE_KEYS.'));
  assert.ok(schema.includes('await env.DB.batch(['));
  assert.ok(seed.includes('await env.DB.batch(statements)'));
});

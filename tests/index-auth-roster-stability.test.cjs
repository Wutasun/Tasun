const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const index = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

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

test('account roster sync timeout covers the observed production Worker response time', () => {
  assert.match(index, /const AUTH_TABLE_SYNC_TIMEOUT_MS = 15000;/);
  assert.match(index, /The production public snapshot can take several seconds end-to-end/);
  assert.match(index, /if\(host === 'wutasun\.github\.io'\)\s*\{\s*return 'https:\/\/tasun-worker\.wutasun\.workers\.dev';\s*\}/);
});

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

function loadRetryHelpers(delays) {
  const source = section(
    index,
    'const AUTH_TABLE_SYNC_RETRY_DELAYS_MS = [400, 1200, 3000];',
    'function scheduleAuthTableRecoveryRetry(){'
  );
  const timeout = (callback, delay) => {
    delays.push(delay);
    queueMicrotask(callback);
    return delays.length;
  };
  return new Function('TypeError', 'setTimeout', source + '; return { isRetryableAuthTableFetchError, fetchAuthTableSnapshotWithRetry };')(TypeError, timeout);
}

test('auth roster retries transient browser fetch errors and Worker 5xx with backoff', async () => {
  const delays = [];
  const { fetchAuthTableSnapshotWithRetry } = loadRetryHelpers(delays);
  let calls = 0;
  const result = await fetchAuthTableSnapshotWithRetry(async () => {
    calls += 1;
    if (calls === 1) throw new TypeError('Failed to fetch');
    if (calls === 2) return { ok: false, status: 503 };
    return { ok: true, status: 200, json: { ok: true } };
  });

  assert.equal(calls, 3);
  assert.deepEqual(delays, [400, 1200]);
  assert.equal(result.status, 200);
});

test('auth roster retry remains bounded and does not retry non-network errors', async () => {
  const delays = [];
  const { fetchAuthTableSnapshotWithRetry } = loadRetryHelpers(delays);
  let calls = 0;
  await assert.rejects(fetchAuthTableSnapshotWithRetry(async () => {
    calls += 1;
    throw new TypeError('Failed to fetch');
  }), /Failed to fetch/);
  assert.equal(calls, 4);
  assert.deepEqual(delays, [400, 1200, 3000]);

  calls = 0;
  await assert.rejects(fetchAuthTableSnapshotWithRetry(async () => {
    calls += 1;
    throw new Error('permission data invalid');
  }), /permission data invalid/);
  assert.equal(calls, 1);
});

test('failed transient sync schedules one recovery pass and online reconnect can retry', () => {
  const recovery = section(index, 'function scheduleAuthTableRecoveryRetry(){', 'function syncAuthTableFromAuthority(){');
  const online = section(index, "window.addEventListener('online', function(){", 'function loadScriptOnce(');

  assert.match(index, /const AUTH_TABLE_RECOVERY_RETRY_DELAY_MS = 5000;/);
  assert.match(recovery, /authTableRecoveryRetryUsed/);
  assert.match(recovery, /if\(!authTableAuthorityReady\) void syncAuthTableFromAuthority\(\)/);
  assert.match(online, /authTableRecoveryRetryUsed = false/);
  assert.match(online, /void syncAuthTableFromAuthority\(\)/);
});

function publicFetchHarness(scenario) {
  const source = section(index, 'async function d1GetPublicJson(path){', 'function mergeAuthorityAuthToLocal');
  let abortCallback, cleared = 0;
  const get = new Function('getApiBaseLocked', 'AbortController', 'setTimeout', 'clearTimeout', 'AUTH_TABLE_SYNC_TIMEOUT_MS', 'fetch', source + '; return d1GetPublicJson;')(
    () => 'https://fixture.invalid', AbortController,
    (fn, ms) => { assert.equal(ms, 30000); abortCallback = fn; return 1; },
    () => { cleared++; }, 30000,
    async (url, options) => {
      assert.equal(url, 'https://fixture.invalid/api/auth/public');
      assert.equal(options.credentials, 'omit');
      assert.equal(options.cache, 'no-store');
      if (scenario === 'headers') { abortCallback(); throw new DOMException('Aborted', 'AbortError'); }
      return { ok: true, status: 200, json: async () => {
        if (scenario === 'body') { abortCallback(); throw new DOMException('Aborted', 'AbortError'); }
        if (scenario === 'invalid') throw new SyntaxError('bad json');
        return {ok:true};
      }};
    });
  return { get: () => get('/api/auth/public'), cleared: () => cleared };
}
test('roster request and body timeout are retryable and clear their timers', async () => {
  for (const scenario of ['headers', 'body']) {
    const h = publicFetchHarness(scenario);
    await assert.rejects(h.get(), e => e.authTableRetryable === true && e.authTableTimeout === true);
    assert.equal(h.cleared(), 1);
  }
  const invalid = publicFetchHarness('invalid');
  assert.equal((await invalid.get()).json, null);
  assert.equal(invalid.cleared(), 1);
});
test('roster timeout recovers once and repeated timeout stops within two attempts', async () => {
  const delays = [];
  const { fetchAuthTableSnapshotWithRetry } = loadRetryHelpers(delays);
  let calls = 0;
  const result = await fetchAuthTableSnapshotWithRetry(async () => {
    if (++calls === 1) return publicFetchHarness('body').get();
    return publicFetchHarness('success').get();
  });
  assert.equal(result.status, 200);
  assert.equal(calls, 2);
  assert.deepEqual(delays, [400]);
  calls = 0; delays.length = 0;
  await assert.rejects(fetchAuthTableSnapshotWithRetry(async () => {
    calls++;
    return publicFetchHarness('headers').get();
  }), e => e.authTableTimeout === true);
  assert.equal(calls, 2);
  assert.deepEqual(delays, [400]);
  assert.match(index, /isRetryableAuthTableFetchError\(e\) && !e.authTableTimeout\) scheduleAuthTableRecoveryRetry\(\)/);
});
test('roster forbidden response stays fail-closed and is not retried', async () => {
  const delays = [];
  const { fetchAuthTableSnapshotWithRetry } = loadRetryHelpers(delays);
  let calls = 0;
  const result = await fetchAuthTableSnapshotWithRetry(async () => { calls++; return {ok:false,status:403}; });
  assert.equal(result.status,403);
  assert.equal(calls,1);
  assert.deepEqual(delays,[]);
});

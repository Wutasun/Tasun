'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process');
const src=fs.readFileSync(path.join(__dirname,'..','.github/workflows/deploy-tasun-pages-staging.yml'),'utf8');
const branch='refs/heads/test/r1263-attachment-delta-scope',sha='a'.repeat(40);
const pre=src.slice(src.indexOf('  check-preview-isolation:'),src.indexOf('  deploy-staging-preview:'));
const gate=src.slice(src.indexOf('      - name: Verify A18-1 exact candidate'),src.indexOf('      - name: Set up Node.js'));
const run=gate.split('        run: |\n')[1].split('          # A18-1 source gate:')[0].split('\n').map(line=>line.slice(10)).join('\n');
const valid={GITHUB_REF:branch,GITHUB_EVENT_NAME:'workflow_dispatch',CONFIRM_STAGING:'true',CONFIRM_ISOLATION:'true',EXPECTED_SHA:sha,GITHUB_SHA:sha};
test('A18-1 approved manual exact SHA gate passes only correct scope',()=>{
 const go=env=>spawnSync('bash',['-c',run],{env:{...process.env,...valid,...env},encoding:'utf8'}).status;
 assert.equal(go({}),0);
 for(const patch of [{GITHUB_REF:'refs/heads/main'},{GITHUB_EVENT_NAME:'push'},{CONFIRM_STAGING:'false'},{CONFIRM_ISOLATION:'false'},{EXPECTED_SHA:''},{EXPECTED_SHA:'b'.repeat(40)},{EXPECTED_SHA:'bad',GITHUB_SHA:'bad'}])assert.notEqual(go(patch),0,JSON.stringify(patch));
});
test('A18-1 requires read-only preflight before candidate deployment',()=>{
 assert.ok(pre.includes(branch)&&pre.includes('github.event_name == \'workflow_dispatch\'')&&pre.includes('github.sha == inputs.expected_sha')&&pre.includes('inputs.confirm_staging && inputs.confirm_isolation'));
 assert.match(pre,/permissions: \{\}/);assert.doesNotMatch(pre,/secrets\.|CLOUDFLARE_API_TOKEN/);
 assert.match(src,/needs: check-preview-isolation/);assert.match(src,/needs\.check-preview-isolation\.result == 'success'/);
 assert.match(pre,/autoVersionRelease/);assert.match(pre,/attachment preflight/);assert.match(pre,/Current alias does not match the approved #95 rollback manifest/);
 assert.match(src,/Preview changed since approved rollback baseline/);
 assert.ok(src.indexOf('Preview changed since approved rollback baseline')<src.indexOf('npx --yes wrangler@4 pages deploy'));
});
test('A18-1 preserves approved business bytes and excludes diagnostic artifacts',()=>{
 assert.ok(gate.includes('de98f0b825b84f142627a099e7d0efcac209f64a'));assert.match(gate,/git merge-base --is-ancestor/);
 assert.ok(gate.includes("git diff --exit-code")&&gate.includes(":(exclude).github/workflows/deploy-tasun-pages-staging.yml")&&gate.includes(":(exclude)tests/a18-1-staging-pages-gate.test.cjs"));
 assert.ok(src.includes('|tools/)'));assert.ok(src.includes("assert not (root / 'tools').exists()"));
 assert.match(src,/publish-version_tasun_project_autoscan\.mjs --verify-only/);
 assert.match(src,/Verify the deployed preview and report its deployment ID/);
 assert.match(src,/Live preview differs from remapped artifact/);
 assert.ok(!src.slice(src.indexOf('  push:'),src.indexOf('  workflow_dispatch:')).includes(branch));
 assert.match(src,/PAGES_PROJECT: tasun-g3-pr104-preview/);assert.match(src,/PREVIEW_BRANCH: tasun-auth-roster-preview/);
 assert.doesNotMatch(src,/wrangler@4 deploy |wrangler d1/);
});

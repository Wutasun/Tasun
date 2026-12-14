import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
const source=fs.readFileSync('.github/workflows/release-version.yml','utf8');
// This is a workflow contract check, not a replacement for GitHub integration tests.
test('release never changes Pages administrative configuration or rebases verified artifacts',()=>{
  assert.doesNotMatch(source,/gh api --method PUT/);
  assert.doesNotMatch(source,/enablement: true/);
  assert.doesNotMatch(source,/git pull --rebase/);
});
test('Pages preflight accepts workflow source and rejects legacy/unreadable source',t=>{
  const block=source.split('name: Require preconfigured GitHub Actions Pages source')[1]?.split('\n      - name:')[0];assert.ok(block);
  const script=block.split('run: |\n')[1].split('\n').map(l=>l.replace(/^          /,'')).join('\n');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tasun-gh-fixture-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  // Stub only the external GitHub API; execute the actual workflow shell.
  fs.writeFileSync(path.join(dir,'gh'),'#!/bin/sh\n[ "$MODE" != unavailable ] || exit 1\nprintf "%s\\n" "$MODE"\n',{mode:0o755});
  for(const [mode,ok] of [['workflow',true],['legacy',false],['unavailable',false]]){
    const r=spawnSync('bash',['-c',script],{encoding:'utf8',env:{...process.env,PATH:dir+':'+process.env.PATH,MODE:mode,GITHUB_REPOSITORY:'Wutasun/Tasun'}});
    assert.equal(r.status===0,ok,mode+' '+r.stdout+r.stderr);
  }
});

// Candidate config only; no Cloudflare calls or deployment in PR checks.
test('production Worker deployment preserves dashboard runtime variables without embedding attachment activation or credentials',()=>{
  const config=fs.readFileSync('tasun-api/wrangler.toml','utf8');
  const top=config.split(/^\s*\[/m)[0];
  assert.match(top,/^keep_vars\s*=\s*true\s*$/m);
  assert.match(top,/^name\s*=\s*"tasun-worker"\s*$/m);
  assert.match(config,/^TASUN_ALLOW_BROWSER_SESSION_BRIDGE\s*=\s*"1"\s*$/m);
  assert.match(config,/^database_name\s*=\s*"tasun-api"\s*$/m);
  assert.doesNotMatch(config,/^\s*TASUN_MATERIAL_(?:ATTACHMENT|DROPBOX)_[A-Z_]+\s*=/m);
  const deploy=fs.readFileSync('.github/workflows/deploy-worker-production.yml','utf8');
  assert.match(deploy,/github\.ref == 'refs\/heads\/main'/);
  assert.match(deploy,/inputs\.confirm_production == 'DEPLOY'/);
  assert.match(deploy,/vars\.WORKER_PRODUCTION_DEPLOY_ENABLED == 'true'/);
  assert.match(deploy,/environment:\s*\n\s*name: production/);
});

'use strict';
// Test actual local guard shell blocks only, never run Wrangler or cloud calls.
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
const wf=fs.readFileSync(path.join(root,'.github/workflows/deploy-tasun-worker-staging.yml'),'utf8');
const branch='refs/heads/fix/staging-official-dataset-readonly-a723',sha='a'.repeat(40);
function script(name){
 const start=wf.indexOf('      - name: '+name+'\n');assert.ok(start>=0);
 const end=wf.indexOf('\n      - name: ',start+1),step=wf.slice(start,end<0?undefined:end);
 const marker='        run: |\n',i=step.indexOf(marker);assert.ok(i>=0);
 return step.slice(i+marker.length).split('\n').map(line=>line.replace(/^          /,'')).join('\n');
}
const dispatch=script('Verify dispatch approval and exact branch'),config=script('Verify Staging-only target'),locked=script('Verify PR 247 exact checkout and locked disabled diagnostic baseline');
const env={PATH:process.env.PATH,HOME:process.env.HOME||os.tmpdir(),GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_REF:branch,GITHUB_SHA:sha,EXPECTED_SHA:sha,CONFIRM_STAGING:'true',CONFIRM_ISOLATION:'true',CLOUDFLARE_ACCOUNT_ID:'fictional-local-fixture'};
function shell(src,overrides={},cwd=root){
 const v=spawnSync('bash',['--noprofile','--norc','-c',src],{cwd,env:{...env,...overrides},encoding:'utf8',timeout:10000});
 assert.ifError(v.error);return v.status;
}
for(const [name,change,expected] of [
 ['approved new branch',{},0],
 ['push event',{GITHUB_EVENT_NAME:'push'},1],
 ['production main',{GITHUB_REF:'refs/heads/main'},1],
 ['master',{GITHUB_REF:'refs/heads/master'},1],
 ['lookalike branch',{GITHUB_REF:branch+'-other'},1],
 ['missing staging confirmation',{CONFIRM_STAGING:'false'},1],
 ['missing isolation confirmation',{CONFIRM_ISOLATION:'false'},1],
 ['missing expected SHA',{EXPECTED_SHA:''},1],
 ['short expected SHA',{EXPECTED_SHA:'a'.repeat(8)},1],
 ['wrong SHA',{EXPECTED_SHA:'b'.repeat(40)},1],
 ['PR243 unchanged positive',{GITHUB_REF:'refs/heads/fix/detail-sync-transport-projection-r1261'},0],
 ['PR243 unchanged rejection',{GITHUB_REF:'refs/heads/fix/detail-sync-transport-projection-r1261',CONFIRM_ISOLATION:'false'},1],
 ['historical authorized branch unchanged',{GITHUB_REF:'refs/heads/fix/auth-authoritative-login-main-20261116',EXPECTED_SHA:'',CONFIRM_ISOLATION:'false'},0],
 ['historical release-gate branch unchanged',{GITHUB_REF:'refs/heads/fix/staging-auth-release-gate-20261203',EXPECTED_SHA:'',CONFIRM_ISOLATION:'false'},0]
])test('dispatch '+name,()=>assert.equal(shell(dispatch,change),expected));
function fixture(fn){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'a724-'));
 try{
  const api=path.join(dir,'tasun-api');fs.mkdirSync(api);
  for(const n of ['wrangler.staging.toml','wrangler.toml'])fs.copyFileSync(path.join(root,'tasun-api',n),path.join(api,n));
  const git=(...args)=>{const z=spawnSync('git',args,{cwd:dir,env:{PATH:process.env.PATH,HOME:dir,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null'},encoding:'utf8'});assert.equal(z.status,0,z.stderr);return z.stdout.trim();};
  git('init','-q');git('add','.');git('-c','user.name=fixture','-c','user.email=fixture@example.invalid','commit','-qm','fixture');
  fn(dir,git('rev-parse','HEAD'));
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
}
test('locked configs and actual checkout accepted',()=>fixture((dir,head)=>{assert.equal(shell(config,{},dir),0);assert.equal(shell(locked,{GITHUB_SHA:head},dir),0);}));
test('different checked-out SHA rejected',()=>fixture(dir=>assert.notEqual(shell(locked,{},dir),0)));
test('missing account setting rejected before deploy',()=>fixture(dir=>assert.notEqual(shell(config,{CLOUDFLARE_ACCOUNT_ID:''},dir),0)));
for(const [name,file,change] of [
 ['production Worker target','wrangler.staging.toml',s=>s.replace('name = "tasun-worker-staging"','name = "tasun-worker"')],
 ['production D1 binding','wrangler.staging.toml',s=>s.replace('ca30bb1d-314a-44e3-b889-08b30a0eba27','ecb1ff1d-eb3d-4fe8-ba2c-8b7cc884bd84')],
 ['item-number protection removed','wrangler.staging.toml',s=>s.replace('TASUN_OFFICIAL_ITEM_NUMBERS = "1"','TASUN_OFFICIAL_ITEM_NUMBERS = "0"')],
 ['alternate Worker entrypoint','wrangler.staging.toml',s=>s.replace('main = "worker_tasun.js"','main = "other.js"')],
 ['preview URLs enabled','wrangler.staging.toml',s=>s.replace('preview_urls = false','preview_urls = true')],
 ['diagnostic enabled in config','wrangler.staging.toml',s=>s+'\nTASUN_OFFICIAL_DATASET_DIAGNOSTIC_ENABLED = "1"\n'],
 ['unexpected route','wrangler.staging.toml',s=>'route = "example.invalid/*"\n'+s],
 ['wrong project domain','wrangler.staging.toml',s=>s.replace('tasun-g3-pr104-preview.pages.dev','wrong.invalid')],
 ['production config changed','wrangler.toml',s=>s+'\n# changed\n']
])test('locked target rejects '+name,()=>fixture((dir,head)=>{const f=path.join(dir,'tasun-api',file);const before=fs.readFileSync(f,'utf8'),after=change(before);assert.notEqual(before,after);fs.writeFileSync(f,after);assert.notEqual(shell(locked,{GITHUB_SHA:head},dir),0);}));
test('dispatch only, exact checkout, unchanged secret wiring and keep-vars for new branch',()=>{
 assert.match(wf,/^on:\n  workflow_dispatch:/m);assert.doesNotMatch(wf,/^  (push|pull_request):/m);
 assert.ok(wf.includes('ref: '+ '$'+'{{ github.sha }}'));assert.match(wf,/persist-credentials: false/);
 const command=wf.split('\n').find(l=>l.trim().startsWith('command:'));
 assert.ok(command.includes("github.ref == 'refs/heads/fix/staging-official-dataset-readonly-a723'"));
 assert.ok(command.includes("github.ref == 'refs/heads/fix/detail-sync-transport-projection-r1261'"));
 assert.match(command,/'deploy --config wrangler\.staging\.toml --keep-vars' \|\| 'deploy --config wrangler\.staging\.toml'/);
 assert.equal((wf.match(/cloudflare\/wrangler-action@v4/g)||[]).length,1);
 assert.ok(wf.indexOf('Verify PR 247 exact checkout')<wf.indexOf('Deploy using the Staging configuration'));
});

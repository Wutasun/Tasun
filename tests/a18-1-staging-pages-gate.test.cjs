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
 assert.match(pre,/autoVersionRelease/);assert.match(pre,/attachment preflight/);assert.match(pre,/Current alias does not match the approved #100 rollback manifest/);
 assert.match(src,/Preview changed since approved rollback baseline/);
 assert.ok(src.indexOf('Preview changed since approved rollback baseline')<src.indexOf('npx --yes wrangler@4 pages deploy'));
});
test('A18-1 preserves approved business bytes and excludes diagnostic artifacts',()=>{
 assert.ok(gate.includes('eb290256f0ee53cd69d831c61005482baec85bb3'));assert.match(gate,/git merge-base --is-ancestor/);
 assert.ok(gate.includes("git diff --exit-code")&&gate.includes(":(exclude).github/workflows/deploy-tasun-pages-staging.yml")&&gate.includes(":(exclude)tests/a18-1-staging-pages-gate.test.cjs"));
 assert.ok(src.includes('|tools/)'));assert.ok(src.includes("assert not (root / 'tools').exists()"));
 assert.match(src,/publish-version_tasun_project_autoscan\.mjs --verify-only/);
 assert.match(src,/Verify the deployed preview and report its deployment ID/);
 assert.match(src,/Live preview differs from remapped artifact/);
 assert.ok(!src.slice(src.indexOf('  push:'),src.indexOf('  workflow_dispatch:')).includes(branch));
 assert.match(src,/PAGES_PROJECT: tasun-g3-pr104-preview/);assert.match(src,/PREVIEW_BRANCH: tasun-auth-roster-preview/);
 assert.doesNotMatch(src,/wrangler@4 deploy |wrangler d1/);
});

test('A18-3 executes the actual rollback verifier against paginated Cloudflare fixtures',()=>{
 const step=src.slice(src.indexOf('      - name: Verify the selected Pages deployment remains a preview'),src.indexOf('      - name: Deploy only the Staging preview branch'));
 const code=step.split("          python3 - <<'PY'\n")[1].split('\n          PY')[0].split('\n').map(line=>line.slice(10)).join('\n');
 const fixture=String.raw`
import copy, io, json, os, sys, urllib.parse, urllib.request
mode=sys.argv[1]
os.environ.update(CLOUDFLARE_ACCOUNT_ID='fixture',PAGES_PROJECT='tasun-g3-pr104-preview',PREVIEW_BRANCH='tasun-auth-roster-preview',CLOUDFLARE_API_TOKEN='fixture-only',GITHUB_REF='refs/heads/test/r1263-attachment-delta-scope')
branch=os.environ['PREVIEW_BRANCH']; project=os.environ['PAGES_PROJECT']
ident='c337b4eb-e43f-4d8e-9bf4-da37b785a748'
target={'id':ident,'environment':'preview','project_name':project,'created_on':'2027-01-01T03:09:36Z','deployment_trigger':{'metadata':{'branch':branch,'commit_hash':'c099bfc98a3f1e4bdd4993a3cd036857b1145879'}},'latest_stage':{'status':'success'},'is_skipped':False,'aliases':[f'https://{branch}.{project}.pages.dev']}
other=[{**copy.deepcopy(target),'id':f'fixture-{i}','deployment_trigger':{'metadata':{'branch':'unrelated-preview','commit_hash':'f'*40}}} for i in range(25)]
first,second=other,[copy.deepcopy(target)]
detail=copy.deepcopy(target)
big=mode.startswith('big-')
big_count=1600 if mode=='big-limit' else 1140
big_pages=(big_count+24)//25
if mode=='newer':
    first[0]=copy.deepcopy(target); first[0]['id']='newer'; first[0]['created_on']='2027-01-01T04:09:36Z'
if mode=='wrong-sha': second[0]['deployment_trigger']['metadata']['commit_hash']='f'*40
if mode=='wrong-id': second[0]['id']='wrong'
if mode=='old-baseline':
    second[0]['id']='e70d0008-bd3d-4169-8378-1f6c99d1701b'
    second[0]['deployment_trigger']['metadata']['commit_hash']='38431862843484e66f96a52372d76e9487d24ccb'
if mode=='wrong-project': second[0]['project_name']='other'
if mode=='failed': second[0]['latest_stage']['status']='failure'
if mode=='wrong-alias': detail['aliases']=[]
if mode=='wrong-detail-sha': detail['deployment_trigger']['metadata']['commit_hash']='f'*40
if mode=='missing': second=[copy.deepcopy(other[0])]; second[0]['id']='missing'
if mode=='duplicate': second.append(copy.deepcopy(first[0]))
if mode=='short-first': first=first[:-1]
calls=[]
def handle(req,timeout=20):
    assert req.get_method()=='GET'
    u=urllib.parse.urlsplit(req.full_url)
    assert u.scheme=='https' and u.netloc=='api.cloudflare.com'
    calls.append(u.path+'?'+u.query)
    if u.path.endswith('/projects/'+project):
        value={'success':True,'result':{'name':project,'production_branch':'main'}}
    elif u.path.endswith('/deployments/'+ident):
        value={'success':True,'result':detail}
    else:
        assert u.path.endswith('/deployments')
        q=urllib.parse.parse_qs(u.query)
        page=int(q.get('page',['1'])[0])
        if big:
            rows=[{**copy.deepcopy(other[0]),'id':f'big-{i}'} for i in range((page-1)*25,min(page*25,big_count))]
            if page==4: rows[5]=copy.deepcopy(target)
            if mode=='big-newer' and page==big_pages:
                rows[0]=copy.deepcopy(target); rows[0]['id']='later'; rows[0]['created_on']='2027-01-01T04:09:36Z'
            if mode=='big-duplicate' and page==big_pages: rows[0]['id']='big-0'
            if mode=='big-short-last' and page==big_pages: rows.pop()
            info={'page':page,'per_page':25,'count':len(rows),'total_pages':big_pages,'total_count':big_count}
            if mode=='big-count-changed' and page==2: info['total_count']-=1
            if mode=='big-inconsistent' and page==1: info['total_pages']+=1
            if mode=='big-missing-count' and page==1: info.pop('total_count')
            if mode=='big-boolean' and page==1: info['page']=True
            if mode=='big-float' and page==1: info['total_count']=float(big_count)
            if mode=='big-zero' and page==1: info['total_count']=0
            if mode=='big-over' and page==1: info.update(total_count=1601,total_pages=65)
            value={'success':True,'result':rows,'result_info':info}
        else:
            rows=first if page==1 else second
            value={'success':True,'result':rows,'result_info':{'page':page,'per_page':25,'count':len(rows),'total_pages':2,'total_count':26}}
        if mode=='wrong-page' and page==2: value['result_info']['page']=1
        if mode=='over-limit': value['result_info'].update(total_pages=65,total_count=1601)
        if mode=='changed-pages' and page==2: value['result_info']['total_pages']=3
        if mode=='missing-info': value.pop('result_info')
        if mode=='api-failure': value['success']=False
    return io.StringIO(json.dumps(value))
urllib.request.urlopen=handle
class Client:
    open=staticmethod(handle)
urllib.request.build_opener=lambda *args: Client()
if mode=='big-timeout':
    import time
    ticks=iter([0,0,181])
    time.monotonic=lambda:next(ticks)
exec(compile(sys.stdin.read(),'actual-workflow','exec'),{'__name__':'__main__'})
assert len(calls)==(big_pages+2 if big else 4) and 'page=2' in calls[2] and calls[-1].endswith('/'+ident+'?')
`;
 const run=mode=>spawnSync('python3',['-c',fixture,mode],{input:code,encoding:'utf8',timeout:10000});
 const good=run('good');assert.equal(good.status,0,good.stderr);assert.match(good.stdout,/exact ID and alias confirmed/);
 for(const mode of ['big-good','big-limit']){
  const r=run(mode);assert.equal(r.status,0,mode+': '+r.stderr);
  assert.match(r.stdout,mode==='big-good'?/46 page\(s\), 1140 unique records/:/64 page\(s\), 1600 unique records/);
 }
 for(const mode of ['newer','wrong-sha','wrong-id','old-baseline','wrong-project','failed','wrong-alias','wrong-detail-sha','missing','duplicate','short-first','wrong-page','over-limit','changed-pages','missing-info','api-failure','big-newer','big-duplicate','big-short-last','big-count-changed','big-inconsistent','big-missing-count','big-boolean','big-float','big-zero','big-over','big-timeout']){
  const result=run(mode);assert.equal(result.status,1,mode+': '+result.stdout+' '+result.stderr);
  assert.doesNotMatch(result.stdout,/exact ID and alias confirmed/);
 }
});

test('A18-7 deployment and A18-5 diagnostic remain mutually exclusive with exact manual gates',()=>{
 const diag=src.slice(src.indexOf('  diagnose-rollback-readonly:'));
 const deploy=src.slice(src.indexOf('  deploy-staging-preview:'),src.indexOf('  diagnose-rollback-readonly:'));
 const condition=deploy.split('\n').find(line=>line.includes('if:'));
 assert.ok(condition.includes('!inputs.diagnose_rollback_only'));
 assert.doesNotMatch(deploy,/A18_DIAGNOSTIC_DEPLOY_FREEZE/);
 const vm=require('node:vm');
 const expression=condition.trim().slice(7,-2).trim().replaceAll('needs.check-preview-isolation.result','preflight');
 const run=(patch={})=>{
  const github={ref:branch,event_name:'workflow_dispatch',sha,...patch.github};
  const inputs={confirm_staging:true,confirm_isolation:true,diagnose_rollback_only:false,expected_sha:sha,...patch.inputs};
  return vm.runInNewContext(expression,{github,inputs,preflight:patch.preflight??'success',cancelled:()=>!!patch.cancelled},{timeout:100});
 };
 assert.equal(run(),true);
 for(const confirm_staging of [false,true])
 for(const confirm_isolation of [false,true])
 for(const diagnose_rollback_only of [false,true])
 for(const preflight of ['success','failure','skipped','cancelled'])
 for(const cancelled of [false,true])
 for(const event_name of ['push','workflow_dispatch'])
 for(const sameSha of [false,true]){
  const patch={github:{event_name},inputs:{confirm_staging,confirm_isolation,diagnose_rollback_only,expected_sha:sameSha?sha:'b'.repeat(40)},preflight,cancelled};
  assert.equal(run(patch),confirm_staging&&confirm_isolation&&!diagnose_rollback_only&&preflight==='success'&&!cancelled&&event_name==='workflow_dispatch'&&sameSha,JSON.stringify(patch));
 }
 assert.equal(run({github:{ref:'refs/heads/main'}}),false);
 assert.equal(run({github:{ref:'refs/heads/other'}}),false);
 assert.equal(run({inputs:{expected_sha:''}}),false);
 // Historical branch behavior stays unchanged; diagnostic mode always blocks deploy.
 const legacy='refs/heads/fix/staging-auth-release-gate-20261203';
 const pr243='refs/heads/fix/detail-sync-transport-projection-r1261';
 assert.equal(run({github:{ref:legacy,event_name:'push'},inputs:{confirm_staging:false},preflight:'skipped'}),true);
 assert.equal(run({github:{ref:legacy,event_name:'push'},inputs:{diagnose_rollback_only:true},preflight:'skipped'}),false);
 assert.equal(run({github:{ref:pr243},preflight:'skipped'}),true);
 assert.equal(run({github:{ref:pr243},inputs:{confirm_isolation:false}}),false);
 assert.equal(run({github:{ref:pr243,event_name:'push'}}),false);
 assert.equal(run({github:{ref:pr243},inputs:{diagnose_rollback_only:true}}),false);
 assert.match(diag,/github.run_attempt == 1/);assert.match(diag,/inputs.diagnose_rollback_only && !inputs.confirm_staging && inputs.confirm_isolation/);
 assert.match(diag,/permissions: \{\}/);assert.doesNotMatch(diag,/uses:|wrangler|subprocess|workers\.dev|\/api\/tasun|d1 execute/);
 const shell=diag.split('        run: |\n')[1].split('      - name: Read fixed')[0].split('\n').map(line=>line.slice(10)).join('\n');
 const env={...process.env,GITHUB_REF:branch,GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',DIAGNOSE_ONLY:'true',CONFIRM_STAGING:'false',CONFIRM_ISOLATION:'true',EXPECTED_SHA:sha,GITHUB_SHA:sha};
 const go=patch=>spawnSync('bash',['-c',shell],{env:{...env,...patch},encoding:'utf8'}).status;
 assert.equal(go({}),0);
 for(const patch of [{GITHUB_REF:'refs/heads/main'},{GITHUB_EVENT_NAME:'push'},{GITHUB_RUN_ATTEMPT:'2'},{DIAGNOSE_ONLY:'false'},{CONFIRM_STAGING:'true'},{CONFIRM_ISOLATION:'false'},{EXPECTED_SHA:'bad'},{EXPECTED_SHA:'b'.repeat(40)}])assert.notEqual(go(patch),0);
});
test('A18-5 actual diagnostic code captures bounded scalar metadata without leaking payloads',()=>{
 const diag=src.slice(src.indexOf('  diagnose-rollback-readonly:'));
 const code=diag.split("          python3 - <<'PY'\n")[1].split('\n          PY')[0].split('\n').map(line=>line.slice(10)).join('\n');
 const fixture=String.raw`
import copy,io,json,os,sys,urllib.parse,urllib.request
mode=sys.argv[1]
os.environ.update(CLOUDFLARE_ACCOUNT_ID='a'*32,CLOUDFLARE_API_TOKEN='fixture-secret-never-print')
project='tasun-g3-pr104-preview'; branch='tasun-auth-roster-preview'; ident='e70d0008-bd3d-4169-8378-1f6c99d1701b'
target={'id':ident,'environment':'preview','project_name':project,'created_on':'2026-12-30T07:19:16Z','deployment_trigger':{'metadata':{'branch':branch,'commit_hash':'38431862843484e66f96a52372d76e9487d24ccb'}},'latest_stage':{'status':'success'},'aliases':[branch+'.'+project+'.pages.dev'],'env_vars':{'private':'fixture-secret-never-print'}}
class Response(io.BytesIO):
    status=200
fixture_calls=[]
def handle(req,timeout=15):
    assert req.get_method()=='GET'
    u=urllib.parse.urlsplit(req.full_url); assert u.scheme=='https' and u.netloc=='api.cloudflare.com'
    fixture_calls.append(u.path+'?'+u.query)
    if u.path.endswith('/projects/'+project):
        result={'name':project,'production_branch':'other' if mode=='wrong-project' else 'main'}
        value={'success':True,'result':result,'env_vars':{'private':'fixture-secret-never-print'}}
    elif u.path.endswith('/deployments/'+ident):
        value={'success':True,'result':copy.deepcopy(target)}
    else:
        assert u.path.endswith('/deployments')
        q=urllib.parse.parse_qs(u.query); assert q['env']==['preview'] and q['per_page']==['25']
        p=int(q['page'][0]); assert 1<=p<=4
        rows=[{**copy.deepcopy(target),'id':f'fixture-{p}-{i}','deployment_trigger':{'metadata':{'branch':'fixture-private-branch','commit_hash':'f'*40}}} for i in range(25)]
        if p==2 and mode!='full': rows=[copy.deepcopy(target)]
        info={'page':p,'per_page':25,'count':len(rows),'total_count':26,'private':'fixture-secret-never-print'}
        if mode=='string': info['total_pages']='fixture-secret-never-print'
        if mode=='float': info['total_pages']=2.0
        if mode=='missing-info': info=None
        value={'success':mode!='failure','result':rows,'result_info':info}
    return Response(json.dumps(value).encode())
class Client:
    open=staticmethod(handle)
urllib.request.build_opener=lambda *args:Client()
exec(compile(sys.stdin.read(),'actual-diagnostic','exec'),{'__name__':'__main__'})
assert len(fixture_calls)==(6 if mode=='full' else 4)
`;
 const run=mode=>spawnSync('python3',['-c',fixture,mode],{input:code,encoding:'utf8',timeout:10000});
 for(const mode of ['missing','string','float','missing-info','full']){
  const r=run(mode);assert.equal(r.status,0,mode+': '+r.stderr);
  assert.doesNotMatch(r.stdout+r.stderr,/fixture-secret-never-print|fixture-private-branch|env_vars/);
  const get=label=>r.stdout.split('\n').filter(l=>l.startsWith(label+' ')).map(l=>JSON.parse(l.slice(label.length+1)));
  const detail=get('A185_DETAIL')[0],page=get('A185_PAGE')[0],result=get('A185_RESULT')[0];
  assert.equal(detail.id_match,true);assert.equal(detail.sha_match,true);assert.equal(detail.alias_host_match,true);assert.equal(detail.alias_url_match,false);
  assert.equal(result.authorizes_deployment,false);assert.equal(result.list_completeness_proven,false);
  assert.equal(result.requests,mode==='full'?6:4);
  if(mode==='missing')assert.equal(page.pagination.total_pages.present,false);
  if(mode==='string'){assert.equal(page.pagination.total_pages.type,'string');assert.equal('value' in page.pagination.total_pages,false);}
  if(mode==='float'){assert.equal(page.pagination.total_pages.type,'number');assert.equal(page.pagination.total_pages.value,2);}
 }
 for(const mode of ['wrong-project','failure']){
  const r=run(mode);assert.equal(r.status,1,r.stderr);assert.doesNotMatch(r.stdout+r.stderr,/fixture-secret-never-print|fixture-private-branch|A185_RESULT/);
 }
});


test('A19-2 pins both #100 manifest origins and retains #95 diagnostic history',()=>{
 const expected='f34b8ca779ea1ca89e63b65e66fb84c99addfbd2825b3c5a98650f0f50021bb1';
 const code=pre.split("          python3 - <<'PY'\n")[1].split('\n          PY')[0].split('\n').map(line=>line.slice(10)).join('\n');
 assert.equal(code.split(expected).length,3,'both origins require the independently observed digest');
 assert.match(code,/immutable != manifest/);
 assert.match(pre,/https:\/\/c337b4eb\.tasun-g3-pr104-preview\.pages\.dev\/tasun-version\.json/);
 assert.ok(pre.includes('e526e54da09768e35a0adcb0788d3f266e28c7415526dfb7d279eabc50aceab0'));
 const diagnostic=src.slice(src.indexOf('  diagnose-rollback-readonly:'));
 assert.ok(diagnostic.includes("rollback_id = 'e70d0008-bd3d-4169-8378-1f6c99d1701b'"));
 assert.ok(diagnostic.includes("rollback_sha = '38431862843484e66f96a52372d76e9487d24ccb'"));
 const fixture=String.raw`
import hashlib,json,subprocess,sys,types
mode=sys.argv[1]
body=b'{"version":"fixture"}'
digest=hashlib.sha256(body).hexdigest()
calls=[]
def run(args,**kwargs):
    url=args[-1]; calls.append(url)
    headers={}
    response=b''
    status=200
    if url.endswith('/tasun-version.json'):
        response=body
        immutable=url.startswith('https://c337b4eb.')
        if mode=='alias-drift' and not immutable: response=b'changed'
        if mode=='immutable-drift' and immutable: response=b'changed'
        if mode=='redirect' and immutable: status=302
    elif url.endswith('/health'):
        response=json.dumps({'ok':True,'service':'tasun-worker','autoVersionRelease':False,'workerRevision':'auth-roster-session-identity-cors-releaseguard-20261204-r6'}).encode()
    elif url.endswith('/attachment/upload'):
        status=204
        headers={'access-control-allow-origin':['https://tasun-auth-roster-preview.tasun-g3-pr104-preview.pages.dev'],'access-control-allow-headers':['content-type']}
    return types.SimpleNamespace(returncode=0,stdout=response,stderr=str(status).encode()+b'\n'+json.dumps(headers).encode())
subprocess.run=run
# Replace only the two pinned expected hashes with a synthetic digest;
# exercise the actual workflow body without network or credentials.
code=sys.stdin.read().replace('f34b8ca779ea1ca89e63b65e66fb84c99addfbd2825b3c5a98650f0f50021bb1',digest)
exec(compile(code,'actual-preflight','exec'),{'__name__':'__main__'})
assert len(calls)==7
`;
 for(const mode of ['good','alias-drift','immutable-drift','redirect']){
  const r=spawnSync('python3',['-c',fixture,mode],{input:code,encoding:'utf8',timeout:10000});
  assert.equal(r.status,mode==='good'?0:1,mode+': '+r.stdout+' '+r.stderr);
  if(mode!=='good')assert.doesNotMatch(r.stdout,/Staging alias reachable/);
 }
});

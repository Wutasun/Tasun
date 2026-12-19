import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const src=readFileSync(new URL('../汐東收發文明細表.html',import.meta.url),'utf8');
test('verified projection wait is bounded, preserving normal viewport commit',async()=>{
 const start=src.indexOf('async function r1070CommitVerifiedProjection('),end=src.indexOf('\nfunction r836ScheduleSyncTerminalRender(',start);
 assert.ok(start>=0&&end>start);
 const fn=src.slice(start,end);
 const calls=[],scroll={writeHorizontal:n=>calls.push(n),writeVertical:n=>calls.push(n),rebindInteraction:()=>calls.push('rebind')};
 const ctx={window:{__TASUN_R1070_TERMINAL_RENDER_REQUIRED__:true,__TASUN_ACTIVE_SCROLL_API__:scroll},renderAll:()=>true,r1103WaitForCurrentRender:()=>new Promise(()=>{}),r774ActiveCount:()=>32,rows:[],setTimeout,clearTimeout};
 assert.equal(await vm.runInNewContext(fn+'\nr1070CommitVerifiedProjection("test",5)',ctx),false);
 assert.equal(calls.length,0);
 ctx.r1103WaitForCurrentRender=async()=>true;
 assert.equal(await vm.runInNewContext(fn+'\nr1070CommitVerifiedProjection("test",50)',ctx),true);
 assert.deepEqual(calls,[0,0,'rebind']);
});
test('stale lease and completed verified run cannot overwrite newer sync state',()=>{
 const start=src.indexOf('function r861ForceSyncTerminal('),end=src.indexOf('function r861ArmSyncTerminalLease(',start);
 assert.ok(start>=0&&end>start);
 const fn=src.slice(start,end);
 for(const [active,verified,pending] of [[2,false,true],[1,true,false]]){
 const ctx={window:{__TASUN_R774_DATASET_ROUNDTRIP_STATE__:{verified,pending}},r792ActiveSyncRunId:active,r837AbortActiveCloudRequests:()=>{throw Error('must not abort');}};
 assert.equal(vm.runInNewContext(fn+'\nr861ForceSyncTerminal(1,"deadline","R792_SYNC_DEADLINE")',ctx),false);
 }
});
test('global deadline skips only fresh verified commit for same active run',()=>{
 const start=src.indexOf('function authoritySync(reason)'),end=src.indexOf('window.__TASUN_R1088_OPEN_RETRY_CONTRACT__',start);
 const fn=src.slice(start,end);
 assert.match(fn,/r792IsRunActive\(runId\)&&state\.verified===true&&state\.r865RawWorkerCommit===true&&state\.r879SuccessCommit===true&&state\.r219VerifiedRunId===runId/);
 const success=src.slice(src.indexOf('r861DisarmSyncTerminalLease(runId);const r1070WaitForVerifiedProjection='),src.indexOf('r1129OpenTransientRetryCount=0;r792SetStatusForRun(runId,"已同步"',src.indexOf('r861DisarmSyncTerminalLease(runId);const r1070WaitForVerifiedProjection=')));
 assert.match(success,/r219VerifiedRunId:runId/);
 assert.match(success,/Math\.max\(0,Math\.min\(1200,deadlineAt-Date\.now\(\)-100\)\)/);
 assert.match(success,/r836ScheduleSyncTerminalRender\("r963-verified-retry"\)/);
});

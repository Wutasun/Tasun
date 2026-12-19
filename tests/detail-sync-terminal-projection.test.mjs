import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const src=readFileSync(new URL('../汐東收發文明細表.html',import.meta.url),'utf8');
test('verified readback completes before bounded table projection without awaiting render',()=>{
 const start=src.indexOf('/* Cloud confirmation is complete after verified readback');
 const end=src.indexOf('return true;',start);
 assert.ok(start>=0&&end>start);
 const terminal=src.slice(start,end);
 assert.match(terminal,/verified:true,pending:false/);
 assert.doesNotMatch(terminal,/await\s/);
 assert.ok(terminal.indexOf('publishR519CloudConfirmed')<terminal.indexOf('r836ScheduleSyncTerminalRender'));
 assert.ok(terminal.indexOf('r861DisarmSyncTerminalLease')<terminal.indexOf('r836ScheduleSyncTerminalRender'));
 const calls=[],win={__TASUN_R1070_TERMINAL_RENDER_REQUIRED__:true};
 const ctx={window:win,why:'test',attempts:1,localActive:32,remoteActive:32,rows:Array(32),remote:Array(32),digest:'verified',protocolId:'stable-v4',runId:1,r1129OpenTransientRetryCount:1,r774SetRoundTripState:s=>{calls.push('state');win.state=s;},r1092ClearLocalMutation:()=>calls.push('clear'),publishR519CloudConfirmed:()=>calls.push('receipt'),r1092ScheduleVerifiedLocalCleanup:()=>{},r1129CancelTransientRetry:()=>{},r792SetStatusForRun:()=>calls.push('status'),r861DisarmSyncTerminalLease:()=>calls.push('disarm'),r836ScheduleSyncTerminalRender:()=>{calls.push('render');throw Error('render unavailable');}};
 vm.runInNewContext(terminal,ctx);
 assert.equal(win.state.verified,true);assert.equal(win.state.pending,false);
 assert.deepEqual(calls,['state','clear','receipt','status','disarm','render']);
 assert.equal(win.__TASUN_R999_TERMINAL_RENDER_WARNING__.code,'projection-schedule-failed');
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

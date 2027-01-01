'use strict';
const {test}=require('node:test'),a=require('node:assert/strict'),{EventEmitter}=require('node:events');
const {windowsHiddenToken}=require('../tools/r1263-d1-read-once.cjs');
function fixture(){const c=new EventEmitter();c.stdout=new EventEmitter();c.kill=()=>{c.killed=true;};return c;}
test('A5 Windows secure prompt passes only private pipe output and no secret argv',async()=>{
 const c=fixture();const p=windowsHiddenToken((exe,args,opt)=>{a.match(exe,/powershell\.exe$/i);a.ok(args.includes('-NoProfile'));a.match(args.at(-1),/Read-Host.*-AsSecureString/);a.match(args.at(-1),/ZeroFreeBSTR/);a.equal(opt.shell,false);a.deepEqual(opt.stdio,['inherit','pipe','inherit']);a.doesNotMatch(args.join(' '),/fixture-secret/);return c;},1000);
 c.stdout.emit('data',Buffer.from('fixture-secret'));c.emit('close',0);a.equal(await p,'fixture-secret');
});
test('A5 Windows prompt fails closed on invalid output, child error and timeout',async()=>{
 for(const [value,status] of [['bad space',0],['',0],['fixture-secret',1]]){const c=fixture(),p=windowsHiddenToken(()=>c,1000);c.stdout.emit('data',Buffer.from(value));c.emit('close',status);await a.rejects(p,/INPUT_STOP/);}
 const c=fixture(),p=windowsHiddenToken(()=>c,5);await a.rejects(p,/INPUT_STOP/);a.equal(c.killed,true);
 const d=fixture(),q=windowsHiddenToken(()=>d,1000);d.emit('error',Error('private'));await a.rejects(q,/INPUT_STOP/);
});

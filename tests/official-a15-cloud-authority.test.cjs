'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const pages=['汐東收發文明細表.html','汐東收發文登錄表.html'];
for(const page of pages){
 const src=fs.readFileSync(path.join(__dirname,'..',page),'utf8');
 test(page+' A15 cache-only authority must have explicit zero-write gate',()=>{
  assert.match(src,/function rA15AllowBusinessMerge\(/);
  const start=src.indexOf('function rA15AllowBusinessMerge('),end=src.indexOf('\n}',start);
  assert.ok(start>=0&&end>start);
  const gate=new Function(src.slice(start,end+2)+';return rA15AllowBusinessMerge;')();
  for(const n of [0,32,179,183,184]){
   assert.equal(gate({explicitMutation:false,localCount:32,remoteCount:n}),false);
   assert.equal(gate({explicitMutation:false,localCount:0,remoteCount:n}),false);
  }
  assert.equal(gate({explicitMutation:true}),true);
  assert.equal(gate({explicitMutation:true,pendingUnknown:true}),false);
  assert.equal(gate({explicitMutation:true,unsaved:true}),false);
 });
}

test('A15 production controllers gate merge branches, register passive read selects cloud or holds before persistence',()=>{const d=fs.readFileSync(path.join(__dirname,'..',pages[0]),'utf8'),r=fs.readFileSync(path.join(__dirname,'..',pages[1]),'utf8');assert.match(d,/if\(canWrite\(\)&&!selected&&rA15AllowBusinessMerge\(/);assert.match(r,/if\(a15Allow&&canWrite\(\)&&!selected\)/);assert.match(r,/cloudCoversLocal=!a15Allow\|\|/);assert.ok(r.indexOf('a15-readonly-hold')<r.indexOf('rows=expected.slice();persistRowsToLocal'));});

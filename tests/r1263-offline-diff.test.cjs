'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {compareOffline}=require('../tools/r1263-offline-diff.cjs');
const row=(i)=>({uid:'private-uid-'+i,文號:'private-doc-'+i,rev:10,updatedAt:20,deleted:false,主旨:'private-subject',文號URL:'https://example.invalid/private-'+i,文件處理歷程:[{階段UID:'private-stage',文號:'private-stage-doc',文號URL:'https://example.invalid/private-stage'}]});
test('A2 mixed 15 counter and one attachment changes preserve inputs and redact all values',()=>{
 const cloud=Array.from({length:179},(_,i)=>({...row(i),deleted:i>=32})),local=structuredClone(cloud);
 for(let i=0;i<15;i++)local[i]['距今日天數(監造)']='2天';
 local[15].文號URL='https://example.invalid/private-replacement';
 const before=JSON.stringify([local,cloud]),out=compareOffline(local,cloud);
 assert.equal(out.matched,179);assert.equal(out.counterOnly,15);assert.equal(out.attachmentGuardDifference,1);assert.equal(out.exact,163);assert.equal(out.otherDifference,0);
 assert.equal(JSON.stringify([local,cloud]),before);
 assert.doesNotMatch(JSON.stringify(out),/private|example\.invalid/);
});
test('A2 checks versions, identity, deletion and histories independently',()=>{
 const cloud=[row(1),row(2),row(3),row(4)],local=structuredClone(cloud);
 local[0].rev++;local[1].文號='other';local[2].deleted=true;local[3].文件處理歷程[0].文號URL='https://example.invalid/changed';
 const r=compareOffline(local,cloud);assert.equal(r.versionDifference,1);assert.equal(r.identityDifference,1);assert.equal(r.deletedDifference,1);assert.equal(r.historyDifference,1);assert.ok(r.attachmentGuardDifference>=1);assert.equal(r.counterOnly,0);
});
test('A2 incomplete and ambiguous UID sets never imply complete proof',()=>{
 const a=row(1),b=row(2),c=row(3);
 let r=compareOffline([a,b],[a,c]);assert.equal(r.localOnly,1);assert.equal(r.cloudOnly,1);assert.equal(r.completeUidCoverage,false);
 r=compareOffline([a,a],[a]);assert.equal(r.status,'INVALID_INPUT');assert.equal(r.invalid,true);
 assert.equal(compareOffline([{文號:'private'}],[a]).invalid,true);
 assert.equal(compareOffline(null,[a]).invalid,true);
 assert.equal(compareOffline([a],[a],{hasMutation:true}).status,'HOLD_MUTATION');
});
test('A2 nested unknown fields and root summary links are never accepted as counters',()=>{
 const a=row(1),v=structuredClone(a);v['現行處理文號URL']='https://example.invalid/private';v['private-dynamic-key']='secret';
 const r=compareOffline([v],[a]);assert.equal(r.counterOnly,0);assert.equal(r.attachmentGuardDifference,1);assert.doesNotMatch(JSON.stringify(r),/private|secret|example/);
});
test('A2 protected link removal, addition and invalid nested targets fail closed',()=>{
 const a=row(1);
 for(const mutate of [r=>delete r.文號URL,r=>r.附件='https://example.invalid/extra',r=>r.文件處理歷程.push(structuredClone(r.文件處理歷程[0]))]){
  const v=structuredClone(a);mutate(v);const r=compareOffline([v],[a]);assert.equal(r.attachmentGuardDifference,1);assert.equal(r.counterOnly,0);
 }
});
test('A2 exact matches are observations, never sync authorization',()=>{
 const a=row(1);const r=compareOffline([a],[a]);assert.equal(r.exact,1);assert.equal(r.completeUidCoverage,true);assert.equal(r.authorizesSync,false);
});

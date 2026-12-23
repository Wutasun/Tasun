'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'..','汐東收發文明細表.html'),'utf8');
const a=src.indexOf('function rOfficialSyncExtensionSummaryPair('),b=src.indexOf('\n// R1258 local-only recovery.',a);
const e=src.indexOf('function r697ExtensionEvidence('),f=src.indexOf('function r701CurrentProcessingDocSource(',e);
const g=src.indexOf('function rOfficialRecoveryStable('),h=src.indexOf('function rOfficialRecoveryPlanRow(',g);
assert.ok(a>=0&&b>a&&e>=0&&f>e&&g>=0&&h>g);
const norm=v=>String(v??'').trim();
const proof=new Function('norm','r835MetadataEquivalent','r865PureWorkerLogicalKey','r701CurrentProcessingDocSource',src.slice(e,f)+src.slice(g,h)+src.slice(a,b)+'return {pair:rOfficialSyncExtensionSummaryPair,cover:rOfficialSyncExtensionSummaryCovered};')(norm,(x,y)=>x.uid===y.uid&&x.rev===y.rev&&x.updatedAt===y.updatedAt,x=>x.文號,()=>null);
const raw=Array.from({length:7},(_,i)=>({uid:'fixture-'+i,文號:'QA-'+i,rev:2,updatedAt:3,deleted:false,項次:i+1,主旨:'fixture',展延歷程:[],是否展延:i===4?'':'否',展延次數:i===4?'':'0次','距今日天數\n(監造)':'剩2天'}));
const local=structuredClone(raw);for(let i=0;i<4;i++)local[i]['距今日天數\n(監造)']='剩1天';local[4].是否展延='否';local[4].展延次數='0次';
test('seven-row mixed projection is covered only by raw read proof',()=>{const before=JSON.stringify([raw,local]);assert.equal(proof.cover(local,raw,false,true),true);assert.equal(JSON.stringify([raw,local]),before);});
test('partial startup is covered but not a complete generation',()=>{assert.equal(proof.cover([local[4]],raw,false),true);assert.equal(proof.cover([local[4]],raw,false,true),false);assert.equal(proof.cover([local[4],local[4]],raw,false,false,true),true);});
test('pending mutation or duplicate cloud identity blocks proof',()=>{assert.equal(proof.cover(local,raw,true,true),false);assert.equal(proof.cover(local,[...raw,raw[0]],false),false);assert.equal(proof.cover([local[4],local[4]],raw,false),false);});
test('manual intent, business fields, version, items, history and incorrect projections stay protected',()=>{
 for(const edit of [x=>x.主旨='changed',x=>x.項次=9,x=>x.rev=3,x=>x.是否展延__manual='是',x=>x.展延歷程.push({deleted:false}),x=>x.是否展延='是',x=>x.展延次數='1次',x=>x.文號URL='changed',x=>x.deleted=true]){
  const changed=structuredClone(local);edit(changed[4]);assert.equal(proof.cover(changed,raw,false,true),false);
 }
});
test('unresolved positive legacy flag/count is not adopted',()=>{assert.equal(proof.pair(local[4],{...raw[4],是否展延:'是',展延次數:'1次'}),false);});
test('unchanged explicit history proves derived count and flag, but not history edits',()=>{
 const base={...raw[4],展延歷程:[{deleted:false,展延紀錄UID:'fake-ext',統包申請文號:'QA-ext'}],是否展延:'否',展延次數:'0次'};
 const derived={...structuredClone(base),是否展延:'是',展延次數:'1次'};
 assert.equal(proof.pair(derived,base),true);derived.展延歷程[0].統包申請文號='other';assert.equal(proof.pair(derived,base),false);
});

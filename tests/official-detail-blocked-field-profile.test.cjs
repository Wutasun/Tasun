'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'..','汐東收發文明細表.html'),'utf8');
const start=src.indexOf('function rOfficialBlockedFieldProfile('),end=src.indexOf('function rOfficialClassifyTransportPair(',start);
assert.ok(start>=0&&end>start);
const sig=(x)=>JSON.stringify(Object.fromEntries(Object.entries(x).filter(([k,v])=>!['uid','rev','項次'].includes(k)&&v!==undefined)));
const make=new Function('location','getApiBase','COLUMNS','R706_BASE_FIELDS','R706_SUPERVISOR_FIELDS','R706_CONTRACTOR_FIELDS','r865PureWorkerLogicalKey','r865ComparableBusinessSignature','r835MetadataEquivalent',src.slice(start,end)+'return {profile:rOfficialBlockedFieldProfile,staging:rOfficialBlockedStagingProfile};');
const api='https://tasun-worker-staging.wutasun.workers.dev',host='072b2d72.tasun-g3-pr104-preview.pages.dev';
const fixture=(h=host,a=api)=>make({hostname:h},()=>a,['主旨'],[],[],[],x=>x.uid,sig,(x,y)=>x.uid===y.uid&&x.rev===y.rev);
const local={uid:'fictional-hidden-uid',rev:2,項次:1,主旨:'fictional-private-value','fictional-private-key':'changed'};
const cloud={uid:local.uid,rev:1,項次:2,主旨:'old'};
test('blocked profile exposes only known schema fields and scalar checks',()=>{
 const result=fixture().profile(local,cloud,['主旨']);
 assert.deepEqual(result,{fields:['主旨'],unlistedChangedFields:1,metadataEqual:false,itemEqual:false,rawPresent:true});
 for(const value of ['fictional-hidden-uid','fictional-private-value','fictional-private-key'])assert.equal(JSON.stringify(result).includes(value),false);
});
test('blocked profile is restricted to isolated preview and staging endpoint',()=>{
 const rows=[local],map=new Map([[local.uid,cloud]]);
 assert.equal(fixture('tasun.pages.dev').staging(rows,map,false),null);
 assert.equal(fixture(host,'https://unrelated.example.invalid').staging(rows,map,false),null);
 assert.equal(fixture().staging(rows,map,false).profiles[0].fields[0],'主旨');
 assert.equal(fixture().staging(rows,map,true).hasMutation,true);
});
test('diagnostic is bounded, unchanged rows do not expose fields, and inputs remain unchanged',()=>{
 const before=JSON.stringify([local,cloud]);
 assert.deepEqual(fixture().profile(cloud,cloud,['主旨']).fields,[]);
 const out=fixture().staging(Array(12).fill(local),new Map([[local.uid,cloud]]),false);
 assert.equal(out.preparedCount,12);assert.equal(out.profiles.length,8);
 assert.equal(JSON.stringify([local,cloud]),before);
});

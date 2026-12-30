'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const s=fs.readFileSync(path.resolve(__dirname,'..','汐東收發文明細表.html'),'utf8');
const a=s.indexOf('let rOfficialA5PreviewState=null;'),b=s.indexOf('async function r792AttemptAuthoritativeRoundTrip(',a);assert.ok(a>=0&&b>a);
const helper=s.slice(a,b);
function fixture(){
 const actor={user:'synthetic',role:'write'},raw=[{uid:'fixture',文號:'QA',rev:1,deleted:false}],e={actor,rows:[],marker:false,journal:false,mirror:[],unsaved:false,blocked:false,dbList:[],dbCount:0};
 const code='const window={indexedDB:true},document={documentElement:{classList:{contains:()=>e.blocked}}},DB_NAME="fixture",R891_IDB_STORE="fixture";let rows=e.rows,unsaved=false;const readSession=()=>e.actor,rOfficialMutationSnapshot=()=>e.marker,rOfficialSyncSubsetJournalHold=()=>e.journal,rOfficialMirrorRows=()=>e.mirror,rOfficialExactDeltaRows=x=>{if(!Array.isArray(x))throw Error("invalid");return x},r774ActiveCount=x=>x.filter(r=>!r.deleted).length,rOfficialSyncExactCloudSubset=(a,b)=>JSON.stringify(a)===JSON.stringify(b),indexedDB={databases:async()=>e.dbList,open:()=>{throw Error("fixture open denied")}};';
 const fn=new Function('e','setTimeout','clearTimeout',code+helper+'\nreturn {eligible:(...args)=>{rows=e.rows;unsaved=e.unsaved;return rOfficialA5Eligible(...args)},empty:rOfficialA5IdbEmpty};')(e,setTimeout,clearTimeout);
 return {e,actor,raw,...fn};
}
test('A5 eligibility only for genuinely empty local controller with exact raw generation',()=>{
 const f=fixture(),ok=()=>f.eligible(f.actor,[],[],f.raw,f.raw);assert.equal(ok(),true);
 for(const k of ['marker','journal','unsaved','blocked']){f.e[k]=true;assert.equal(ok(),false,k);f.e[k]=false;}
 for(const k of ['rows','mirror']){f.e[k]=f.raw;assert.equal(ok(),false,k);f.e[k]=[];}
 assert.equal(f.eligible(f.actor,f.raw,[],f.raw,f.raw),false);assert.equal(f.eligible(f.actor,[],f.raw,f.raw,f.raw),false);
 assert.equal(f.eligible(f.actor,[],[],[{...f.raw[0],rev:2}],f.raw),false);
 f.e.actor={user:'different',role:'write'};assert.equal(ok(),false);
});
test('IDB absence can be proven; an open failure is not empty',async()=>{
 const f=fixture();assert.equal(await f.empty(),true);f.e.dbList=[{name:'fixture'}];assert.equal(await f.empty(),false);
});
test('preview remains DOM only; existing strict comparator is not a preview write authority',()=>{
 const start=helper.indexOf('function rOfficialA5ShowPreview('),end=helper.indexOf('async function rOfficialA5TryPreview(',start),show=helper.slice(start,end);
 assert.doesNotMatch(show,/\brows\s*=|persistRowsToLocal|localStorage\.setItem|sessionStorage\.setItem|cloudMerge|innerHTML/);
 assert.match(show,/td\.textContent/);assert.match(show,/node\.inert=true/);
 for(const name of ['rOfficialCanStartLocalMutation','r1092MarkLocalMutation','saveLocal','r774MergeResource','rOfficialDocumentAttachmentOpen','handleExcelImport'])assert.match(s.slice(s.indexOf('function '+name+'('),s.indexOf('function '+name+'(')+300),/__TASUN_A5_PREVIEW_ACTIVE__/);
});

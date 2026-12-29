'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {ORIGIN,API,FILE,isAllowedRequest,fieldProfile,buildDiagnosticPage}=require('../tools/official-a1-diagnostic.cjs');
const allow=(u,m,k)=>isAllowedRequest(ORIGIN,API,new URL(u),m,k);
test('A1 permits only explicit isolated read routes',()=>{
 assert.equal(allow(API+'/api/tasun/read','POST','official-documents'),true);
 assert.equal(allow(API+'/api/tasun/read','POST','official-documents-dropdown-options'),true);
 for(const [u,m,k] of [[API+'/api/tasun/merge','POST','official-documents'],[API+'/api/tasun/merge','POST','official-documents-dropdown-options'],[API+'/api/tasun/auth/upsert','POST'],[API+'/api/tasun/login','POST'],[API+'/api/tasun/official-documents/attachment/upload','POST'],[API+'/api/tasun/read','POST','other'],[API+'/api/tasun/read?x=1','POST','official-documents'],[API+'/api/tasun/read','GET','official-documents'],['https://tasun-worker.wutasun.workers.dev/api/tasun/read','POST','official-documents'],[ORIGIN+'/api/tasun/merge','GET'],[ORIGIN+'/tasun-version.json','POST'],['https://example.invalid/tasun-version.json','GET']])assert.equal(allow(u,m,k),false,u);
 assert.equal(allow(ORIGIN+'/tasun-version.json','GET'),true);
 assert.equal(allow(API+'/api/tasun/auth/read','POST'),true);
});
test('A1 profile emits allowlisted paths and counts only; never raw fields',()=>{
 const raw=[{uid:'PRIVATE-ID',主旨:'PRIVATE-SUBJECT',文件處理歷程:[{rev:7}],PRIVATE_KEY:'PRIVATE-VAL'}];
 const cand=[{uid:'PRIVATE-ID',主旨:'NEW-SECRET',備註:'',文件處理歷程:[{}],PRIVATE_KEY:'PRIVATE-CHANGED'}];
 const p=fieldProfile(cand,raw,()=>false),encoded=JSON.stringify(p);
 assert.equal(p.mismatchRows,1);
 assert.ok(p.fields.some(x=>x.field==='備註'&&x.missingBaseline===1));
 assert.ok(p.fields.some(x=>x.field==='文件處理歷程/*/rev'&&x.missingCandidate===1));
 assert.equal(p.unknownChangedFields,1);
 assert.doesNotMatch(encoded,/PRIVATE|NEW-SECRET/);
 assert.deepEqual(fieldProfile(cand,raw,()=>true).fields,[]);
 assert.deepEqual(fieldProfile(cand.concat(cand),raw,()=>false),{invalid:true});
});
test('A1 generation retains strict comparison and rejects anchor drift',()=>{
 const src=fs.readFileSync(path.resolve(__dirname,'..',FILE),'utf8');
 const html=buildDiagnosticPage(src);
 const payload=html.match(/<script type="application\/json" id="tasun-a1-inert-page">([\s\S]*?)<\/script>/)[1];
 const inner=JSON.parse(payload);
 assert.ok(inner.indexOf('tasun-a1-readonly-guard')<inner.indexOf('tasun-r779-page-config'));
 assert.ok(inner.includes('if(!rOfficialSyncComputedProjectionEqual(rOfficialExactDeltaRows(candidate),baseline,false))return reject("candidate-mismatch");'));
 assert.ok(inner.includes('captureInput(runId,localRaw.length,localPreview.length'));
 assert.ok(inner.includes('return window.__TASUN_A1_READONLY_DIAGNOSTIC__.blockMerge();'));
 assert.ok(html.includes('location.origin===expected'));
 assert.ok(html.includes('DOMContentLoaded'));
 assert.ok(html.includes('A1_WRAPPER_PAYLOAD_READY'));
 const bootstrap=html.match(/<script id="tasun-a1-wrapper">([\s\S]*?)<\/script>/)[1];
 assert.doesNotThrow(()=>new Function(bootstrap));
 assert.throws(()=>buildDiagnosticPage(src.replace('if(!rOfficialSyncComputedProjectionEqual(rOfficialExactDeltaRows(candidate),baseline,false))','if(false)')),/anchor changed/);
});

'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const sources=['汐東收發文明細表.html','汐東收發文登錄表.html','汐東文件統計表.html','汐東文件管理表.html'].map(file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8'));
const helper=src=>src.slice(src.indexOf('function rOfficialItemText(row)'),src.indexOf('\n',src.indexOf('function rOfficialItemExcel(row)')));
const line=(src,begin)=>{const s=src.split('\n').find(l=>l.trimStart().startsWith(begin));assert.ok(s,begin);return s;};
const compile=src=>new Function(helper(src)+'\nreturn {rOfficialItemText,rOfficialItemOrder,rOfficialItemExcel};')();
const fixture=()=>[{uid:'ten',項次:'10',rev:4},{uid:'five',項次:'5',rev:2},{uid:'two',項次:2,rev:3},{uid:'missing',rev:8},{uid:'duplicate',項次:'5'},{uid:'legacy',項次:'old'}].map(Object.freeze);
test('all four pages preserve original numbers and numeric order, including gaps, duplicates and missing legacy items',()=>{
 for(const src of sources){const h=compile(src),rows=fixture(),before=JSON.stringify(rows);assert.deepEqual(h.rOfficialItemOrder(rows).map(h.rOfficialItemText),['2','5','5','10','','old']);assert.equal(h.rOfficialItemText(rows[1]),'5');assert.equal(h.rOfficialItemExcel(rows[1]),5);assert.equal(h.rOfficialItemText(rows[3]),'');assert.equal(h.rOfficialItemExcel({項次:'005'}),'005');assert.equal(JSON.stringify(rows),before);assert.equal(h.rOfficialItemOrder([rows[1]])[0].uid,'five');}
});
test('detail first visible row uses persisted item 5, never display index 1; filtered rows keep identity',()=>{
 const src=sources[0],fn=new Function(helper(src)+line(src,'function r1046DetailMotherRowSeq(')+'return r1046DetailMotherRowSeq;')();
 assert.equal(fn({uid:'qa',項次:'5'},0),'5');assert.equal(fn({uid:'qa',項次:'5'},8),'5');assert.equal(fn({uid:'legacy'},0),'');
 assert.ok(src.includes('r1046DetailMotherRowSeq(row,index)'));assert.ok(src.includes('rOfficialItemOrder(r706ActiveRows())'));assert.ok(src.includes('field==="項次"?rOfficialItemExcel(row)'));
});
test('register parent reference resolves original item by UID and does not substitute next item for missing parent',()=>{
 const src=sources[1],a=src.indexOf('function r1046ParentRowSeqByDocNo('),b=src.indexOf('try{\n  window.__TASUN_OFFICIAL_DOCS_R611_NEXT_REGISTER_SEQ__',a);
 assert.ok(a>=0&&b>a);
 const rows=[{uid:'first',文號:'FIRST',項次:'5'},{uid:'second',文號:'SECOND',項次:'10'},{uid:'legacy',文號:'LEGACY'}];
 const fn=new Function('rows','r611ActiveUniqueRowsForSeq','r806ParentDocNos','r706Text','logicalKey','r897DocumentEvents','r715ValueKey','r706FindParentByDocNo','rB2ParentAmbiguous','nextRegisterSeq','r783FindFormControl',helper(src)+src.slice(a,b)+'return {r1046ParentRowSeqByDocNo,r1046RegisterSeqValue};')(rows,()=>rows,x=>[x],x=>String(x??''),x=>x.uid,()=>[{docNo:'REPLY',parentUid:'second'}],x=>String(x??''),x=>rows.find(r=>r.文號===x),()=>false,()=> '11',(form)=>({value:form.parent}));
 assert.equal(fn.r1046ParentRowSeqByDocNo('FIRST'),'5');assert.equal(fn.r1046ParentRowSeqByDocNo('REPLY'),'10');assert.equal(fn.r1046RegisterSeqValue({parent:'LEGACY'}),'');assert.equal(fn.r1046RegisterSeqValue({parent:''}),'11');
});
test('statistics dedupe keeps raw item numbers; manager and statistics detail and Excel use stored parent item',()=>{
 const src=sources[2],d=line(src,'function dedupe(list)');const f=new Function('r858MigrateLegacyClearedPrimaryDocNo','normalizeRow','logicalKey','r775TimeMs','r775StableSignature','r775DeletedBool','normalizeText','field','FIELDS',helper(src)+d+'return dedupe;')(x=>x,x=>({...x}),x=>x.uid,x=>Number(x||0),x=>JSON.stringify(x),x=>!!x,x=>String(x??''),(r,k)=>r[k],{docDate:'date',receiveDate:'received',docNo:'文號'});
 const rows=fixture(),before=JSON.stringify(rows),out=f(rows);assert.deepEqual(out.slice(0,4).map(x=>Number(x.項次)),[2,5,5,10]);
 assert.equal(out.find(x=>x.uid==='five').項次,'5');assert.equal(out.find(x=>x.uid==='missing').項次,undefined);assert.equal(out.find(x=>x.uid==='duplicate').項次,'5');assert.equal(JSON.stringify(rows),before);
 assert.ok(src.includes('values=[rOfficialItemText(row),summaryDetailCellText'));assert.ok(src.includes('v=[rOfficialItemExcel(r),field(r,FIELDS.project)'));assert.ok(sources[3].includes('seq.textContent=rOfficialItemText(row)||"—"'));
});
test('new item preview uses observed historical maximum without persisting an allocation',()=>{
 for(const src of sources.slice(0,2)){const fn=new Function(helper(src)+line(src,'function rOfficialNextItemPreview(')+'return rOfficialNextItemPreview;')();assert.equal(fn([{項次:2},{項次:10},{項次:17,deleted:true}]),'18');assert.equal(fn([]),'1');assert.equal(fn([{項次:Number.MAX_SAFE_INTEGER}]),'');}
});

function b2Compile(src,rows){
 const a=src.indexOf('function rB2ParentKey('),b=src.indexOf('\nfunction r908LatestDocNos',a);
 if(a<0||b<a)throw Error('missing B2 helper');
 const norm=x=>String(x??'').trim();
 return new Function('rows','r706Text','r706ActiveRows','r706ActiveStages','r908StageMatchesDoc',
 'let rB2RawParentOwners=new Map();\n'+src.slice(a,b)+'\nreturn {find:r706FindParentByDocNo,has:rB2HasDocumentNo,ambiguous:rB2ParentAmbiguous,capture:rB2CaptureParentOwners,collect:rB2CollectParentOwners};')(
 rows,norm,()=>rows.filter(r=>!r.deleted),r=>Array.isArray(r["文件處理歷程"])?r["文件處理歷程"].filter(s=>!s.deleted):[],
 (s,d)=>[s["文號"],...(Array.isArray(s["監造回覆明細清單"])?s["監造回覆明細清單"].filter(x=>!x.deleted).map(x=>x["文號"]):[])].some(x=>norm(x).toLowerCase()===norm(d).toLowerCase()));
}
function b2Cases(src){
 const a={uid:'a',文號:'D',項次:'1',文件處理歷程:[{文號:'D'},{文號:'REPLY',監造回覆明細清單:[{文號:'SUB'}]}]},b={uid:'b',文號:'D',項次:'2'},c={uid:'c',文號:'D',項次:'6'},u={uid:'u',文號:'U',項次:'8'},gone={uid:'z',文號:'U',deleted:true};
 const rows=[a,b,c,u,gone],original=JSON.stringify(rows),t=b2Compile(src,rows);
 const collapsed=b2Compile(src,[a,u]);collapsed.capture(rows);
 const hidden=b2Compile(src,[a,u]);hidden.capture([a,{uid:'b',文號:'OTHER',文件處理歷程:JSON.stringify([{文號:'REPLY'}])},u]);
 const mismatch=b2Compile(src,[a]);mismatch.capture([b]);
 const legacy=b2Compile(src,[u]);legacy.capture([u,{uid:'x',文號:'X',展延歷程:[{監造回覆文號:'U'}]}]);
 return [
 ['distinct UID ambiguity',t.find('D')===null&&t.ambiguous('D')],
 ['order invariant',b2Compile(src,[c,b,a]).find('D')===null],
 ['duplicate existence remains true',t.has('D')],
 ['unique parent and deleted exclusion',t.find('U')===u&&!t.ambiguous('U')],
 ['missing doc',t.find('MISSING')===null&&!t.has('MISSING')],
 ['same UID root/stage',t.find('REPLY')===a&&t.find('SUB')===a],
 ['raw duplicate survives projection',collapsed.find('D')===null&&collapsed.has('D')],
 ['raw hidden stage conflict',hidden.find('REPLY')===null&&hidden.ambiguous('REPLY')],
 ['raw/local owner mismatch',mismatch.find('D')===null],
 ['legacy collision',legacy.find('U')===null],
 ['read-only input',JSON.stringify(rows)===original],
 ['raw capture does not retain deleted owner',!t.ambiguous('U')]
 ];
}
test('B2 unique parent selection fails closed before and after raw cloud projection on both pages',()=>{
 for(const src of sources.slice(0,2))for(const [name,ok] of b2Cases(src))assert.ok(ok,name);
});
test('B2 parent guards precede normal writes and preserve document existence checks',()=>{
 for(const src of sources.slice(0,2)){
  assert.ok(src.includes('if(rB2HasDocumentNo(data["文號"]))'));
  assert.ok(src.includes('上階文號對應多筆資料'));
  assert.ok(src.includes('rB2CaptureParentOwners(rawRows)'));
 }
 assert.ok(sources[0].includes('rB2CaptureParentOwners(rawRows);const prepared='));
 assert.ok(sources[1].includes('docNos.some(rB2ParentAmbiguous)'));
 assert.ok(sources[1].includes('if(source&&context.ambiguous)'));
 assert.ok(sources[1].includes('if(!key||rB2ParentAmbiguous(docNo))return null;'));
});


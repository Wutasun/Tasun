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
 const fn=new Function('rows','r611ActiveUniqueRowsForSeq','r806ParentDocNos','r706Text','logicalKey','r897DocumentEvents','r715ValueKey','r706FindParentByDocNo','nextRegisterSeq','r783FindFormControl',helper(src)+src.slice(a,b)+'return {r1046ParentRowSeqByDocNo,r1046RegisterSeqValue};')(rows,()=>rows,x=>[x],x=>String(x??''),x=>x.uid,()=>[{docNo:'REPLY',parentUid:'second'}],x=>String(x??''),x=>rows.find(r=>r.文號===x),()=> '11',(form)=>({value:form.parent}));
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

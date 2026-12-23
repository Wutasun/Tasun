'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const stats=fs.readFileSync(path.join(__dirname,'..','汐東文件統計表.html'),'utf8');
const manager=fs.readFileSync(path.join(__dirname,'..','汐東文件管理表.html'),'utf8');
const norm=x=>String(x??'').trim(),field=(r,k)=>r?.[k]??'',direction=x=>['收文','發文'].includes(x)?x:'';
const FIELDS={direction:'direction',docNo:'docNo',docDate:'docDate',receiveDate:'receiveDate',reviewResult:'reviewResult',replyUnit:'replyUnit',replyNo:'replyNo',replyDate:'replyDate',extensionSubmitNo:'extensionSubmitNo',extensionSubmitDate:'extensionSubmitDate'};
const stageList=r=>r.stages||[],stageType=s=>s.type,stageDocNo=s=>s.docNo,stageDate=s=>s.date,extensions=r=>r.extensions||[];
const common={norm,R706_STAGE_START:'start',R706_STAGE_SUPERVISOR:'supervisor',R706_STAGE_CONTRACTOR:'contractor'};
function extract(src,start,end,name,ctx){
 const a=src.indexOf(start),b=src.indexOf(end,a);assert.ok(a>=0&&b>a);
 return new Function(...Object.keys(ctx),src.slice(a,b)+'return '+name+';')(...Object.values(ctx));
}
const statsEvents=extract(stats,'  function documentEvents(list){','  function r908SupervisorReplyUnitEvents(','documentEvents',{...common,normalizeDirection:direction,normalizeText:norm,logicalKey:r=>r.uid,FIELDS,field,r706StageList:stageList,stageType,r908SupervisorReplyEntries:s=>s.entries||[],stageDocNo,stageDate,R907_REPLY_UNIT_FIELD:'replyUnit',r907ReplyUnitDisplay:norm,r794ReviewRecordValue:()=>'',r794ReviewResultFor:()=>'',extensionHistory:extensions});
const managerEvents=extract(manager,'  function summaryDocumentEvents(list){','  function summarySentEvents(','summaryDocumentEvents',{...common,summaryNormalizeDirection:direction,summaryNormalize:norm,summaryLogicalKey:r=>r.uid,SUMMARY_FIELDS:FIELDS,summaryField:field,summaryDedupe:x=>x,summaryStageList:stageList,summaryStageType:stageType,summaryStageDocNo:stageDocNo,summaryStageDate:stageDate,summaryExtensionHistory:extensions});
function fixture(){return Array.from({length:7},(_,i)=>({uid:'fixture-'+i,direction:i===6?'發文':'收文',docNo:'TEST-'+i}));}
function totals(events){return [events.length,events.filter(e=>e.__tasunDocumentEventDirection==='收文').length,events.filter(e=>e.__tasunDocumentEventDirection==='發文').length];}
test('both pages clarify event counts without relabeling parent rows as events',()=>{
 assert.match(stats,/主資料筆數：<b id="uiCount">/);
 assert.match(stats,/篩選主資料筆數：<b id="uiFiltered">/);
 assert.match(stats,/收發文總件數<\/div><button[^>]+id="kpiTotal"[^>]*>0<\/button><div class="summaryHint">含各階段收發文/);
 assert.match(manager,/收發文總件數<\/span><strong[^>]+id="mgrKpiTotal"[^>]*>…<\/strong><span class="managerSummaryAction">含各階段收發文/);
});
test('seven primary rows with no extra stage yield seven events on both pages',()=>{
 const rows=fixture();for(const fn of [statsEvents,managerEvents])assert.deepEqual(totals(fn(rows)),[7,6,1]);
});
test('one distinct supervisor reply gives eight events; duplicate legacy reply is counted once',()=>{
 const rows=fixture();rows[0].stages=[{type:'supervisor',docNo:'REPLY-1',entries:[{docNo:'REPLY-1',replyUnit:'fixture'}]}];rows[0].replyNo='REPLY-1';
 for(const fn of [statsEvents,managerEvents]){const events=fn(rows);assert.deepEqual(totals(events),[8,6,2]);assert.equal(events.filter(e=>e.__tasunDocumentEventDocNo==='REPLY-1').length,1);}
 assert.equal(rows.length,7);
});

test('manager header contains no literal backslash-n between comments',()=>assert.ok(!manager.includes('-->\\n<!-- R1067：')));

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const page = fs.readFileSync(path.join(__dirname, '..', '汐東收發文明細表.html'), 'utf8');
const start = page.indexOf('function r1127SubjectCapacityFloorPx(');
const end = page.indexOf('\nfunction r993ExactTargetDataWidthPx(', start);
assert.ok(start >= 0 && end > start, 'subject capacity width authority must exist');
const source = page.slice(start, end);

function measureWidth(text) {
  return Array.from(String(text)).reduce((sum, char) => sum + (char.codePointAt(0) > 255 ? 10 : 5), 0);
}
function runFloor({ startSubject, text }) {
  const measured = [];
  const header = { startSubject, dataset: {} };
  const cell = { text };
  const context = vm.createContext({
    Math, Number, String, Array,
    r990WidthFieldLabel: () => '主旨',
    r990IsStartSubjectColumn: value => value.startSubject,
    r990SubjectLimit: value => value.startSubject ? 15 : 20,
    r763HeaderSourceText: () => '主旨',
    r763HeaderGraphemes: value => Array.from(String(value)),
    r990CellDisplayTextWithBreaks: value => value.text,
    r757TextLines: value => String(value).split('\n'),
    r990ChunkDisplayLine: (value, max) => {
      const chars = Array.from(String(value || ''));
      if (chars.length <= max) return [String(value || '')];
      const out = [];
      for (let i = 0; i < chars.length; i += max) out.push(chars.slice(i, i + max).join(''));
      return out;
    },
    r1127RenderedLineMaxPx: () => 0,
    r1012MeasureFinalProjectionTextPx: (_cell, value) => {
      measured.push(String(value));
      return measureWidth(value);
    }
  });
  vm.runInContext(source, context);
  return { px: context.r1127SubjectCapacityFloorPx(header, [cell], 12), header, measured };
}

test('subject width floor measures the actual rendered line and zero left and 0.05cm right body inset', () => {
  const result = runFloor({ startSubject: false, text: 'A1234567890123456789B' });
  assert.equal(result.header.dataset.r1127SubjectCapacityLimit, '20');
  assert.equal(result.header.dataset.r1127SubjectCapacityChars, '20');
  assert.equal(result.header.dataset.r1127SubjectCapacityMode, 'stage-actual-line-px-capped-20');
  assert.equal(result.px, Math.ceil(Math.max(measureWidth('主旨') + (96 / 2.54) * .1, measureWidth('A1234567890123456789') + (96 / 2.54) * .05) + 2));
  assert.ok(!result.measured.includes('國'.repeat(20)), 'full-width surrogate must not inflate mixed-script cells');
});

test('start subject keeps the 15-grapheme cap when measuring natural content width', () => {
  const value = 'A12345678901234';
  const result = runFloor({ startSubject: true, text: value });
  assert.equal(result.header.dataset.r1127SubjectCapacityLimit, '15');
  assert.equal(result.header.dataset.r1127SubjectCapacityChars, '15');
  assert.equal(result.header.dataset.r1127SubjectCapacityMode, 'start-actual-line-px-capped-15');
  assert.equal(result.px, Math.ceil(Math.max(measureWidth('主旨') + (96 / 2.54) * .1, measureWidth(value) + (96 / 2.54) * .05) + 2));
});


test('subject self-heal checks every zone at zero left and 0.05cm right without forcing layout reads', () => {
  const start = page.indexOf('add("officialDocsR1012Subject15ExactNoClip"');
  const end = page.indexOf('},()=>{const t=document.getElementById("officialDocumentTable")', start);
  assert.ok(start >= 0 && end > start, 'subject no-clip self-heal must exist');
  const check = page.slice(start, end);
  assert.match(check, /headers\.every/);
  assert.match(check, /r990SubjectLimit\(th\)===15\|\|r990SubjectLimit\(th\)===20/);
  assert.match(check, /r993TargetPaddingEachSideCm==="0\.05"/);
  assert.match(check, /r933SubjectLeftPaddingCm==="0"/);
  assert.match(check, /r933SubjectRightPaddingCm==="0\.05"/);
  assert.match(check, /getPropertyValue\("padding-left"\)==="0px"/);
  assert.match(check, /getPropertyValue\("padding-inline-start"\)==="0px"/);
  assert.doesNotMatch(check, /getComputedStyle|scrollWidth|clientWidth/);
});

test('already formatted subject cells bypass DOM rewrites and layout reads', () => {
  const fastPath = page.indexOf('function r848SubjectDisplayAlreadyFormatted(');
  const fastPathEnd = page.indexOf('function r848VerifyBodyMax15Cell(', fastPath);
  const applyStart = page.indexOf('function r848ApplyBodyMax15Cell(');
  const applyEnd = page.indexOf('\n  function r1126ApplyDetachedSubjectRules(', applyStart);
  assert.ok(fastPath >= 0 && applyStart > fastPath && applyEnd > applyStart);
  const check = page.slice(fastPath, fastPathEnd);
  const apply = page.slice(applyStart, applyEnd);
  assert.match(check, /r933SubjectLeftPaddingCm!=="0"/);
  assert.match(check, /r933SubjectRightPaddingCm!=="0\.05"/);
  assert.match(check, /r936BodyWrapSignature===signature/);
  assert.match(check, /subject:ltr-contained-block-r1192/);
  assert.doesNotMatch(check, /getComputedStyle|scrollWidth|clientWidth/);
  assert.ok(apply.indexOf('r848SubjectDisplayAlreadyFormatted(cell,max,startSubject)') < apply.indexOf('["padding-top"'),
    'valid subject formatting must be accepted before style writes');
  assert.match(apply, /if\(!overall&&!isSubject\)r936ClearGeneralBodyBreaks\(cell\)/,
    'do not remove and recreate explicit subject line breaks on each render');
  const wrapStart = page.indexOf('function r936WrapHost(');
  const wrapEnd = page.indexOf('\n  function r936BodyHosts(', wrapStart);
  const wrap = page.slice(wrapStart, wrapEnd);
  assert.match(wrap, /setProperty\("display","block","important"\)/);
  assert.match(wrap, /setProperty\("width","100%","important"\)/);
  assert.match(wrap, /ltr-contained-block-r1192/);
});

test('empty subject retains centered header width and header padding', () => {
  const result = runFloor({ startSubject: true, text: '' });
  assert.equal(result.px, Math.max(28, Math.ceil(measureWidth('主旨') + (96 / 2.54) * .1 + 2)));
});

test('supervisor subject lists have no nested inset, preserve item order and leave other fields numbered', () => {
  const start=page.indexOf('function r1226IsDash(');
  const end=page.indexOf('\n',page.indexOf('function r1226ApplyListLayout(',start));
  assert.ok(start>=0&&end>start);
  const context=vm.createContext({});
  vm.runInContext(page.slice(start,end),context);
  const style=()=>{const props=new Map();return {setProperty:(k,v)=>props.set(k,v),getPropertyValue:k=>props.get(k)||''};};
  const makeList=subject=>({dataset:subject?{r1230SubjectList:'1'}:{},style:style(),children:['第一筆主旨','第二筆主旨','—'].map(textContent=>({textContent,style:style(),querySelectorAll:()=>[]}))});
  const subject=makeList(true),other=makeList(false);
  for(const list of [subject,other])context.r1226ApplyListLayout(list);
  assert.equal(context.r1226ListReserveEm(subject),0);
  assert.equal(subject.style.getPropertyValue('padding-left'),'0px');
  assert.equal(subject.style.getPropertyValue('padding-inline-start'),'0px');
  assert.equal(context.r1230VerifySupervisorSubjectList({querySelector:()=>subject}),true);
  assert.deepEqual(subject.children.map(item=>item.textContent),['第一筆主旨','第二筆主旨','—']);
  assert.ok(subject.children.every(item=>item.style.getPropertyValue('list-style-type')==='none'));
  assert.equal(context.r1226ListReserveEm(other),1.6);
  assert.equal(other.style.getPropertyValue('padding-left'),'1.6em');
  assert.equal(other.children[0].style.getPropertyValue('list-style-type'),'decimal');
  assert.equal(other.children[2].style.getPropertyValue('list-style-type'),'none');
  subject.style.setProperty('padding-left','1.6em');
  assert.equal(context.r1230VerifySupervisorSubjectList({querySelector:()=>subject}),false);
  context.r1226ApplyListLayout(subject);
  assert.equal(context.r1230VerifySupervisorSubjectList({querySelector:()=>subject}),true);
  assert.match(page,/if\(field==="主旨"\)list\.dataset\.r1230SubjectList="1"/);
  assert.match(page,/r1230VerifySupervisorSubjectList\(td\)/);
});

test('isolated R939 formatter uses the explicit main core bridge for supervisor subject helpers', () => {
  const start=page.indexOf('function r1226IsDash(');
  const end=page.indexOf('\n',page.indexOf('function r1226ApplyListLayout(',start));
  const main=vm.createContext({});
  vm.runInContext('(function(){'+page.slice(start,end)+';this.bridge=Object.freeze({isSupervisorSubjectList:r1230IsSupervisorSubjectList,verifySupervisorSubjectList:r1230VerifySupervisorSubjectList,listReserveEm:r1226ListReserveEm,applyListLayout:r1226ApplyListLayout});}).call(this);',main);
  assert.match(page,/isSupervisorSubjectList:r1230IsSupervisorSubjectList,verifySupervisorSubjectList:r1230VerifySupervisorSubjectList/);
  const marker='<script id="tasun-r939-all-table-cell-display-single-authority">';
  const scriptStart=page.indexOf(marker)+marker.length,scriptEnd=page.indexOf('</script>',scriptStart);
  assert.ok(scriptStart>=marker.length&&scriptEnd>scriptStart);
  const script=page.slice(scriptStart,scriptEnd);
  assert.doesNotMatch(script, /\br1230(?:IsSupervisorSubjectList|VerifySupervisorSubjectList)\(/);
  const window={__TASUN_DETAIL_CORE_BRIDGE__:{...main.bridge,heavyLaneSchedule:()=>1,heavyLaneCancel:()=>true,heavyLanePriorities:{P4:4}}};
  const context=vm.createContext({window,document:{readyState:'loading',addEventListener(){}},console});
  vm.runInContext(script,context);
  const style=()=>{const props=new Map();return {setProperty:(k,v)=>props.set(k,v),getPropertyValue:k=>props.get(k)||''};};
  const list={dataset:{r1230SubjectList:'1'},style:style(),children:[],closest:()=>null,matches:selector=>selector==='ol.r908SupervisorAlignedList'};
  const cell={tagName:'TD',dataset:{},querySelectorAll:()=>[list]};
  assert.equal(window.__TASUN_R945_CELL_DISPLAY_AUTHORITY__.applyTextInsets(cell),true);
  assert.equal(list.style.getPropertyValue('padding-left'),'0px');
  assert.equal(list.style.getPropertyValue('padding-inline-start'),'0px');
});

for(const mode of ['row throws','commit throws','scheduler rejects','success'])test('cooperative startup render settles: '+mode,async()=>{
  const start=page.indexOf('const R1103_RENDER_BUDGET_MS=R1113_RENDER_BUDGET_MS;');
  const end=page.indexOf('async function r1103WaitForCurrentRender(',start);
  assert.ok(start>=0&&end>start);
  let queued,aborted='',cleared=0;
  const window={__TASUN_R710_TABLE_RENDER_ACTIVE__:true};
  const context=vm.createContext({window,document:{body:{removeAttribute(){}}},R1113_RENDER_BUDGET_MS:4,R1113_PRIORITY:{P2:2},r710RenderToken:1,r1113HeavyLaneCancel:()=>true,r1113CanCommitRender:()=>true,r1113HeavyLaneSchedule:(_owner,_p,_reason,_budget,fn)=>{if(mode==='scheduler rejects')return 0;queued=fn;return 1;},r710AppendRenderedRow:()=>{if(mode==='row throws')throw Error('synthetic row error');}});
  vm.runInContext(page.slice(start,end)+';this.pendingRender=()=>r1103RenderState;',context);
  const ok=context.r1103ScheduleCooperativeRows([{}],{replaceChildren(){cleared++;}},[],[],1,()=>{if(mode==='commit throws')throw Error('synthetic commit error');window.__TASUN_R710_TABLE_RENDER_ACTIVE__=false;window.__TASUN_R710_TABLE_RENDER_COMPLETE__=true;return true;},'startup',{},code=>{aborted=code;});
  if(mode==='scheduler rejects'){assert.equal(ok,false);assert.equal(context.pendingRender(),null);assert.equal(aborted,'cooperative-start-schedule-rejected');return;}
  const pending=context.pendingRender();assert.ok(pending);queued();
  assert.equal(await pending.completion,mode==='success');
  assert.equal(context.pendingRender(),null);
  assert.equal(window.__TASUN_R710_TABLE_RENDER_ACTIVE__,false);
  if(mode!=='success'){assert.equal(aborted,'cooperative-render-exception');assert.equal(cleared,1);assert.equal(window.__TASUN_R710_TABLE_RENDER_COMPLETE__,false);assert.match(window.__TASUN_R1103_COOPERATIVE_RENDER_ERROR__.message,/synthetic/);}
});


test('notes use canonical intrinsic width and visible projection remeasurement', () => {
  const from=page.indexOf('function r993ExactTargetDataWidthPx('),to=page.indexOf('\nfunction r994CompactHeaderFloorPx(',from);
  assert.ok(from>=0&&to>from);
  const header={dataset:{},text:'備註'},cell={text:'檢送修正圖說及相關文件',querySelector:()=>null};
  const context=vm.createContext({
    r990WidthFieldLabel:()=> '備註',r1226IsIncomingFile:()=>false,r1226IsDateDeadline:()=>false,
    R828_REGULAR_WIDTH_CAP_CHARS:15,r757TextLines:v=>String(v).split('\n'),r990CellDisplayTextWithBreaks:v=>v.text,
    r990ChunkDisplayLine:(v,n)=>Array.from({length:Math.ceil(v.length/n)},(_,i)=>v.slice(i*n,(i+1)*n)),
    r993MeasureTextPx:(_c,v)=>measureWidth(v),r1012MeasureFinalProjectionTextPx:(_c,v)=>measureWidth(v),
    r840IsDocNoLabel:()=>false,r1127RenderedLineMaxPx:c=>c===cell?130:20,r1127SubjectCapacityFloorPx:()=>0
  });
  vm.runInContext(page.slice(from,to),context);
  assert.equal(context.r993ExactTargetDataWidthPx(header,[cell],16),Math.ceil(130+96/2.54*.1+3));
  assert.equal(context.r993ExactTargetDataWidthPx(header,[],16),28);
  assert.match(page,/rawPx=\(subject\|\|r990WidthFieldLabel\(header\)==="備註"/);
  assert.match(page,/measureVisibleDocumentColumn:[^\n]+if\(label!=="備註"&&label!=="主旨"/);
  assert.match(page,/subjectFloors=cells\.map\([^\n]+if\(label!=="備註"&&label!=="主旨"/);
});


for (const filename of ['汐東收發文明細表.html','汐東收發文登錄表.html']) {
  test(filename+' supervisor version is optional, ordered, deduplicated and legacy-import safe',()=>{
    const html=fs.readFileSync(path.join(__dirname,'..',filename),'utf8');
    const fields=html.match(/const R706_SUPERVISOR_FIELDS=([^;]+);/)[1];
    const ctx=vm.createContext({
      R901_REPLY_UNIT_FIELD:'回覆單位',R846_SUPERVISOR_ISSUE_DATE_FIELD:'發文日期',R902_CONTRACTOR_EXTENSION_DATE_FIELD:'展延日期',
      R798_CONTRACTOR_REPLY_DUE_FIELD:'回覆期限',R798_CONTRACTOR_REPLY_DAYS_FIELD:'距今天數',R806_PARENT_DOCS_FIELD:'上階文號',
      R706_STAGE_SUPERVISOR:'監造回覆',R706_STAGE_CONTRACTOR:'統包回覆',r706Text:v=>String(v??'').trim(),r715ValueKey:v=>v.toLowerCase(),
      r706ActiveRows:()=>[{stages:[{ '階段類型':'監造回覆',entries:[{'版本':' A版 '},{'版本':'a版'},{'版本':'B版'},{'版本':'—'},{'版本':'C版',deleted:true},{}]},{'階段類型':'統包回覆',entries:[{'版本':'X版'}]}]}],
      r706ActiveStages:r=>r.stages,r908SupervisorReplies:s=>s.entries.filter(e=>!e.deleted)
    });
    vm.runInContext('const R706_SUPERVISOR_FIELDS='+fields+';this.fields=R706_SUPERVISOR_FIELDS;',ctx);
    const names=Array.from(ctx.fields);assert.equal(names[names.indexOf('主旨')+1],'版本');
    const begin=html.indexOf('function r1233SupervisorVersionOptions('),end=html.indexOf('\nfunction r844FieldOptionValues(',begin);
    vm.runInContext(html.slice(begin,end),ctx);assert.deepEqual(Array.from(ctx.r1233SupervisorVersionOptions()),['A版','B版']);
    const importStart=html.indexOf('function r802ImportStageFields('),importEnd=html.indexOf('\n}',importStart);
    const importSource=html.slice(importStart,html.indexOf('\n',importStart)).endsWith('}')?html.slice(importStart,html.indexOf('\n',importStart)):html.slice(importStart,importEnd+2);
    vm.runInContext(importSource,ctx);
    const old=names.filter(f=>f!=='版本');
    assert.deepEqual(Array.from(ctx.r802ImportStageFields('監造回覆',old.length+1,['上階文號',...old])),['上階文號',...old]);
    assert.deepEqual(Array.from(ctx.r802ImportStageFields('監造回覆',names.length+1,['上階文號',...names])),['上階文號',...names]);
    assert.match(html,/if\(field==="版本"&&\(entry\[field\]===undefined\|\|entry\[field\]===null\)\)return/);
    assert.match(html,/allowDelete:r715FieldKey\(name\)==="版本"&&opts.stageType===R706_STAGE_SUPERVISOR\?false/);
    assert.match(html,/if\(r715FieldKey\(field\)==="版本"&&stageType===R706_STAGE_SUPERVISOR\)return r1233SupervisorVersionOptions\(\)/);
    assert.match(html,/stageType:R706_STAGE_SUPERVISOR,prefix:prefix\+index/);
    assert.doesNotMatch(html,/R715_NO_DELETE_FIELDS=new Set\(\["版本"/);
  });
}


test('extension markers are derived per active stage and preserve source notes',()=>{
  const begin=page.indexOf('function r1234HasExtension('),end=page.indexOf('function r820DetailCellDisplayValue(',begin);
  assert.ok(begin>=0&&end>begin);
  const ctx=vm.createContext({r706Text:v=>String(v??'').trim()});
  vm.runInContext(page.slice(begin,end),ctx);
  const row={'展延日期':'2026-12-20','備註':'原備註'};
  assert.equal(ctx.r1234ExtensionNote(row,row['備註']),'原備註；展延');
  assert.equal(row['備註'],'原備註');
  assert.equal(ctx.r1234ExtensionNote(row,'原備註；展延'),'原備註；展延');
  assert.equal(ctx.r1234ExtensionNote({'展延日期(統包)':'2026-12-20'},''),'展延');
  for(const obj of [{},{'展延日期':'—'},{'展延日期':'2026-12-20',deleted:true}])assert.equal(ctx.r1234ExtensionNote(obj,'原備註'),'原備註');
  const props={};const host={style:{setProperty:(k,v)=>props[k]=v},querySelectorAll:()=>[]};
  ctx.r1234ExtensionStyle(host,row);assert.equal(props.color,'#d32f2f');assert.equal(props['font-weight'],'700');
  assert.match(page,/r1234ExtensionStyle\(item,entry\)/);
});

test('register rebuild retains same-parent supervisor drafts and add button follows cards',()=>{
  const html=fs.readFileSync(path.join(__dirname,'..','汐東收發文登錄表.html'),'utf8');
  assert.match(html,/if\(type===R706_STAGE_SUPERVISOR&&form.dataset.r706StageType===R706_STAGE_SUPERVISOR&&previousSource===oldSource\)preserve\[R908_SUPERVISOR_REPLIES_FIELD\]=r908CollectSupervisorReplyEntries\(form\)/);
  assert.match(html,/editor.insertBefore\(card,add\);editor.dispatchEvent/);
});

test('durable edit reveal preempts stale interaction work and captures fresh projection before background sync',()=>{
  const begin=page.indexOf('async function saveEdit(){'),end=page.indexOf('\n}',begin);
  const save=page.slice(begin,end);
  const preempt=save.indexOf('r1234-edit-save-preempt'),revision=save.indexOf('r1113BumpProjectionRevision("r1234-edit-save-visible-commit")'),reveal=save.indexOf('r1102ScheduleInteractionRender("r1116-edit-save-reveal",candidateDoc,0,r1136CaptureInteractionProjection'),sync=save.indexOf('r1111ScheduleEditSaveBackground(candidate,candidateDoc,sessionOk)');
  assert.ok(preempt>=0&&revision>preempt&&reveal>revision&&sync>reveal);
});

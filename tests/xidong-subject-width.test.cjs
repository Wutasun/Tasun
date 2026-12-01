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

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const page = fs.readFileSync(path.join(ROOT, '捷運汐止東湖線-材料查驗管控表.html'), 'utf8');
const workerSource = fs.readFileSync(path.join(ROOT, 'tasun-api/worker_tasun.js'), 'utf8');

function scriptBodies(html) {
  return [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
    .filter(([, attrs, body]) => body.trim() && !/type\s*=\s*["']application\/(?:ld\+)?json/i.test(attrs))
    .map(([, , body]) => body);
}

function workerHelpers(db) {
  const source = workerSource.replace('export default {', 'globalThis.worker = {') +
    '\nglobalThis.testHelpers = { prepareMaterialRowsForMerge, materialItemNumber };';
  const context = { DB: db, Date, JSON, Map, Set, Number, String, Math, Object, Array, Promise, Error };
  vm.runInNewContext(source, context, { filename: 'worker_tasun.js' });
  return context.testHelpers;
}

function mockDb(rows = [], sequence = 0) {
  const store = { value: sequence };
  return {
    store,
    prepare(sql) {
      return {
        args: [],
        bind(...args) { this.args = args; return this; },
        async all() {
          if (/FROM tasun_rows/.test(sql)) return { results: rows.map(row => ({ ...row })) };
          throw new Error('Unexpected all query: ' + sql);
        },
        async first() {
          if (/SELECT json FROM tasun_store/.test(sql)) return store.value ? { json: String(store.value) } : null;
          if (/UPDATE tasun_store/.test(sql) && /RETURNING json/.test(sql)) {
            if (/SET json=\?/.test(sql)) {
              const requested = Number(this.args[0]);
              if (store.value >= Number(this.args[4])) return null;
              store.value = requested;
              return { json: String(store.value) };
            }
            return { json: String(++store.value) };
          }
          throw new Error('Unexpected first query: ' + sql);
        },
        async run() {
          if (/INSERT INTO tasun_store/.test(sql)) store.value = Math.max(store.value, Number(this.args[1]) || 0);
          else throw new Error('Unexpected run query: ' + sql);
          return { success: true };
        },
      };
    },
  };
}

function storedRow(uid, itemNo, options = {}) {
  return {
    resourceKey: 'sxdh-material-inspection-control',
    uid,
    data: JSON.stringify({ '項次': itemNo, '查驗類別': options.category || '施工', '單位': '組' }),
    updatedAt: options.updatedAt || 100,
    rev: options.rev || 100,
    deleted: options.deleted ? 1 : 0,
  };
}

test('material form exposes editable distinct-value dropdown inputs and role-based item number', () => {
  assert.doesNotThrow(() => scriptBodies(page).forEach((body, index) => new vm.Script(body, { filename: `material-page-${index}.js` })));
  assert.match(page, /FORM_SUGGEST_FIELDS_R1171\s*=\s*\["進料數量",\s*"單位"\]/);
  assert.match(page, /active-table-column-unique-r1171/);
  assert.match(page, /else if\(f==="進料數量"\) input='<input id=/);
  assert.match(page, /type="number" min="0" step="any" inputmode="decimal" list=/);
  assert.match(page, /else if\(f==="單位"\) input='<input id=/);
  assert.match(page, /type="text" list=/);
  assert.match(page, /input\.setAttribute\("data-options-source","active-table-column-unique-r1171"\)/);
  assert.match(page, /row\[field\]/);
  assert.match(page, /values\.sort\(function\(a,b\).*localeCompare/);
  assert.match(page, /isAdmin\(\) && state\.formMode==="edit" \? \["項次"\]\.concat/);
  assert.doesNotMatch(page, /function renumber\(rows\)\{ var i=1/);
  assert.match(page, /renumber\(incoming\.filter\([\s\S]{0,240}\),tombs\)/);
});

test('request number dropdown keeps existing suggestions and allows direct text editing', () => {
  assert.match(page, /FORM_EDITABLE_DROPDOWN_FIELDS_R1172\s*=\s*\["抽查申請單編號"\]/);
  assert.match(page, /else if\(FORM_EDITABLE_DROPDOWN_FIELDS_R1172\.indexOf\(f\)>=0\) input='<div class="line dropdownLine"><input id="'.*type="text" list="'.*<datalist id="'.*可直接修改或輸入編號/);
  assert.match(page, /var list=qs\("#f"\+cssSelR570\(field\)\+"-options"\), values=uniqueFieldOptionsR570\(field,cur\)/);
  assert.match(page, /data-options-source","active-table-rows-unique-plus-added-r1172/);
  assert.match(page, /materialInspectionControlR1172EditableRequestNumber/);
  assert.match(page, /control\.tagName==="INPUT" && control\.getAttribute\("list"\)/);
});

test('editing other fields does not reject an unchanged existing item number', () => {
  assert.match(page, /var originalData=parse\(state\.formInitial\|\|"\{\}",\{\}\);/);
  assert.match(page, /var itemNumberChanged=validItemNumberR1171\(originalData\["項次"\]\)!==itemNo;/);
  assert.match(page, /if\(itemNumberChanged\)\{\s*var duplicate=\(state\.materialItemReuseEnabled\?state\.rows:state\.rows\.concat\(deletedRows\(\)\)\)\.some/);
});

test('Worker keeps existing item numbers authoritative for write users', async () => {
  const db = mockDb([storedRow('row-a', 4)], 4);
  const helpers = workerHelpers(db);
  const result = await helpers.prepareMaterialRowsForMerge({ DB: db }, [{ uid: 'row-a', '項次': 900, '查驗類別': '物料', updatedAt: 200, rev: 200 }], 'write', 300);
  assert.equal(result.length, 1);
  assert.equal(result[0]['項次'], 4);
  assert.equal(result[0]['查驗類別'], '物料');
  assert.ok(result[0].updatedAt > 200, 'server correction must win the client merge');
});

test('Worker assigns new write rows from persistent sequence and never reuses a deleted number', async () => {
  const db = mockDb([storedRow('deleted-row', 7, { deleted: true })], 12);
  const helpers = workerHelpers(db);
  const result = await helpers.prepareMaterialRowsForMerge({ DB: db }, [{ uid: 'new-row', '項次': 1, '查驗類別': '施工', updatedAt: 200, rev: 200 }], 'write', 300);
  assert.equal(result.length, 1);
  assert.equal(result[0]['項次'], 13);
  assert.equal(db.store.value, 13);
});

test('Admin reuses a historical or unused gap but never another active number', async () => {
  const db=mockDb([storedRow('row-a',4),storedRow('row-b',5),storedRow('deleted-row',1,{deleted:true})],8);
  const helpers=workerHelpers(db);
  for(const value of [1,6,9]){
    const result=await helpers.prepareMaterialRowsForMerge({DB:db},[{uid:'row-a','項次':value,updatedAt:200,rev:200}],'admin',300);
    assert.equal(result.find(r=>r.uid==='row-a')['項次'],value);
    assert.equal(result.some(r=>r.uid==='deleted-row'),false);
  }
  assert.equal(db.store.value,9);
  await assert.rejects(helpers.prepareMaterialRowsForMerge({DB:db},[{uid:'row-a','項次':5,updatedAt:200,rev:200}],'admin',300),{code:'ITEM_NUMBER_DUPLICATE'});
  await assert.rejects(helpers.prepareMaterialRowsForMerge({DB:db},[{uid:'row-a','項次':0,updatedAt:200,rev:200}],'admin',300),{code:'ITEM_NUMBER_INVALID'});
});
test('shared historical number does not renumber live rows or historical tombstones during later sync',async()=>{
  const db=mockDb([storedRow('deleted-row',2,{deleted:true}),storedRow('active-row',2)],8);
  const helpers=workerHelpers(db);
  for(const role of ['write','admin']){
    assert.equal((await helpers.prepareMaterialRowsForMerge({DB:db},[],role,300)).length,0);
    assert.equal((await helpers.prepareMaterialRowsForMerge({DB:db},[{uid:'deleted-row','項次':7,deleted:true,updatedAt:200,rev:200}],role,300)).length,0);
    assert.equal(db.store.value,8);
  }
});
test('new Admin and Write rows always use the monotonic sequence',async()=>{
 const db=mockDb([storedRow('old',1,{deleted:true})],12);
 const h=workerHelpers(db);
 for(const [role,number] of [['admin',13],['write',14]]){
  const result=await h.prepareMaterialRowsForMerge({DB:db},[{uid:'new-'+role,'項次':1,updatedAt:200,rev:200}],role,300);
  assert.equal(result[0]['項次'],number);
 }
});
test('material item field matches construction form visibility without changing server numbering',()=>{
 const source=page.match(/function formFieldsR1171\(\)\{[^\n]+\}/)[0];
 const ctx={FORM_FIELDS_ORDER_R572:['查驗類別','附件'],state:{formMode:'add'},isAdmin:()=>false};
 vm.createContext(ctx);vm.runInContext(source,ctx);
 const fields=()=>Array.from(vm.runInContext('formFieldsR1171()',ctx));
 assert.deepEqual(fields(),['查驗類別','附件']);
 ctx.isAdmin=()=>true;assert.deepEqual(fields(),['查驗類別','附件']);
 ctx.state.formMode='edit';assert.deepEqual(fields(),['項次','查驗類別','附件']);
 ctx.isAdmin=()=>false;assert.deepEqual(fields(),['查驗類別','附件']);
 assert.match(page,/if\(state\.formMode==="add"\) data\["項次"\]=Math\.max\(Number\(state\.nextItemNo\)\|\|0,nextItemNumberR1171\(rows\.concat\(deletedRows\(\)\)\)\)/);
 assert.match(page,/else delete data\["項次"\]/);
 assert.match(page,/state\.formMode=row \? "edit" : "add";[^\n]+\n\s*buildForm\(\)/);
});

test('admin edit prechecks the server-issued item floor without blocking unchanged existing numbers', () => {
  const extract = name => {
    const start = page.indexOf('    function ' + name + '(');
    assert.ok(start >= 0, name);
    const end = page.indexOf('\n    function ', start + 1);
    return page.slice(start, end);
  };
  const ctx = { state: {serverNextItemNo: 0}, n: v => String(v ?? '').trim() };
  vm.createContext(ctx);
  vm.runInContext(['validItemNumberR1171','rememberServerNextItemNumberR1171','retiredItemNumberR1171'].map(extract).join('\n'), ctx);
  ctx.rememberServerNextItemNumberR1171(10);
  ctx.rememberServerNextItemNumberR1171(5);
  ctx.rememberServerNextItemNumberR1171('invalid');
  assert.equal(ctx.state.serverNextItemNo, 10);
  assert.equal(ctx.retiredItemNumberR1171(4, 4, 10), false);
  assert.equal(ctx.retiredItemNumberR1171(6, 4, 10), true);
  assert.equal(ctx.retiredItemNumberR1171(10, 4, 10), false);
  assert.equal(ctx.retiredItemNumberR1171(2, 4, 0), false);
  assert.equal((page.match(/rememberServerNextItemNumberR1171\(js\.nextItemNumber\)/g)||[]).length, 2);
  const save = extract('saveForm');
  assert.ok(save.indexOf('if(!state.materialItemReuseEnabled&&retiredItemNumberR1171(') < save.indexOf('saveLocal('));
  assert.match(save,/state\.materialItemReuseEnabled\?state\.rows:state\.rows\.concat/);
  assert.match(save,/return saveMaterialItemEditR1242\(/);
  assert.match(save, /state\.formMode==="edit" && isAdmin\(\)/);
});

test('assigned and existing item numbers remain in ascending numeric order without renumbering valid items', () => {
  const extract = name => {
    const start = page.indexOf('    function ' + name + '(');
    const end = page.indexOf('\n    function ', start + 1);
    assert.ok(start >= 0 && end > start);
    return page.slice(start, end);
  };
  const ctx = { n: v => String(v ?? '').trim(), dedupeRows: rows => rows.slice() };
  vm.createContext(ctx);
  vm.runInContext(['validItemNumberR1171','nextItemNumberR1171','renumber'].map(extract).join('\n'), ctx);
  const rows = [{uid:'a','項次':10},{uid:'b','項次':2},{uid:'c','項次':''},{uid:'d','項次':9}];
  const result = ctx.renumber(rows,[{uid:'deleted','項次':15}]);
  assert.deepEqual(Array.from(result, r=>[r.uid,Number(r['項次'])]), [['b',2],['d',9],['a',10],['c',16]]);
  assert.equal(rows[2]['項次'],'');
  assert.match(page,/function renderRows\(rows, source\)[\s\S]{0,350}\.sort\(function\(a,b\)\{ return Number\(a && a\["項次"\]/);
  assert.match(page,/state\.rows\.slice\(\)\.sort\(function\(a,b\)\{ return Number\(a && a\["項次"\]/);
});

test('standalone admin item edit sends one versioned row, confirms independently, and never caches a rejected attempt',async()=>{
 const start=page.indexOf('    async function saveMaterialItemEditR1242('),end=page.indexOf('    function openView(',start);
 const current={uid:'row',updatedAt:10,rev:10,'項次':4,'附件':'unchanged','抽查項目':'before'};
 const next={...current,updatedAt:20,rev:20,'項次':1,'抽查項目':'edited'};
 const base={uid:'row',updatedAt:10,rev:10,previousAttachment:'unchanged'};
 const persisted={...next,updatedAt:21,rev:22};
 for(const mode of ['ok','reject','mismatch']){
  const calls=[],merges=[],messages=[],button={disabled:false};
  const state={rows:[current],syncing:false,formUid:'row',candidateFormBase:base,cloudConfirmed:true};
  const ctx={state,FIELDS:['項次','附件','抽查項目'],n:v=>String(v??''),isAdmin:()=>true,attachmentOwner:()=> 'admin',validItemNumberR1171:Number,qs:()=>button,
   RESOURCE_KEY:'material',PAGE_KEY:'page',PAGE_FILE:'page.html',toast:s=>messages.push(s),setBadge(){},applyMaterialAttachmentPolicy(){},rememberServerNextItemNumberR1171(){},deletedRows:()=>[],mergeIncoming:(a,b)=>merges.push(b),refreshOptions(){},renderRows(){},filteredRows:()=>[],closeOverlay(){},
   apiPost:async(path,body)=>{calls.push({path,body});if(path.endsWith('/merge'))return mode==='reject'?{ok:false,error:'ITEM_NUMBER_DUPLICATE'}:{ok:true,rows:[persisted]};return {ok:true,rows:[mode==='mismatch'?{...persisted,'抽查項目':'wrong'}:persisted]};}
  };
  vm.createContext(ctx);vm.runInContext(page.slice(start,end),ctx);
  assert.equal(await ctx.saveMaterialItemEditR1242(current,next,base),mode==='ok');
  assert.equal(calls[0].body.payload.rows.length,1);assert.equal(calls[0].body.payload.itemNumberBase.previousItemNumber,4);
  assert.equal(calls.length,mode==='reject'?1:2);
  assert.equal(merges.length,mode==='ok'?1:0);assert.equal(state.rows[0]['項次'],4);
  assert.equal(button.disabled,false);assert.equal(state.syncing,false);
 }
});

const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const html=fs.readFileSync(require('node:path').join(__dirname,'../汐東收發文明細表.html'),'utf8');
function section(a,b){const i=html.indexOf(a),j=html.indexOf(b,i);assert.ok(i>=0&&j>i);return html.slice(i,j);}
test('review column belongs to each supervisor stage only, preserving total column count',()=>{
 const ctx=vm.createContext({R706_STAGE_START:'start',R706_STAGE_SUPERVISOR:'supervisor',R706_STAGE_CONTRACTOR:'contractor',R806_PARENT_DOCS_FIELD:'parent',R789_DETAIL_TABLE_BASE_FIELDS:['文號','主旨','展延日期'],R796_DETAIL_SUPERVISOR_HOME_FIELDS:['文號','主旨','展延日期(統包)','審查結果','是否需要\n回覆來文'],R706_CONTRACTOR_FIELDS:['文號','展延日期'],r706StageSlots:()=>[{type:'supervisor',count:1},{type:'contractor',count:1},{type:'supervisor',count:2},{type:'supervisor',count:3}]});
 vm.runInContext(section('function r796DisplayColumn(','function r795DetailStageSlots('),ctx);
 const plan=vm.runInContext('r796DetailDisplayPlan([])',ctx);
 assert.equal(plan.baseColumns.some(c=>c.field==='審查結果'),false);
 for(const slot of plan.slots){const reviews=slot.columns.filter(c=>c.field==='審查結果');assert.equal(reviews.length,slot.type==='supervisor'?1:0);if(reviews.length){const c=reviews[0],i=slot.columns.indexOf(c);assert.equal(c.sourceCount,slot.count);assert.equal(c.visualCount,slot.count);assert.equal(c.carried,false);assert.equal(slot.columns[i-1].field,'展延日期(統包)');assert.equal(slot.columns[i+1].field,'是否需要\n回覆來文');}}
 assert.equal(plan.totalColumns,24);
 assert.match(html,/R796_CARRIED_SUPERVISOR_FIELDS=Object.freeze\(\[\]\)/);
});
test('real supervisor cell renderer uses every active review result in order, including duplicates and blank positions',()=>{
 function node(){return {children:[],dataset:{},classList:{add(){}},style:{setProperty(){}},textContent:'',appendChild(n){this.children.push(n);},replaceChildren(){this.children=[];}};}
 const ctx=vm.createContext({document:{createElement:()=>node()},R901_REPLY_UNIT_FIELD:'unit',R706_LINK_FIELDS:new Set(),r908SupervisorReplies:stage=>stage.entries.filter(e=>!e.deleted),r820DetailCellDisplayValue:(entry,field)=>entry[field]||'',r1226ApplyListLayout(){}});
 vm.runInContext(section('function r908AppendSupervisorAlignedList(','function r706AppendCell('),ctx);
 const td=node(),stage={entries:[{'審查結果':'N1'},{'審查結果':'N2'},{'審查結果':'N2'},{'審查結果':''},{'審查結果':'deleted',deleted:true}]};
 ctx.td=td;ctx.stage=stage;
 vm.runInContext('r908AppendSupervisorAlignedList(td,stage,"審查結果")',ctx);
 assert.deepEqual(td.children[0].children.map(e=>e.textContent),['N1','N2','N2','—']);assert.equal(td.dataset.r908EntryCount,'4');
 assert.match(html,/stageType===R706_STAGE_SUPERVISOR&&R706_SUPERVISOR_FIELDS.includes\(field\)/);
});

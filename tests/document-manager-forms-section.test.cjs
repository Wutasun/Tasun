'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'..','汐東文件管理表.html'),'utf8');
const line=prefix=>src.split('\n').find(x=>x.trim().startsWith(prefix));
const render=line('function render('),allowed=line('function buttonAllowed('),statsLine=line('const STATISTICS=');
const fixture=new Function('grant',`const PAGE_FILE="汐東文件管理表.html",PAGE_KEY="xidong-doc-manager",session={user:"fixture",role:"write"};const readPermMatrix=()=>grant===undefined?{}:{users:{fixture:{[PAGE_FILE]:{official_doc_statistics:grant}}}};${statsLine}${allowed}const BUTTONS=[{key:"doc1"},{key:"doc2"},{key:"inspection_control_a"},{key:"inspection_control_b"}];const makeButton=x=>x;const withVersion=x=>x+"?v=fixture";let issued=0;const issueTicket=()=>issued++,toast=()=>{};const list=()=>({innerHTML:"",items:[],appendChild(x){this.items.push(x)}});const doc=list(),ins=list(),hint={hidden:true},stats={attrs:{},classList:{toggle(k,v){this.disabled=v}},setAttribute(k,v){this.attrs[k]=v}};const $=k=>({"#docModuleBar":doc,"#inspectionModuleBar":ins,"#btnStatisticsTop":stats,"#formsAccessHint":hint}[k]);${render}render();let prevented=false;stats.onclick({preventDefault(){prevented=true}});return {docs:doc.items.length,inspection:ins.items.length,hidden:stats.classList.disabled,hint:hint.hidden,aria:stats.attrs["aria-disabled"],issued,prevented,href:stats.href};`);
test('document manager has one statistics entry in its own forms section after inspection',()=>{
 const start=src.indexOf('id="formsSection"'),end=src.indexOf('</section>',start);
 assert.ok(start>src.indexOf('id="inspectionSection"')&&end>start);
 const section=src.slice(start,end);
 assert.match(section,/<div class="sectionTitle">表單<\/div>/);
 assert.match(section,/id="formsModuleBar"/);
 assert.match(section,/id="btnStatisticsTop" href="汐東文件統計表.html"/);
 assert.equal((src.match(/id="btnStatisticsTop"/g)||[]).length,1);
 assert.equal(src.slice(src.indexOf('<header class="topbar'),src.indexOf('</header>',src.indexOf('<header class="topbar'))).includes('id="btnStatisticsTop"'),false);
});
test('existing granted Write entry uses versioned link and original ticket',()=>{
 assert.deepEqual(fixture(true),{docs:2,inspection:2,hidden:false,hint:true,aria:'false',issued:1,prevented:false,href:'汐東文件統計表.html?v=fixture'});
});
test('denied or missing grant stays hidden and cannot issue a navigation ticket',()=>{
 for(const grant of [false,undefined])assert.deepEqual(fixture(grant),{docs:2,inspection:2,hidden:true,hint:false,aria:'true',issued:0,prevented:true,href:'汐東文件統計表.html?v=fixture'});
});

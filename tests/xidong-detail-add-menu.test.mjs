import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const src=readFileSync(new URL('../汐東收發文明細表.html',import.meta.url),'utf8');
const start=src.indexOf('function r635CanAddDocument()'),end=src.indexOf('function setupR635FunctionMenu()',start);
assert.ok(start>=0&&end>start);
const core=src.slice(start,end);
test('add menu delegates only to existing authorized register navigation',()=>{
 for(const [role,granted,blocked,disabled,pending,expected] of [['admin',true,false,false,false,true],['write',true,false,false,false,true],['read',true,false,false,false,false],['admin',false,false,false,false,false],['write',true,true,false,false,false],['write',true,false,true,false,false],['write',true,false,false,true,false]]){
  let clicks=0,closed=0;
  const direct={classList:{contains:k=>k==='disabled'&&disabled},getAttribute:()=>null,click:()=>clicks++};
  const add={setAttribute(){},hidden:false,disabled:false};
  const ctx={window:{__TASUN_AUTH_BLOCKED__:blocked},document:{getElementById:id=>id==='btnDirectRegisterR719'?direct:null,documentElement:{classList:{contains:k=>k==='tasun-auth-pending'&&pending}}},canWrite:()=>role==='admin'||role==='write',buttonAllowed:()=>granted,r719DirectRegisterDefinition:()=>({key:'official_doc_register'}),$:k=>k==='#btnDirectRegisterR719'?direct:k==='#r635FunctionAdd'?add:null,closeR635Dropdowns:()=>closed++,toast:()=>{},setTimeout:()=>{},console};
  vm.runInNewContext(core+'\nrefreshR635FunctionMenuLabels();triggerR635FunctionButton("btnDirectRegisterR719");',ctx);
  assert.equal(clicks,Number(expected),role+' '+granted);
  assert.equal(add.hidden,!expected);
  assert.equal(add.disabled,!expected);
  assert.equal(closed,1);
 }
});
test('desktop menu and repair contain one add entry; mobile delegates to same source',()=>{
 const setup=src.slice(end,src.indexOf('function preserveR636CommandNodesBeforeR635Render()',end));
 assert.match(setup,/\{id:"r635FunctionAdd",target:"btnDirectRegisterR719",label:"新增"\}/);
 assert.match(setup,/!panel\.querySelector\("#r635FunctionAdd"\)/);
 assert.match(setup,/triggerR635FunctionButton\("btnDirectRegisterR719"\)/);
 assert.match(src,/if\(!mobileAllowed\(item\)\) return;/);
 assert.match(src,/if\(mobileAllowed\(item\)\)triggerSourceItem\(item\)/);
 assert.match(src,/function mobileAllowed\(item\)\{[^\n]*!item\.hidden&&!item\.disabled[^\n]*aria-disabled[^\n]*tasunPermissionHiddenR709/);
 assert.match(src,/triggerSourceItem\(item\)/);
 assert.match(src,/\["add","#r635FunctionMenuPanel #r635FunctionAdd"\]/);
});

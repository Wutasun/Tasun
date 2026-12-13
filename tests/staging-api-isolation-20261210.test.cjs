const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const files=['捷運汐止東湖線-材料查驗管控表.html','捷運汐止東湖線-施工查驗管控表.html','捷運汐東線事項記錄.html'];
const staging='https://tasun-worker-staging.wutasun.workers.dev';
const production='https://tasun-worker.wutasun.workers.dev';
for(const file of files){
 test(file+' API isolation',()=>{
  const line=fs.readFileSync(file,'utf8').split('\n').find(l=>l.includes('API_BASE')&&l.includes('tasun-g3-pr104-preview'));
  assert.ok(line);
  const expression=line.match(/API_BASE\s*=\s*(.*?)(?:, VERSION_FILE=|;\s*$)/)[1];
  for(const hostname of ['tasun-g3-pr104-preview.pages.dev','tasun-b1-dropbox-qa.tasun-g3-pr104-preview.pages.dev','abc123.tasun-g3-pr104-preview.pages.dev']){
   for(const window of [{},{__TASUN_API_BASE__:production},{TASUN_API_BASE:production},{__TASUN_API_BASE__:'https://example.invalid'}])
    assert.equal(vm.runInNewContext(expression,{location:{hostname},window}),staging);
  }
  assert.equal(vm.runInNewContext(expression,{location:{hostname:'wutasun.github.io'},window:{}}),production);
 });
}


const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const detail=read('汐東收發文明細表.html'),register=read('汐東收發文登錄表.html');
const line=(s,n)=>s.split('\n').find(x=>x.trimStart().startsWith('function '+n+'(')).trim();
const allowed=(s,role,grant,blocked=false)=>Function('session','explicit','window','document',line(s,'allowed')+';return allowed;')(()=>({user:'fixture',role}),()=>grant,{__TASUN_AUTH_BLOCKED__:blocked},{documentElement:{classList:{contains:()=>false}}});
test('A1-9 Read cannot gain write controls via explicit grant; permitted export remains',()=>{
 for(const s of [detail,register]){
  const edit={key:'edit',roles:['admin','write']},exportDef={key:'export',roles:['admin','write','read']};
  assert.equal(allowed(s,'read',true)(edit),false);
  assert.equal(allowed(s,'read',true)(exportDef),true);
  assert.equal(allowed(s,'read',false)(exportDef),false);
  assert.equal(allowed(s,'write',true)(edit),true);
  assert.equal(allowed(s,'write',false)(edit),false);
  assert.equal(allowed(s,'admin',null)(edit),true);
  assert.equal(allowed(s,'admin',true,true)(edit),false);
 }
});
test('A1-9 cloned menu filters disabled sources and rechecks click; repair preserves lock',()=>{
 assert.match(detail,/if\(!mobileAllowed\(item\)\) return;/);
 assert.match(detail,/if\(mobileAllowed\(item\)\)triggerSourceItem\(item\)/);
 assert.match(detail,/if\(!r635ActionAllowed\(id\)\)/);
 const repair=detail.slice(detail.indexOf('function replaceR614ButtonHandler('),detail.indexOf('function repairAndBindR614DetailToolbar('));
 assert.doesNotMatch(repair,/removeAttribute\("disabled"\)/);
 assert.match(detail,/it\.disabled=!ok;it\.classList\.toggle\("tasunPermissionHiddenR709",!ok\)/);
});

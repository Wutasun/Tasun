const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const index = fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
function section(a,b){const start=index.indexOf(a);const end=index.indexOf(b,start);assert.ok(start>=0&&end>start);return index.slice(start,end);}
test('manual backup desktop and mobile proxy fail closed across role transitions',()=>{
 const button=()=>({hidden:true,disabled:true,style:{setProperty(k,v,p){this[k]=v;}}});
 const btnExport=button(), proxy=button();
 let locked=false, downloads=0, listener;
 btnExport.addEventListener=(event,fn)=>{listener=fn;};
 const ctx=vm.createContext({btnExport, CURRENT_USER:null, document:{body:{classList:{contains:()=>locked}},getElementById:()=>proxy},exportBackupNow:()=>downloads++});
 vm.runInContext(section('function isAdminUser(user){','function updateReleaseButtonVisibility(){'),ctx);
 vm.runInContext(section("btnExport.addEventListener('click'",'if(btnRelease) btnRelease.addEventListener'),ctx);
 for(const [role,lock,allowed] of [[null,false,false],['admin',false,true],['write',false,false],['read',false,false],['admin',true,false],['admin',false,true],[null,false,false]]){
  ctx.CURRENT_USER=role?{level:role}:null;locked=lock;
  vm.runInContext('updateBackupButtonVisibility()',ctx);
  for(const b of [btnExport,proxy]){assert.equal(b.hidden,!allowed);assert.equal(b.disabled,!allowed);}
  const before=downloads;listener();assert.equal(downloads-before,allowed?1:0);
 }
});
test('mobile proxy mirrors guarded desktop target and initial markup is hidden',()=>{
 assert.match(index, /id="btnExport" type="button" hidden disabled/);
 assert.match(index, /exportAllowed=!!\(exportTarget && !exportTarget.hidden && !exportTarget.disabled\)/);
 assert.match(index, /exp.hidden=!exportAllowed/);
 assert.match(index, /exp.disabled=!exportAllowed/);
 assert.match(index, /function updateReleaseButtonVisibility\(\)\{\s*updateBackupButtonVisibility\(\)/);
 assert.match(index, /refreshedRole, role:refreshedRole \}\);\s*updateBackupButtonVisibility\(\)/);
 assert.match(index, /exportBackupNow\('exit\/pagehide', \{ download:false \}\)/);
});

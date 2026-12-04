const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const index = fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
function section(a,b){const start=index.indexOf(a);const end=index.indexOf(b,start);assert.ok(start>=0&&end>start);return index.slice(start,end);}
test('manual backup desktop and mobile proxy fail closed across role transitions',()=>{
 const button=()=>({hidden:true,disabled:true,remove(){},style:{setProperty(k,v,p){this[k]=v;}}});
 const btnExport=button(), proxy=button();
 let locked=false, downloads=0, listener;
 btnExport.addEventListener=(event,fn)=>{listener=fn;};
 const ctx=vm.createContext({window:{},btnExport, CURRENT_USER:null, document:{body:{classList:{contains:()=>locked}},getElementById:()=>proxy},exportBackupNow:()=>downloads++});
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
 assert.match(index, /exportAllowed=typeof window\.__TASUN_CAN_MANUAL_BACKUP__/);
 assert.match(index, /else if\(exp\)\{ exp.remove\(\); \}/);
 assert.match(index, /ensureOtherMenu\(\); menu.classList.toggle\('open'\)/);
 assert.match(index, /function updateReleaseButtonVisibility\(\)\{\s*updateBackupButtonVisibility\(\)/);
 assert.match(index, /refreshedRole, role:refreshedRole \}\);\s*updateBackupButtonVisibility\(\)/);
 assert.match(index, /exportBackupNow\('exit\/pagehide', \{ download:false \}\)/);
});

test('mobile menu actual builder removes backup on role downgrade and checks on open',()=>{
 const nodes=new Map(); let allowed=false, clicks=0;
 function node(id){return {id,hidden:false,disabled:false,parentNode:null,style:{setProperty(){}},classList:{add(){},remove(){},toggle(){},contains(){return false;}},setAttribute(){},appendChild(n){n.parentNode=this;nodes.set(n.id,n);},insertBefore(n){this.appendChild(n);},remove(){nodes.delete(this.id);},addEventListener(e,f){this[e]=f;},click(){clicks++;}};}
 for(const id of ['userBar','btnExport','btnRelease','btnSwitchUser','btnLogout'])nodes.set(id,node(id));
 const ctx=vm.createContext({window:{__TASUN_CAN_MANUAL_BACKUP__:()=>allowed},document:{createElement:()=>node(''),addEventListener(){}},q:s=>nodes.get(s.slice(1))||null,isMobile:()=>true,makeBtn:(id)=>nodes.get(id)||node(id),role:()=>allowed?'admin':'read'});
 vm.runInContext(section('function ensureOtherMenu(){','function buttonBySource(src){'),ctx);
 const run=()=>vm.runInContext('ensureOtherMenu()',ctx);
 run();assert.equal(nodes.has('r316Export'),false);
 allowed=true;run();assert.equal(nodes.has('r316Export'),true);
 const stale=nodes.get('r316Export');allowed=false;
 stale.onclick({preventDefault(){},stopPropagation(){}});assert.equal(clicks,0);
 nodes.get('btnOtherFunctions').click({preventDefault(){},stopPropagation(){}});assert.equal(nodes.has('r316Export'),false);
 allowed=true;run();assert.equal(nodes.has('r316Export'),true);
});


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

test('R1246 regression: explicit CSS permission locks beat generic menu layout and R641 delete restore',()=>{
 const style=detail.slice(detail.indexOf('<style id="tasun-r709-permission-runtime-style">'),detail.indexOf('<script id="tasun-r709-permission-runtime-core">'));
 for(const selector of ['[hidden]','[disabled]','[aria-disabled="true"]','.tasunPermissionHiddenR709'])assert.ok(style.includes('#r635FunctionMenuPanel [data-r635-function-option]'+selector));
 assert.match(style,/display:none!important;visibility:hidden!important;opacity:0!important;pointer-events:none!important/);
 const r641=detail.slice(detail.indexOf('#r638Zone3 #r635FunctionDelete:not'),detail.indexOf('#r635FunctionDelete{color:',detail.indexOf('#r638Zone3 #r635FunctionDelete:not')));
 assert.ok(r641.includes('display:flex!important'));
 for(const selector of r641.split('{')[0].split(',')){
  for(const guard of [':not([hidden])',':not([disabled])',':not([aria-disabled="true"])',':not(.tasunPermissionHiddenR709)'])assert.ok(selector.includes(guard));
 }
});
test('R1246 regression: real R635 refresh and R641 repair keep Read denied, preserve allowed export and restore Admin',()=>{
 const core=detail.slice(detail.indexOf('function r635CanAddDocument()'),detail.indexOf('function setupR635FunctionMenu()'));
 const repair=detail.slice(detail.indexOf('function ensureDeleteOption()'),detail.indexOf('function ensureR635Base()'));
 assert.ok(core.length>0&&repair.length>0);
 const nodes=new Map();let role='read',blocked=false,granted=true,ready=true;
 function node(id){
  const attrs=new Map(),classes=new Set();return {id,hidden:false,disabled:false,textContent:id,dataset:{},style:{},classList:{contains:k=>classes.has(k),add:k=>classes.add(k),toggle(k,v){v?classes.add(k):classes.delete(k);}},getAttribute:k=>attrs.get(k)||null,setAttribute:(k,v)=>attrs.set(k,v),click(){this.clicks=(this.clicks||0)+1;},addEventListener(k,f){this.handler=f;}};
 }
 const q=s=>nodes.get(s.replace(/^#/,'') )||null;
 for(const id of ['btnDirectRegisterR719','btnDeleteDetail','btnExcelExport','r635FunctionAdd','r635FunctionExport','r635FunctionMenuHost'])nodes.set(id,node(id));
 const panel={querySelector:q,insertBefore(n){nodes.set(n.id,n);},firstChild:null};nodes.set('r635FunctionMenuPanel',panel);
 const win={get __TASUN_AUTH_BLOCKED__(){return blocked;},__TASUN_R709_ACTION_ALLOWED__:id=>id==='btnExcelExport'||(role==='admin'&&granted)};
 const doc={getElementById:id=>nodes.get(id)||null,documentElement:{classList:{contains:()=>false}},createElement:()=>node('')};
 const api=Function('window','document','$','q','canWrite','buttonAllowed','r719DirectRegisterDefinition','normalizeText','closeR635Dropdowns','toast','setTimeout',core+'\n'+repair+'\nreturn {refreshR635FunctionMenuLabels,ensureDeleteOption,triggerR635FunctionButton};')(win,doc,q,q,()=>role!=='read',()=>granted,()=>({}),v=>v,()=>{},()=>{},()=>{});
 const denied=n=>{assert.equal(n.hidden,true);assert.equal(n.disabled,true);assert.equal(n.getAttribute('aria-disabled'),'true');assert.ok(n.classList.contains('tasunPermissionHiddenR709'));};
 assert.equal(api.ensureDeleteOption(),true);
 let del=q('#r635FunctionDelete');denied(del);denied(q('#r635FunctionAdd'));assert.equal(q('#r635FunctionExport').hidden,false);
 del.handler({preventDefault(){},stopPropagation(){}});assert.equal(q('#btnDeleteDetail').clicks||0,0);
 for(let i=0;i<3;i++){assert.equal(api.ensureDeleteOption(),true);denied(del);denied(q('#r635FunctionAdd'));}
 role='admin';api.ensureDeleteOption();assert.equal(del.hidden,false);assert.equal(del.disabled,false);assert.equal(q('#r635FunctionAdd').hidden,false);
 del.handler({preventDefault(){},stopPropagation(){}});assert.equal(q('#btnDeleteDetail').clicks,1);
 granted=false;api.ensureDeleteOption();denied(del);denied(q('#r635FunctionAdd'));
 role='read';granted=true;api.ensureDeleteOption();denied(del);del.handler({preventDefault(){},stopPropagation(){}});assert.equal(q('#btnDeleteDetail').clicks,1);
 nodes.delete('btnDeleteDetail');api.refreshR635FunctionMenuLabels();denied(del);
 delete win.__TASUN_REFRESH_R635_PERMISSIONS__;api.ensureDeleteOption();denied(del);
});

test('R1247 startup regression: R635 refresh is idempotent for existing label text',()=>{
 const core=detail.slice(detail.indexOf('function r635CanAddDocument()'),detail.indexOf('function setupR635FunctionMenu()'));
 let mutations=0;
 const attrs=new Map(),make=(id,label)=>{let text=label;return {id,hidden:false,disabled:false,dataset:{},classList:{contains:()=>false,toggle(){}},getAttribute:k=>attrs.get(id+k)||null,setAttribute:(k,v)=>attrs.set(id+k,v),get textContent(){return text;},set textContent(v){mutations++;text=v;}};};
 const nodes={'btnDeleteDetail':make('btnDeleteDetail','刪除'),'r635FunctionDelete':make('r635FunctionDelete','刪除'),'btnExcelExport':make('btnExcelExport','下載EXCEL檔'),'r635FunctionExport':make('r635FunctionExport','下載EXCEL檔')};
 const doc={getElementById:id=>nodes[id]||null,documentElement:{classList:{contains:()=>false}}};
 const win={__TASUN_R709_ACTION_ALLOWED__:id=>id==='btnExcelExport'};
 const refresh=Function('window','document','$','canWrite','normalizeText',core+'\nreturn refreshR635FunctionMenuLabels;')(win,doc,s=>nodes[s.slice(1)]||null,()=>false,v=>v);
 for(let i=0;i<12;i++)refresh();
 assert.equal(mutations,0);
 assert.equal(nodes.r635FunctionDelete.hidden,true);
 assert.equal(nodes.r635FunctionExport.hidden,false);
 nodes.btnExcelExport.textContent='下載新版EXCEL檔';mutations=0;refresh();assert.equal(mutations,1);refresh();assert.equal(mutations,1);
});
test('R1247 startup regression: R641 mutation observer never writes menu in callback and queues at most one repair',()=>{
 const start=detail.indexOf('function installObserver(){',detail.indexOf('<script id="tasun-official-docs-r641-zone1-search-delete-restore-fix">'));
 const code=detail.slice(start,detail.indexOf('function registerSelfHeal(){',start));
 let callback,opts,ready=true,repairs=0,writes=0;
 const timers=[];
 class Observer{constructor(fn){callback=fn;}observe(target,o){opts=o;}}
 Function('window','document','MutationObserver','setTimeout','Date','q','layoutReady','schedule','ensureDeleteOption',
  'let observerInstalled=false,applying=false,lastApplyAt=0;const APPLY_COOLDOWN=260;\n'+code+'\ninstallObserver();')({}, {getElementById:()=>({})},Observer,fn=>timers.push(fn),{now:()=>1000},()=>ready?{}:null,()=>ready,()=>repairs++,()=>writes++);
 assert.ok(opts.childList&&opts.subtree);
 for(let i=0;i<20;i++)callback([]);
 assert.equal(writes,0);assert.equal(timers.length,0);
 ready=false;for(let i=0;i<20;i++)callback([]);
 assert.equal(writes,0);assert.equal(timers.length,1);timers.shift()();
 assert.equal(repairs,1);ready=true;callback([]);assert.equal(timers.length,0);
 const check=detail.slice(detail.indexOf('core.register(PAGE_KEY+":officialDocsR641DeleteOptionRestored"'),detail.indexOf('core.register(PAGE_KEY+":officialDocsR965StartupControlsBeforeReveal"'));
 assert.doesNotMatch(check.split('repair:function')[0],/ensureDeleteOption\(/);
});

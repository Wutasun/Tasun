const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const index = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const permissions = fs.readFileSync(path.join(ROOT, '權限表.html'), 'utf8');

function section(source, start, end) {
  const first = source.indexOf(start);
  assert.notEqual(first, -1, 'missing section start: ' + start);
  const last = source.indexOf(end, first);
  assert.notEqual(last, -1, 'missing section end: ' + end);
  return source.slice(first, last);
}

test('homepage consumes the public permission and navigation snapshot', () => {
  const snapshot = section(index, 'function applyAuthorityIndexSnapshot(data){', 'function syncAuthTableFromAuthority(){');
  const sync = section(index, 'function syncAuthTableFromAuthority(){', 'function loadScriptOnce(');
  const build = section(index, 'function buildMainButtonsDOM(){', 'function resetButtonsForLogout(){');

  assert.match(snapshot, /data && data\.permMatrix/);
  assert.match(snapshot, /localStorage\.setItem\(PERM_MATRIX_KEY, next\)/);
  assert.match(snapshot, /data && data\.navButtons/);
  assert.match(snapshot, /inferHomeSourceId\(item, ''\)/);
  assert.match(snapshot, /AUTHORITY_PERMISSION_NAV = normalized\.filter/);
  assert.match(index, /DEFAULT_HOME_PERMISSION_SOURCE_ORDER = \['metro','engdb','zhending','cloud'\]/);
  assert.match(sync, /applyAuthorityIndexSnapshot\(json\.data\)/);
  assert.match(sync, /if\(CURRENT_USER\) refreshButtonsForCurrentUser\(\)/);
  assert.match(build, /Keep the authority-provided NAV_KEY order intact/);
  assert.doesNotMatch(build, /localStorage\.setItem\(NAV_KEY/);
  assert.match(index, /const CLOUD_KEYS = \[AUTH_KEY, NAV_KEY, ROUTE_KEY\]/);
});

test('homepage entries use admin default and explicit non-admin permission-matrix grants', () => {
  const matrixReader = section(index, 'function getPermFromMatrix(', 'function scheduleCloudSave(');
  const navGuard = section(index, 'function refreshButtonsForCurrentUser(){', 'function onIndexConfigApplied(');
  const pageConstants = section(index, 'const PERM_MATRIX_KEY = C.PERM_MATRIX_KEY;', 'const BACKUP_RING_KEY = C.BACKUP_RING_KEY;');
  assert.match(navGuard, /permissionNav = Array\.isArray\(AUTHORITY_PERMISSION_NAV\)/);
  assert.match(pageConstants, /const PAGE_FILE = String\(C\.PAGE_FILE \|\| 'index\.html'\);/);
  assert.match(navGuard, /getPermFromMatrix\(pm, username, PAGE_FILE,/);

  assert.match(matrixReader, /Object\.keys\(users\)\.filter/);
  assert.match(matrixReader, /explicitPermissionValue\(pagePermissions\[btnId\]\)/);
  assert.match(navGuard, /shouldShow = level === 'admin'/);
  assert.match(navGuard, /if\(!isAuth && level !== 'admin'\)/);
  assert.match(navGuard, /shouldShow = permissionIndex >= 0 && matrixPermission === true/);
  assert.doesNotMatch(navGuard, /getPermissionFromAuthRow|rolePermission/);
});

test('homepage rebinds replaced nav containers and repairs detached entry nodes', () => {
  const integritySource = section(index, 'function hasMountedHomeButtons(', 'function repairHomeButtonDOM(){');
  const liveAreaSource = section(index, 'function syncLiveHomeNavArea(){', 'function repairHomeButtonDOM(){');
  const repairSource = section(index, 'function repairHomeButtonDOM(){', 'function explicitPermissionValue(');
  const buildSource = section(index, 'function buildMainButtonsDOM(){', 'function resetButtonsForLogout(){');
  const visibility = section(index, 'function getVisibleButtons(){', 'function fitButtonTextPhone(');
  const refresh = section(index, 'function refreshButtonsForCurrentUser(){', 'function onIndexConfigApplied(');
  const guard = section(index, 'function guardNavButtonsVisible(){', 'let scheduleLayout =');
  const observer = section(index, 'function bindHomeButtonDomGuard(){', 'repairKnownAuthSecrets();');
  let liveArea;
  const document = { getElementById(){ return liveArea; } };
  const hasMountedHomeButtons = new Function('document', integritySource + '; return hasMountedHomeButtons;')(document);
  const area = { isConnected:true, children:[] };
  liveArea = area;
  const buttons = Array.from({ length:5 }, () => ({
    isConnected:true,
    parentElement:area,
    classList:{ contains(name){ return name === 'nav-btn'; } }
  }));
  area.children = buttons;

  assert.equal(hasMountedHomeButtons(area, buttons, 5), true);
  assert.equal(hasMountedHomeButtons(area, buttons.slice(0, 4), 5), false);
  assert.equal(hasMountedHomeButtons(area, buttons, 4), false);
  area.children = buttons.slice(0, 4);
  assert.equal(hasMountedHomeButtons(area, buttons, 5), false);

  const replacement = { isConnected:true, children:[] };
  liveArea = replacement;
  assert.equal(hasMountedHomeButtons(area, buttons, 5), false);
  const syncLiveArea = new Function('document', 'initialArea',
    'let navArea=initialArea;' + liveAreaSource + '; return syncLiveHomeNavArea;'
  )(document, area);
  assert.equal(syncLiveArea(), replacement);

  assert.match(repairSource, /const liveArea = syncLiveHomeNavArea\(\)/);
  assert.match(refresh, /repairHomeButtonDOM\(\)/);
  assert.match(refresh, /syncLiveHomeNavArea\(\)/);
  assert.match(visibility, /btn\.isConnected/);
  assert.match(visibility, /btn\.parentElement !== navArea/);
  assert.match(visibility, /getComputedStyle\(btn\)/);
  assert.match(guard, /hasMountedHomeButtons\(navArea, mainNavBtns/);
  assert.match(observer, /homeButtonDomObserver\.observe\(document\.body, \{ childList:true, subtree:true \}\)/);
  assert.match(observer, /syncLiveHomeNavArea\(\)/);
  assert.match(observer, /const mounted = hasMountedHomeButtons\(liveArea, mainNavBtns, getHomeButtonLibrary\(\)\.length\)/);
  assert.match(observer, /if\(mounted && getVisibleButtons\(\)\.length\) return/);
  assert.match(observer, /refreshButtonsForCurrentUser\(\)/);
  assert.match(buildSource, /Newly built anchors start hidden until their permission state is/);
  assert.match(buildSource, /navArea === document\.getElementById\('navArea'\)/);
  assert.match(buildSource, /refreshButtonsForCurrentUser\(\)/);
});

test('permission page blocks non-admin direct opens and auth bridges', () => {
  const guard = section(permissions, 'function denyAdminOnly(s){', 'function registerHeal(){');

  assert.match(guard, /if\(String\(s\.role\|\|s\.level\|\|""\)\.toLowerCase\(\)!=="admin"\) return denyAdminOnly\(s\)/);
  assert.match(guard, /此頁僅限 admin 帳號進入/);
  assert.match(guard, /b\.textContent="返回首頁"/);
  assert.doesNotMatch(guard, /clearAuth\(\)/);
  assert.match(permissions, /repair:function\(\)\{var s=readSession\(\);if\(s&&trusted\(s\)\)\{if\(String\(s\.role\|\|s\.level\|\|""\)\.toLowerCase\(\)==="admin"\)allow\(s\);else denyAdminOnly\(s\)\}/);
  assert.match(permissions, /BRIDGE_LOGIN__=function\(\)\{var s=readSession\(\);return !!\(s&&trusted\(s\)&&String\(s\.role\|\|s\.level\|\|""\)\.toLowerCase\(\)==="admin"&&allow\(s\)\)\}/);
});

test('admin sees all five entries; write/read remain fail-closed by matrix', () => {
  const refresh = section(index, 'function refreshButtonsForCurrentUser(){', 'function onIndexConfigApplied(');
  const sources = ['metro','zhending','auth','engdb','cloud'];
  const permissionNav = ['metro','engdb','zhending','cloud'].map(sourceId=>({sourceId}));
  function run(level, grants) {
    const buttons = sources.map(sourceId=>({dataset:{sourceId},style:{},setAttribute(){},removeAttribute(){}}));
    const configs = sources.map(sourceId=>({sourceId,label:sourceId,href:sourceId}));
    const names = ['CURRENT_USER','syncLiveHomeNavArea','repairHomeButtonDOM','userKey','loadPermMatrixSafe','AUTHORITY_PERMISSION_NAV','getDefaultHomePermissionNav','mainNavBtns','BTN_CONFIGS','PAGE_FILE','getPermFromMatrix','resolveHref','ROUTES','hrefToDom','scheduleAll'];
    const values = [{username:'qa',level},()=>({isConnected:true}),()=>false,x=>x,()=>grants,permissionNav,()=>permissionNav,buttons,configs,'index.html',(pm,u,p,k)=>pm[k],cfg=>cfg.href,{},x=>x,()=>{}];
    new Function(...names,refresh+';refreshButtonsForCurrentUser();')(...values);
    return sources.filter((_,i)=>!buttons[i].hidden && buttons[i].style.display==='flex');
  }
  assert.deepEqual(run('admin',{}),sources);
  assert.deepEqual(run('admin',{btn1:false,btn2:false,btn3:false,btn4:false}),sources);
  for (const role of ['write','read']) {
    assert.deepEqual(run(role,{}),[]);
    assert.deepEqual(run(role,{btn1:true,btn2:false,btn3:false,btn4:false}),['metro']);
    assert.deepEqual(run(role,{btn1:false,btn2:true,btn3:false,btn4:true}),['engdb','cloud']);
  }
});

test('homepage uses cloud matrix instead of mutable browser cache and rejects ambiguous identities', () => {
  const snapshot = section(index, 'function applyAuthorityIndexSnapshot(data){', 'function isRetryableAuthTableFetchError(');
  const reader = section(index, 'function loadPermMatrixSafe(){', 'function scheduleCloudSave(');
  const explicit = section(index, 'function explicitPermissionValue(value){', 'function getPermissionFromAuthRow(');
  const storage = new Map();
  const localStorage = {getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)};
  const api = new Function('localStorage', 'let AUTHORITY_HOME_MATRIX=null, AUTHORITY_PERMISSION_NAV=null; const PERM_MATRIX_KEY="matrix",NAV_KEY="nav"; const getDefaultHomePermissionNav=()=>[]; const userKey=s=>String(s||"").trim();'+snapshot+reader+explicit+';return {applyAuthorityIndexSnapshot,loadPermMatrixSafe,getPermFromMatrix};')(localStorage);
  const grant = (name,value)=>({users:{[name]:{'index.html':{btn1:value}}}});
  const permission = name=>api.getPermFromMatrix(api.loadPermMatrixSafe(),name,'index.html','btn1');
  localStorage.setItem('matrix',JSON.stringify(grant('qa',true)));
  assert.equal(permission('qa'),null);
  api.applyAuthorityIndexSnapshot({permMatrix:grant('qa',true)});
  localStorage.setItem('matrix',JSON.stringify(grant('qa',false)));
  assert.equal(permission('qa'),true);
  assert.equal(permission('QA'),null);
  api.applyAuthorityIndexSnapshot({permMatrix:grant('qa',false)});
  localStorage.setItem('matrix',JSON.stringify(grant('qa',true)));
  assert.equal(permission('qa'),false);
  api.applyAuthorityIndexSnapshot({permMatrix:{users:{qa:{'index.html':{btn1:true}},' qa ':{'index.html':{btn1:false}}}}});
  assert.equal(permission('qa'),null);
  api.applyAuthorityIndexSnapshot({});
  assert.equal(permission('qa'),null);
});

test('legacy matrix names preserve case-sensitive identity without ambiguous grants', () => {
  const reader = section(index, 'function getPermFromMatrix(', 'function scheduleCloudSave(');
  const explicit = section(index, 'function explicitPermissionValue(value){', 'function getPermissionFromAuthRow(');
  const get = new Function('userKey', explicit+reader+';return getPermFromMatrix;')(x=>String(x||'').trim());
  const entry = value=>({'index.html':{btn1:value}});
  const permission = (users,name)=>get({users},name,'index.html','btn1');
  assert.equal(permission({qa:entry(true)},'qa'),true);
  assert.equal(permission({QA:entry(true)},'qa'),null);
  assert.equal(permission({' qa ':entry(true)},'qa'),true);
  assert.equal(permission({qa:entry(true),' qa ':entry(false)},'qa'),null);
  assert.equal(permission({qa:entry(false),QA:entry(true)},'qa'),false);
  assert.equal(permission({qa:entry(false),QA:entry(true)},'QA'),true);
});

test('homepage accepts only current Worker-approved unique legacy aliases', () => {
  const snapshot = section(index, 'function applyAuthorityIndexSnapshot(data){', 'function isRetryableAuthTableFetchError(');
  const reader = section(index, 'function loadPermMatrixSafe(){', 'function scheduleCloudSave(');
  const explicit = section(index, 'function explicitPermissionValue(value){', 'function getPermissionFromAuthRow(');
  const storage = new Map();
  const localStorage = {getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)};
  const api = new Function('localStorage', 'let AUTHORITY_HOME_MATRIX=null, AUTHORITY_PERMISSION_NAV=null; const PERM_MATRIX_KEY="matrix",NAV_KEY="nav"; const getDefaultHomePermissionNav=()=>[]; const userKey=s=>String(s||"").trim();'+snapshot+reader+explicit+';return {applyAuthorityIndexSnapshot,loadPermMatrixSafe,getPermFromMatrix};')(localStorage);
  const entry=value=>({'index.html':{btn1:value}});
  const alias={name:'Example',key:'example'};
  const read=()=>api.getPermFromMatrix(api.loadPermMatrixSafe(),'Example','index.html','btn1');
  api.applyAuthorityIndexSnapshot({permMatrix:{users:{example:entry(true)}},legacyMatrixAliases:[alias]});
  assert.equal(read(),true);
  assert.equal(JSON.parse(storage.get('matrix')).authorityLegacyAliases,undefined);
  api.applyAuthorityIndexSnapshot({permMatrix:{users:{example:entry(false)}},legacyMatrixAliases:[alias]});
  assert.equal(read(),false);
  api.applyAuthorityIndexSnapshot({permMatrix:{users:{example:entry(true)},authorityLegacyAliases:[alias]}});
  assert.equal(read(),null);
  api.applyAuthorityIndexSnapshot({permMatrix:{users:{example:entry(true),EXAMPLE:entry(true)}},legacyMatrixAliases:[alias]});
  assert.equal(read(),null);
  api.applyAuthorityIndexSnapshot({permMatrix:{users:{Example:entry(false),example:entry(true)}},legacyMatrixAliases:[alias]});
  assert.equal(read(),false);
  api.applyAuthorityIndexSnapshot({permMatrix:{users:{example:entry(true)}},legacyMatrixAliases:[alias,alias]});
  assert.equal(read(),null);
  api.applyAuthorityIndexSnapshot({});
  assert.equal(read(),null);
});

test('username menu preserves option nodes during identical authority refresh and scrolls locally', () => {
  const source=section(index,'function buildUsernameMenu(){','function refreshUsernamePicker(');
  const options=[{value:'qa',textContent:'qa',disabled:false}];
  const original={dataset:{value:'qa'},textContent:'qa'};
  let nodes=[original], rebuilds=0;
  const menu={scrollTop:72,get innerHTML(){return '';},set innerHTML(v){rebuilds++;nodes=[];this.scrollTop=0;},appendChild(n){nodes.push(n);}};
  const select={options,value:'qa'}, display={disabled:false};
  const doc={createElement(){return {dataset:{},setAttribute(){},addEventListener(){}};}};
  const build=new Function('usernameMenu','usernameSel','usernameDisplay','menuItems','document',source+';return buildUsernameMenu;')(menu,select,display,()=>nodes,doc);
  build();
  assert.equal(rebuilds,0);
  assert.equal(nodes[0],original);
  assert.equal(menu.scrollTop,72);
  options.push({value:'qa2',textContent:'qa2',disabled:false});
  build();
  assert.equal(rebuilds,1);
  assert.equal(nodes.length,2);
  assert.equal(menu.scrollTop,72);
  const active=section(index,'function setActiveIndex(','function buildUsernameMenu(');
  assert.doesNotMatch(active,/\.scrollIntoView\(/);
  assert.match(active,/usernameMenu\.scrollTop\s*\+=/);
  const mode=section(index,'function applyUsernamePickerMode(){','const CLOUD_RES_URL');
  assert.match(mode,/if\(useNativeTouch\)\{\s*usernameMenu\.classList\.remove\('open'\)/);
});

test('native username control avoids vertical clipping and retains stable options',()=>{
 const css=section(index,'#loginOverlay #usernameWrap.native-touch > #username{','#loginOverlay #usernameWrap.native-touch > #usernameDisplay{');
 assert.match(css,/padding:0 clamp\(42px,4vw,54px\) 0 clamp\(14px,1.25vw,20px\)!important/);
 assert.match(css,/line-height:normal!important/);
 const mode=section(index,'function isTouchPickerPreferred(){','function applyUsernamePickerMode(){');
 const run=(touch,fine,coarse)=>new Function('window','navigator',mode+';return isTouchPickerPreferred();')({matchMedia:q=>({matches:q==='(pointer: fine)'?fine:coarse})},{maxTouchPoints:touch?1:0});
 assert.equal(run(true,true,false),false);
 assert.equal(run(true,false,true),true);
 assert.equal(run(false,true,false),false);
 const populate=section(index,'function populateUserSelect(){','(function patchLocalStorageOnce(){');
 const existing=[{value:'',disabled:true},{value:'wu',textContent:'wu',disabled:false}];
 let clears=0,refreshes=0;
 const select={value:'wu',options:existing,set innerHTML(v){clears++;}};
 new Function('repairKnownAuthSecrets','loadAuthTable','LEGACY_BUTTON_KEYS','usernameSel','usernameDisplay','authTableAuthorityReady','refreshUsernamePicker','AUTH_TABLE',populate+';populateUserSelect();')(()=>{},()=>[{username:'wu',enabled:1}],[],select,{},true,()=>refreshes++,[]);
 assert.equal(clears,0);
 assert.equal(refreshes,1);
 assert.equal(select.value,'wu');
});

test('desktop transition clears mobile-only grid and title overrides without changing permission visibility',()=>{
 const reset=section(index,'function resetMobileHomeLayout(){','function layoutButtons(){');
 const make=(classes,props)=>({classList:{contains:k=>classes.includes(k),remove:(...ks)=>{for(const k of ks){const i=classes.indexOf(k);if(i>=0)classes.splice(i,1);}}},style:{removeProperty:k=>delete props[k]},classes,props});
 const bar=make(['tasunR316TopBar','tasunR311TopBar'],{top:'19px',left:'19px',right:'19px','grid-template-areas':'"pill other logout"',display:'none'});
 const title=make([],{top:'70px',left:'50%',right:'auto',bottom:'auto',transform:'translateX(-50%)','z-index':'1100'});
 const nav=make(['tasunR316SafeLayout','tasunR311SafeLayout'],{display:'none'});
 const menu={classList:{remove:k=>assert.equal(k,'open')},setAttribute:(k,v)=>assert.equal(v,'true')};
 new Function('userBar','titleWrap','navArea','document',reset+';resetMobileHomeLayout();')(bar,title,nav,{getElementById:()=>menu});
 assert.deepEqual(bar.classes,[]);
 assert.deepEqual(bar.props,{display:'none'});
 assert.deepEqual(title.props,{});
 assert.deepEqual(nav.classes,[]);
 assert.deepEqual(nav.props,{display:'none'});
 assert.match(index,/if\(!window\.matchMedia\('\(max-width: 900px\)'\)\.matches\) resetMobileHomeLayout\(\);/);
 assert.match(index,/#titleWrap \.site-title\{\s*font-size:clamp\(1\.25rem,7vw,2\.1rem\)!important/);
});

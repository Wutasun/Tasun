'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'..','汐東收發文明細表.html'),'utf8');
const start=source.indexOf('function r1012RefreshPostCommitGeometry(');
assert.ok(start>=0);
const code=source.slice(start,source.indexOf('\n',start));
// Execute the actual candidate geometry authority with fictional layout stubs.
// This proves the gate, not live browser pixel alignment.
function fixture(initial,repairWorks,rowParity=true){
 const window={},x={frame:{},table:{dataset:{}},stage:{scrollLeft:0}},yes=()=>true;
 let aligned=initial,repairs=0,ready=0;
 const env={window,scrollers:()=>x,leafRow:()=>({cells:[{}]}),r1131NormalizeNativeHorizontalOrigin:yes,r1141NormalizeProjectionOrigins:yes,sourceColumnWidths:()=>[100],r1012CommitSourceCanonicalWidthVector:yes,refreshHeader:yes,r1013RefreshFrozenGeometryOnly:yes,syncHeaderRowGeometry:yes,syncDockGeometry:yes,updateGeometry:yes,projectGlobalPosition:yes,r1080EffectiveHorizontalPosition:()=>0,updateRailAria:yes,r1013SyncFrozenRowHeights:()=>{repairs++;aligned=repairWorks;return repairWorks;},updateVerticalGeometry:yes,r1016FrozenRowsMatchFormalRows:()=>rowParity,verifyFrozenAlignment:(_,opts)=>opts?.horizontalOnly===true||aligned,verifyHeaderDataAlignment:yes,verifyHorizontalPosition:yes,r1119VerifyCanonicalInteractionColumns:yes,r1142SetFrozenProjectionReady:()=>{ready++;},r1139CurrentRenderToken:()=>1,horizontalState:{position:0}};
 const run=new Function(...Object.keys(env),'let r1139GeometrySealEpoch=0;\n'+code+'\nreturn r1012RefreshPostCommitGeometry("fictional-fixture",{interactionColumnsOnly:true,forceExactSizing:false});');
 const ok=run(...Object.values(env));
 return {ok,repairs,ready,verticalReady:window.__TASUN_R1012_POST_COMMIT_GEOMETRY__.verticalReady};
}
test('interaction seal repairs vertical row drift once',()=>assert.deepEqual(fixture(false,true),{ok:true,repairs:1,ready:1,verticalReady:true}));
test('interaction seal cannot report ready for uncorrectable vertical drift',()=>assert.deepEqual(fixture(false,false),{ok:false,repairs:1,ready:0,verticalReady:false}));
test('already aligned rows avoid height recalculation',()=>assert.deepEqual(fixture(true,true),{ok:true,repairs:0,ready:1,verticalReady:true}));
test('row identity or count mismatch cannot seal',()=>assert.deepEqual(fixture(false,true,false),{ok:false,repairs:1,ready:0,verticalReady:false}));

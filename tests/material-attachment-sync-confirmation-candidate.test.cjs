'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(require('node:path').join(__dirname,'../捷運汐止東湖線-材料查驗管控表.html'),'utf8');
const begin=html.indexOf('    function materialCandidateAttachmentEchoMatches('),end=html.indexOf('    async function manualCloudRoundtrip(',begin);
function fixture({enabled=true,merge,read}={}){
 const row={uid:'row-1','附件':'new-link',deleted:false};
 const calls=[],badges=[],state={rows:[row],cloudConfirmed:false,lastSyncAt:0,syncing:false};
 const context=vm.createContext({state,Map,Set,Array,materialCandidateRequested:()=>enabled,canEdit:()=>true,
  dedupeRows:rows=>rows,dedupeTombstonesR576:rows=>rows,deletedRows:()=>[],saveLocal(){},mergeIncoming(){},
  filteredRows:()=>[],refreshOptions(){},renderRows(){},toast(){},n:x=>String(x||''),now:()=>123,
  setBadge:(_id,label)=>badges.push(label),RESOURCE_KEY:'resource',PAGE_KEY:'page',PAGE_FILE:'page.html',
  apiPost:async path=>{calls.push(path);return path.endsWith('/merge')?merge:read;}
 });
 assert.ok(begin>=0&&end>begin);vm.runInContext(html.slice(begin,end),context);
 return {context,state,calls,badges,row};
}
test('candidate failed merge cannot be reported as synced by a successful download',async()=>{
 const h=fixture({merge:{ok:false,error:'ATTACHMENT_UNVERIFIED'},read:{ok:true,rows:[{uid:'row-1','附件':'old-link'}]}});
 assert.equal(await h.context.mutationSync('save'),false);
 assert.deepEqual(h.calls,['/api/tasun/merge']);
 assert.equal(h.state.cloudConfirmed,false);
 assert.equal(await h.context.cloudPull('periodic'),false);
 assert.equal(h.state.cloudConfirmed,false);assert.equal(h.badges.at(-1),'未確認');
});
test('candidate successful merge echo is insufficient until independent readback matches attachment',async()=>{
 const row={uid:'row-1','附件':'new-link',deleted:false};
 const h=fixture({merge:{ok:true,rows:[row]},read:{ok:true,rows:[row]}});
 assert.equal(await h.context.cloudPush('save'),true);
 assert.equal(h.state.cloudConfirmed,false);assert.equal(h.badges.at(-1),'待下傳確認');
 assert.equal(await h.context.cloudPull('readback'),true);assert.equal(h.state.cloudConfirmed,true);
 assert.equal(h.state.candidateAttachmentReadback,null);
});
test('candidate rejects mismatched merge echo and mismatched independent readback',async()=>{
 const old={uid:'row-1','附件':'old-link'},next={uid:'row-1','附件':'new-link'};
 for(const [merge,read] of [[{ok:true,rows:[old]},{ok:true,rows:[next]}],[{ok:true,rows:[next]},{ok:true,rows:[old]}],[{ok:true,rows:[next]},{ok:true,rows:[next,next]}]]){
  const h=fixture({merge,read});assert.equal(await h.context.mutationSync('save'),false);assert.equal(h.state.cloudConfirmed,false);
 }
});
test('disabled candidate preserves legacy sync behavior',async()=>{
 const h=fixture({enabled:false,merge:{ok:false},read:{ok:true,rows:[{uid:'row-1','附件':'old-link'}]}});
 assert.equal(await h.context.mutationSync('save'),true);
 assert.deepEqual(h.calls,['/api/tasun/merge','/api/tasun/read']);assert.equal(h.state.cloudConfirmed,true);
});

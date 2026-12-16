'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(require('node:path').join(__dirname,'../捷運汐止東湖線-材料查驗管控表.html'),'utf8');
const begin=html.indexOf('    function applyMaterialAttachmentPolicy('),end=html.indexOf('    async function manualCloudRoundtrip(',begin);
function fixture({enabled=true,merge,read,store=new Map(),owner='actor',approve=true,idbOk=true}={}){
 const row={uid:'row-1','附件':'new-link',deleted:false};
 const calls=[],bodies=[],badges=[],state={rows:[row],cloudConfirmed:false,lastSyncAt:0,syncing:false};
 const context=vm.createContext({state,Map,Set,Array,qs:()=>null,window:{confirm:()=>approve,__TASUN_MATERIAL_ATTACHMENT_ENABLED__:enabled},attachmentOwner:()=>owner,localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)},materialCandidateRequested:()=>enabled,canEdit:()=>true,
  dedupeRows:rows=>rows,dedupeTombstonesR576:rows=>rows,deletedRows:()=>[],saveLocal(rows){state.rows=rows;state.allRows=rows;},mergeIncoming(){},
  storageRows:()=>state.rows,idbSave:async()=>idbOk,idbRows:async()=>state.rows,
  filteredRows:()=>[],refreshOptions(){},renderRows(){},toast(){},n:x=>String(x||''),now:()=>123,
  setBadge:(_id,label)=>badges.push(label),RESOURCE_KEY:'resource',PAGE_KEY:'page',PAGE_FILE:'page.html',
  apiPost:async (path,body)=>{calls.push(path);bodies.push(body);return path.endsWith('/merge')?merge:read;}
 });
 const numberBegin=html.indexOf('    function validItemNumberR1171('),numberEnd=html.indexOf('    function nextItemNumberR1171(',numberBegin);
 assert.ok(numberBegin>=0&&numberEnd>numberBegin&&begin>=0&&end>begin);
 vm.runInContext(html.slice(numberBegin,numberEnd)+'\n'+html.slice(begin,end),context);
 return {context,state,calls,bodies,badges,row,store};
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

const oldBase={uid:'row-1',updatedAt:1,rev:1,previousAttachment:'old-link'};
const changedRow={uid:'row-1','附件':'new-link',updatedAt:2,rev:2,deleted:false};
test('attachment journal sends only edited row and prior version once; readback clears durable marker',async()=>{
 const h=fixture({merge:{ok:true,rows:[changedRow]},read:{ok:true,rows:[changedRow]}});
 h.state.rows=[changedRow,{uid:'other','附件':'unchanged'}];
 assert.equal(h.context.materialCandidateJournalPrepare(oldBase,changedRow),true);
 assert.equal(await h.context.cloudPush('form-save'),true);
 assert.equal(h.bodies[0].payload.rows.length,1);
 assert.equal(h.bodies[0].payload.attachmentBase.updatedAt,1);
 assert.equal(h.context.materialCandidateJournalRead().phase,'sent');
 assert.equal(await h.context.cloudPush('online'),false);assert.equal(h.calls.length,1);
 assert.equal(await h.context.cloudPull('readback'),true);
 assert.equal(h.context.materialCandidateJournalRead(),null);
});
test('reopened tab keeps uncertain attachment unconfirmed and does not replay merge; matching remote version resolves it',async()=>{
 const h=fixture({merge:{ok:false},read:{ok:false}});
 h.state.rows=[changedRow];
 assert.equal(h.context.materialCandidateJournalPrepare(oldBase,changedRow),true);
 assert.equal(await h.context.cloudPush('form-save'),false);
 const reopened=fixture({store:h.store,read:{ok:true,rows:[{...changedRow,'附件':'old-link'}]}});
 assert.equal(await reopened.context.cloudPull('boot'),false);
 assert.equal(await reopened.context.cloudPush('online'),false);
 assert.deepEqual(reopened.calls,['/api/tasun/read']);
 const confirmed=fixture({store:h.store,read:{ok:true,rows:[changedRow]}});
 assert.equal(await confirmed.context.cloudPull('boot'),true);
 assert.equal(confirmed.context.materialCandidateJournalRead(),null);
});
test('prepared journal cannot be replayed after reopening; actor-scoped marker remains',async()=>{
 const h=fixture();assert.equal(h.context.materialCandidateJournalPrepare(oldBase,changedRow),true);
 const reopened=fixture({store:h.store,read:{ok:true,rows:[changedRow]}});
 assert.equal(await reopened.context.cloudPush('form-save'),false);
 assert.equal(await reopened.context.cloudPull('boot'),false);
 const other=fixture({store:h.store,owner:'other'});
 assert.equal(other.context.materialCandidateJournalRead(),null);
 assert.equal(h.context.materialCandidateJournalRead().phase,'prepared');
});

test('definitively rejected attachment recovers only affected local row after explicit confirmation and fresh server read',async()=>{
 const remote={...changedRow,'附件':'other-link',updatedAt:3,rev:3},other={uid:'other','附件':'preserve',updatedAt:4,rev:4};
 const h=fixture({merge:{ok:false,error:'ATTACHMENT_BASE_CONFLICT'},read:{ok:true,rows:[remote]}});
 h.state.rows=[changedRow,other];
 assert.equal(h.context.materialCandidateJournalPrepare(oldBase,changedRow),true);
 assert.equal(await h.context.cloudPush('form-save'),false);
 assert.equal(h.context.materialCandidateJournalRead().phase,'rejected');
 assert.equal(await h.context.materialCandidateRecoverAttachment(),true);
 assert.deepEqual(h.calls,['/api/tasun/merge','/api/tasun/read']);
 assert.equal(h.state.rows[0]['附件'],'other-link');assert.equal(h.state.rows[1],other);
 assert.equal(h.context.materialCandidateJournalRead(),null);assert.equal(h.state.cloudConfirmed,false);
});
test('recovery preserves journal if confirmation declined, server row absent, local edit changed or cache write fails',async()=>{
 const remote={...changedRow,'附件':'other-link',updatedAt:3,rev:3};
 for(const mode of ['decline','missing','local','cache']){
  const h=fixture({merge:{ok:false,error:'ATTACHMENT_CONCURRENT_WRITE'},read:{ok:true,rows:mode==='missing'?[]:[remote]},approve:mode!=='decline',idbOk:mode!=='cache'});
  h.state.rows=[changedRow];assert.equal(h.context.materialCandidateJournalPrepare(oldBase,changedRow),true);
  assert.equal(await h.context.cloudPush('form-save'),false);
  if(mode==='local')h.state.rows=[{...changedRow,updatedAt:9,rev:9}];
  assert.equal(await h.context.materialCandidateRecoverAttachment(),false,mode);
  assert.equal(h.context.materialCandidateJournalRead().phase,'rejected',mode);
  assert.deepEqual(h.calls,['/api/tasun/merge','/api/tasun/read']);
 }
});
test('ambiguous transport outcome or prepared marker only performs readback, never discards or retries',async()=>{
 for(const mode of ['uncertain','prepared']){
  const h=fixture({merge:{ok:false,error:'ATTACHMENT_WRITE_UNCONFIRMED'},read:{ok:true,rows:[{...changedRow,'附件':'old-link'}]}});
  h.state.rows=[changedRow];assert.equal(h.context.materialCandidateJournalPrepare(oldBase,changedRow),true);
  if(mode==='uncertain')await h.context.cloudPush('form-save');
  assert.equal(await h.context.materialCandidateRecoverAttachment(),false);
  assert.equal(h.context.materialCandidateJournalRead().phase,mode==='uncertain'?'sent':'prepared');
  assert.equal(h.calls.filter(p=>p.endsWith('/merge')).length,mode==='uncertain'?1:0);
 }
});

test('server policy is actor scoped, explicitly disabled stays disabled, and old response cannot erase explicit state',async()=>{
 const h=fixture(),c=h.context;
 assert.equal(c.applyMaterialAttachmentPolicy({ok:true,materialAttachmentEnabled:true},'actor'),true);
 assert.equal(h.state.materialAttachmentPolicy.enabled,true);
 assert.equal(c.applyMaterialAttachmentPolicy({ok:true,materialAttachmentEnabled:false},'another'),false);
 assert.equal(h.state.materialAttachmentPolicy.enabled,true);
 assert.equal(c.applyMaterialAttachmentPolicy({ok:true},'actor'),true);assert.equal(h.state.materialAttachmentPolicy.enabled,true);
 assert.equal(c.applyMaterialAttachmentPolicy({ok:true,materialAttachmentEnabled:false},'actor'),true);assert.equal(h.state.materialAttachmentPolicy.enabled,false);
});
test('candidate readback also confirms tombstones rather than treating a missing deleted row as success',()=>{
 const h=fixture(),c=h.context,r={uid:'row-1',deleted:true};
 assert.equal(c.materialCandidateAttachmentEchoMatches([r],[]),false);
 assert.equal(c.materialCandidateAttachmentEchoMatches([r],[{uid:'row-1',deleted:false}]),false);
 assert.equal(c.materialCandidateAttachmentEchoMatches([r],[r]),true);
});

test('read and merge capture the authoritative next item number without regressing the floor',async()=>{
 const row={uid:'row-1','附件':'new-link',deleted:false};
 const h=fixture({merge:{ok:true,rows:[row],nextItemNumber:12},read:{ok:true,rows:[row],nextItemNumber:10}});
 assert.equal(await h.context.cloudPush('save'),true);
 assert.equal(h.state.serverNextItemNo,12);
 assert.equal(await h.context.cloudPull('readback'),true);
 assert.equal(h.state.serverNextItemNo,12);
});

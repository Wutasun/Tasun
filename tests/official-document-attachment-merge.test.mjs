import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {buildOfficialAttachmentWrite,assertOfficialOrdinaryAttachmentUnchanged,writeOfficialOrdinaryCandidateBatch,saveOfficialDocumentAttachmentCandidate} from '../tasun-api/official-document-attachment-merge-candidate.mjs';
const doc=()=>({uid:'row-1',項次:2,文號:'QA-001',文號__url:'old-start',文件處理歷程:[{階段UID:'s1',階段類型:'起始文件',文號:'QA-001',文號__url:'old-start',rev:3,updatedAt:3},{階段UID:'s2',階段類型:'監造回覆',文號:'QA-002',rev:4,updatedAt:4,監造回覆明細清單:[{回覆明細UID:'r1',文號:'QA-002',文號__url:'old-one',rev:4,updatedAt:4},{回覆明細UID:'r2',文號:'QA-002',文號__url:'old-two',rev:4,updatedAt:4}]}]});
const raw=(data=doc())=>({resourceKey:'official-documents',uid:data.uid,data:JSON.stringify(data),rev:7,updatedAt:9,deleted:0});
const target={rowUid:'row-1',stageUid:'s2',stageType:'監造回覆',replyUid:'r2',docNo:'QA-002',field:'文號'};
const base={target,rev:7,updatedAt:9,previousAttachment:'old-two'};
const payload={base,nextAttachment:'https://www.dropbox.com/scl/fi/mock/qa.pdf?rlkey=mock',nextRev:11,nextUpdatedAt:12};
const authority=()=>({username:'qa',role:'write',expiresAt:Date.now()+60000,page:'detail',matrixJson:JSON.stringify({users:{qa:{'汐東文件管理表.html':{official_doc_detail:true},'汐東收發文明細表.html':{page_access:true,official_doc_detail_edit:true}}}})});
function mockDB({error,unconfirmed=false}={}){
 const queries=[],batches=[];
 return {queries,batches,prepare(sql){return {bind(...args){const q={sql,args};queries.push(q);return q;}};},async batch(q){batches.push(q);if(error)throw error;return q.map(()=>({success:true,meta:{changes:unconfirmed?0:1}}));}};
}
test('server constructs only the specified reply link and ancestor version; preserves other data',()=>{
 const before=raw(),next=buildOfficialAttachmentWrite(before,payload),d=JSON.parse(next.data),old=doc();
 old.文件處理歷程[1].rev=11;old.文件處理歷程[1].updatedAt=12;
 Object.assign(old.文件處理歷程[1].監造回覆明細清單[1],{文號__url:payload.nextAttachment,文號_url:payload.nextAttachment,文號URL:payload.nextAttachment,rev:11,updatedAt:12});
 assert.deepEqual(d,old);assert.equal(next.rev,11);assert.equal(next.updatedAt,12);assert.equal(before.data,JSON.stringify(doc()));
 for(const p of [{base:{...base,rev:6}},{nextRev:7},{nextUpdatedAt:9},{nextAttachment:''}])assert.throws(()=>buildOfficialAttachmentWrite(before,{...payload,...p}));
});
test('ordinary sync keeps links and allows reordering and non-link edits; rejects replacement, clearing, injection, revival and cross-reply moves',()=>{
 const old=doc(),normal=doc();normal.主旨='edited';normal.文件處理歷程.reverse();
 assert.doesNotThrow(()=>assertOfficialOrdinaryAttachmentUnchanged(old,normal));
 const deleted={...doc(),deleted:true};
 assert.doesNotThrow(()=>assertOfficialOrdinaryAttachmentUnchanged(old,deleted));
 assert.throws(()=>assertOfficialOrdinaryAttachmentUnchanged(deleted,old));
 for(const change of [
  d=>d.文號__url='',
  d=>d.文號URL='new',
  d=>d.文號='different',
  d=>d.文件處理歷程[1].監造回覆明細清單[1].文號__url='new',
  d=>d.文件處理歷程[1].監造回覆明細清單.reverse().forEach((r,i)=>r.回覆明細UID='r'+(i+1)),
  d=>d.stageHistory=JSON.stringify([{階段UID:'legacy',文號:'new',文號__url:'new'}])
 ]){const d=doc();change(d);assert.throws(()=>assertOfficialOrdinaryAttachmentUnchanged(old,d));}
 assert.throws(()=>assertOfficialOrdinaryAttachmentUnchanged(null,old));
});
test('ordinary batch rejects link change before any transaction and checks original JSON for allowed edit',async()=>{
 const before=raw(),db=mockDB(),snapshot=new Map([[before.uid,before]]),auth={...authority(),access:false};
 const bad=doc();bad.文號__url='new';
 await assert.rejects(writeOfficialOrdinaryCandidateBatch({db,snapshot,rows:[{...raw(bad),rev:8,updatedAt:10}],authority:auth}),/OFFICIAL_ATTACHMENT_BASE_REQUIRED/);
 assert.equal(db.batches.length,0);
 const good=doc();good.主旨='edited';await writeOfficialOrdinaryCandidateBatch({db,snapshot,rows:[{...raw(good),rev:8,updatedAt:10}],authority:auth});
 assert.equal(db.batches.length,1);assert.match(db.queries[0].sql,/data IS \?/);assert.ok(db.queries[0].args.includes(before.data));
});
test('single save verifies restricted link, rechecks authority and row, never retries failed or uncertain transaction',async()=>{
 const before=raw(),auth=authority();
 function bindings({verified=true,changed=false}={}){let calls=0;return {async authorize(){calls++;return {raw:changed&&calls===2?{...before,rev:8}:before,authority:auth};},service:{async verifyDirectoryLink(){return {ok:verified,url:payload.nextAttachment,audience:'no_one',folder:'/qa-docs/write'};}}};}
 const args={me:{r:'write'},page:'detail',...payload,folder:'/qa-docs/write',name:'qa.pdf'};
 const db=mockDB(),out=await saveOfficialDocumentAttachmentCandidate({...args,db,bindings:bindings()});
 assert.equal(out.ok,true);assert.equal(db.batches.length,1);assert.equal(db.batches[0].length,1);assert.ok(db.queries[0].args.includes(auth.matrixJson));
 for(const opts of [{verified:false},{changed:true}]){const d=mockDB();await assert.rejects(saveOfficialDocumentAttachmentCandidate({...args,db:d,bindings:bindings(opts)}));assert.equal(d.batches.length,0);}
 for(const d of [mockDB({error:new Error('NOT NULL constraint failed: tasun_rows.resourceKey')}),mockDB({unconfirmed:true})]){await assert.rejects(saveOfficialDocumentAttachmentCandidate({...args,db:d,bindings:bindings()}));assert.equal(d.batches.length,1);}
});

test('legacy multiline, flattened and compact document-number links cannot bypass ordinary merge',()=>{
 for(const field of ['回覆文號\n(監造)','回覆文號 (監造)','回覆文號(監造)']){
  for(const suffix of ['__url','_url','URL']){
   const key=field+suffix,old={...doc(),[field]:'legacy-doc',[key]:'old-legacy'};
   assert.doesNotThrow(()=>assertOfficialOrdinaryAttachmentUnchanged(old,{...old,主旨:'normal-edit'}));
   for(const next of [{...old,[key]:'new-legacy'},{...old,[key]:''},{...old,[field]:'different'}])assert.throws(()=>assertOfficialOrdinaryAttachmentUnchanged(old,next),/OFFICIAL_ATTACHMENT_BASE_REQUIRED/);
   assert.throws(()=>assertOfficialOrdinaryAttachmentUnchanged(doc(),old),/OFFICIAL_ATTACHMENT_BASE_REQUIRED/);
  }
 }
});
function realSqlFixture(t){
 const sqlite=new DatabaseSync(':memory:');t.after(()=>sqlite.close());
 sqlite.exec("CREATE TABLE tasun_rows(resourceKey TEXT NOT NULL,uid TEXT NOT NULL,data TEXT NOT NULL,updatedAt INTEGER NOT NULL,rev INTEGER NOT NULL,deleted INTEGER NOT NULL,PRIMARY KEY(resourceKey,uid)); CREATE TABLE tasun_users(username TEXT PRIMARY KEY,enabled INTEGER); CREATE TABLE tasun_auth(username TEXT PRIMARY KEY,role TEXT); CREATE TABLE tasun_store(id TEXT PRIMARY KEY,json TEXT,updatedAt TEXT,rev TEXT); INSERT INTO tasun_users VALUES('qa',1); INSERT INTO tasun_auth VALUES('qa','write');");
 const auth=authority();sqlite.prepare("INSERT INTO tasun_store(id,json) VALUES('auth-table:permMatrix',?)").run(auth.matrixJson);
 const insert=x=>sqlite.prepare('INSERT INTO tasun_rows(resourceKey,uid,data,updatedAt,rev,deleted) VALUES(?,?,?,?,?,?)').run(x.resourceKey,x.uid,x.data,x.updatedAt,x.rev,x.deleted);
 const read=uid=>({...sqlite.prepare("SELECT resourceKey,uid,data,updatedAt,rev,deleted FROM tasun_rows WHERE resourceKey='official-documents' AND uid=?").get(uid)});
 let beforeBatch=null;
 const db={prepare(sql){return {bind(...args){return {run(){const r=sqlite.prepare(sql).run(...args);return {success:true,meta:{changes:Number(r.changes)}};}};}};},async batch(statements){
  if(beforeBatch)beforeBatch();
  sqlite.exec('BEGIN');try{const results=statements.map(s=>s.run());sqlite.exec('COMMIT');return results;}catch(e){sqlite.exec('ROLLBACK');throw e;}
 }};
 return {sqlite,auth,insert,read,db,race:fn=>beforeBatch=fn};
}
test('real SQLite CAS succeeds, rejects changed raw JSON and rolls back a conflicting multi-row batch',async t=>{
 const f=realSqlFixture(t),a=raw(),b=raw({...doc(),uid:'row-2'});f.insert(a);f.insert(b);
 const edit=x=>({...x,rev:8,updatedAt:10,data:JSON.stringify({...JSON.parse(x.data),主旨:'ordinary-edit'})});
 const authority={...f.auth,access:false};
 await writeOfficialOrdinaryCandidateBatch({db:f.db,snapshot:new Map([[a.uid,a]]),rows:[edit(a)],authority});
 assert.deepEqual(f.read(a.uid),edit(a));
 const a2=f.read(a.uid),b2=f.read(b.uid);
 const next=x=>({...edit(x),rev:9,updatedAt:11});
 const raced=JSON.stringify({...JSON.parse(b2.data),主旨:'concurrent'});
 f.race(()=>f.sqlite.prepare('UPDATE tasun_rows SET data=? WHERE uid=?').run(raced,b.uid));
 await assert.rejects(writeOfficialOrdinaryCandidateBatch({db:f.db,snapshot:new Map([[a.uid,a2],[b.uid,b2]]),rows:[next(a2),next(b2)],authority}),/ATTACHMENT_CONCURRENT_WRITE/);
 assert.deepEqual(f.read(a.uid),a2);assert.equal(f.read(b.uid).data,raced);
});
test('real SQLite attachment transaction preserves unrelated data and rejects live account and permission races',async t=>{
 const args={me:{r:'write'},page:'detail',...payload,folder:'/qa-docs/write',name:'qa.pdf'};
 for(const race of ['none','matrix','disabled','role','raw-json']){
  const f=realSqlFixture(t),before=raw(),other=raw({...doc(),uid:'other'});f.insert(before);f.insert(other);
  const bindings={async authorize(){return {raw:before,authority:f.auth};},service:{async verifyDirectoryLink(){return {ok:true,url:payload.nextAttachment,audience:'no_one',folder:'/qa-docs/write'};}}};
  f.race(()=>{if(race==='matrix')f.sqlite.exec("UPDATE tasun_store SET json='{}'");if(race==='disabled')f.sqlite.exec("UPDATE tasun_users SET enabled=0");if(race==='role')f.sqlite.exec("UPDATE tasun_auth SET role='read'");if(race==='raw-json')f.sqlite.prepare('UPDATE tasun_rows SET data=? WHERE uid=?').run(JSON.stringify({...doc(),主旨:'concurrent'}),before.uid);});
  if(race==='none'){const result=await saveOfficialDocumentAttachmentCandidate({...args,db:f.db,bindings});assert.equal(result.ok,true);assert.deepEqual(f.read(before.uid),buildOfficialAttachmentWrite(before,payload));}
  else{await assert.rejects(saveOfficialDocumentAttachmentCandidate({...args,db:f.db,bindings}),/ATTACHMENT_CONCURRENT_WRITE/);assert.equal(f.read(before.uid).rev,before.rev);assert.equal(JSON.parse(f.read(before.uid).data).文件處理歷程[1].監造回覆明細清單[1].文號__url,'old-two');}
  assert.deepEqual(f.read(other.uid),other);
 }
});

test('all explicit historical attachment aliases read by R573/R615 are guarded, including normalized names',()=>{
 for(const key of ['收/發文附件__url','收/發文附件_url','收/發文附件URL','收/發文附件Url','收 / 發文附件 URL','回覆文號超連結','回覆文號 URL','回覆文號（監造）__url','回覆文號\\n(監造)_url']){
  const old={...doc(),[key]:'legacy-link'};
  assert.doesNotThrow(()=>assertOfficialOrdinaryAttachmentUnchanged(old,{...old,主旨:'unrelated-edit'}));
  for(const next of [{...old,[key]:'replacement'},{...old,[key]:''},Object.fromEntries(Object.entries(old).filter(([k])=>k!==key))])assert.throws(()=>assertOfficialOrdinaryAttachmentUnchanged(old,next),/OFFICIAL_ATTACHMENT_BASE_REQUIRED/);
  assert.throws(()=>assertOfficialOrdinaryAttachmentUnchanged(doc(),old),/OFFICIAL_ATTACHMENT_BASE_REQUIRED/);
 }
});

test('raw legacy hyperlink fallback cannot be injected, cleared or changed at root or nested stage',()=>{
 const links=['https://fixture.invalid/a.pdf','www.example.invalid/a.pdf','fixture.dropbox.com/a','/local-file','[label](https://fixture.invalid/a.pdf)',JSON.stringify({text:'file',url:'https://fixture.invalid/a.pdf'}),{text:'file',href:'https://fixture.invalid/a.pdf'}];
 for(const key of ['收/發文附件','附件','文件連結','附件連結','收/發文附件名稱','回覆文號\n(監造)']){
  for(const link of links){
   const old={...doc(),[key]:link};
   assert.doesNotThrow(()=>assertOfficialOrdinaryAttachmentUnchanged(old,{...old,主旨:'unrelated-edit'}));
   assert.throws(()=>assertOfficialOrdinaryAttachmentUnchanged(doc(),old),/OFFICIAL_ATTACHMENT_BASE_REQUIRED/);
   assert.throws(()=>assertOfficialOrdinaryAttachmentUnchanged(old,{...old,[key]:'plain-label'}),/OFFICIAL_ATTACHMENT_BASE_REQUIRED/);
   assert.throws(()=>assertOfficialOrdinaryAttachmentUnchanged(old,{...old,[key]:'https://fixture.invalid/replacement'}),/OFFICIAL_ATTACHMENT_BASE_REQUIRED/);
  }
 }
 const old=doc();old.文件處理歷程[1]['回覆文號超連結']='legacy-link';
 const next=structuredClone(old);next.文件處理歷程[1]['回覆文號超連結']='changed';
 assert.throws(()=>assertOfficialOrdinaryAttachmentUnchanged(old,next),/OFFICIAL_ATTACHMENT_BASE_REQUIRED/);
});
test('legacy root links bind to the document number while plain unrelated fields stay editable',()=>{
 const old={...doc(),'收/發文附件URL':'legacy-link','回覆文號（監造）':'reply-number','回覆文號超連結':'legacy-reply'};
 assert.throws(()=>assertOfficialOrdinaryAttachmentUnchanged(old,{...old,'回覆文號（監造）':'another-reply'}),/OFFICIAL_ATTACHMENT_BASE_REQUIRED/);
 assert.doesNotThrow(()=>assertOfficialOrdinaryAttachmentUnchanged({...doc(),附件:'plain-name',來源文號:'old-number'},{...doc(),附件:'new-name',來源文號:'new-number'}));
 assert.doesNotThrow(()=>assertOfficialOrdinaryAttachmentUnchanged({...doc(),'文件編號\n(來文)__url':'old-incoming-file'},{...doc(),'文件編號\n(來文)__url':'new-incoming-file'}));
});


test('legacy URL detection follows R766 normalization for all supported raw formats',()=>{
 const encoded=JSON.stringify({text:'file',url:'h\u2003t\u2060t\u3000p\uFEFFs://fixture.invalid/a.pdf'});
 const variants=[
  'h t t p s://fixture.invalid/a.pdf',
  'h\u00a0t\u1680t\u202fp\u205fs://fixture.invalid/a.pdf',
  'h\tt\nt\rp\u200bs://fixture.invalid/a.pdf',
  'w w w.fixture.invalid/a.pdf',
  'fixture.d r o p b o x.c o m/a',
  'f i l e://fixture.invalid/a.pdf',
  '. /fixture.pdf',
  '[file label] (h t t p s://fixture.invalid/a.pdf)',
  {text:'file',href:'h t t p s://fixture.invalid/a.pdf'},
  {label:'file',webUrl:'h\u2003t\u2060t p s://fixture.invalid/a.pdf'},
  {text:{url:'h t t p s://fixture.invalid/a.pdf'}},
  encoded,
  '{"text":"file","u r l":"h t t p s://fixture.invalid/a.pdf"}',
  '{"text":"file","url":"h\\u2003t\\u2060t p s://fixture.invalid/a.pdf"}',
 ];
 for(const key of ['附件','收/發文附件','文件連結','附件連結','文號','回覆文號\n(監造)']){
  for(const link of variants){
   const before={...doc(),[key]:'plain-value'},after={...before,[key]:link};
   // The fixture also has a canonical start link. Isolate the legacy value
   // to exercise this detection independently of document-number binding.
   for(const row of [before,after]){delete row.文號__url;delete row.文件處理歷程;}
   assert.throws(()=>assertOfficialOrdinaryAttachmentUnchanged(before,after),/OFFICIAL_ATTACHMENT_BASE_REQUIRED/);
   assert.throws(()=>assertOfficialOrdinaryAttachmentUnchanged(after,before),/OFFICIAL_ATTACHMENT_BASE_REQUIRED/);
   assert.throws(()=>assertOfficialOrdinaryAttachmentUnchanged(after,{...after,[key]:'https://fixture.invalid/replaced.pdf'}),/OFFICIAL_ATTACHMENT_BASE_REQUIRED/);
   assert.doesNotThrow(()=>assertOfficialOrdinaryAttachmentUnchanged(after,{...after,主旨:'normal edit'}));
  }
 }
 assert.doesNotThrow(()=>assertOfficialOrdinaryAttachmentUnchanged({...doc(),附件:'一般 檔案 名稱'},{...doc(),附件:'新 檔案 名稱'}));
});


test('adopted attachment save requires renewed content comparison before single-row mutation',async()=>{
 const before=raw(),auth=authority(),hash='a'.repeat(64);
 for(const matched of [true,false,undefined]){
  const db=mockDB();let checked=0;
  const bindings={async authorize(){return {raw:before,authority:auth,direction:'收文'};},service:{async verifyDirectoryLink(args){
   checked++;assert.equal(args.expectedContentHash,hash);assert.equal(args.expectedSize,25);
   return {ok:true,url:payload.nextAttachment,audience:'no_one',folder:'/qa-docs/write',contentMatched:matched};
  }}};
  const args={db,bindings,me:{r:'write'},page:'detail',...payload,folder:'/qa-docs/write',name:'qa.pdf',recoveryHash:hash,recoverySize:25};
  if(matched===true){assert.equal((await saveOfficialDocumentAttachmentCandidate(args)).ok,true);assert.equal(db.batches.length,1);}
  else{await assert.rejects(saveOfficialDocumentAttachmentCandidate(args),/OFFICIAL_ATTACHMENT_UNVERIFIED/);assert.equal(db.batches.length,0);}
  assert.equal(checked,1);
 }
});


test('official sequence candidate allocates from complete history atomically and preserves assigned items across devices and retries',async t=>{
 const f=realSqlFixture(t),auth={...f.auth,access:false},sequence='tasun:sequence:official-documents';
 const make=(uid,item,deleted=0)=>({...raw({uid,文號:uid,項次:item}),deleted});
 const a=make('fixture-active-1','1'),b=make('fixture-active-3','3'),old=make('fixture-deleted-4','4',1);
 for(const row of [a,b,old])f.insert(row);
 f.sqlite.prepare('INSERT INTO tasun_rows VALUES(?,?,?,?,?,?)').run('other-resource','other',JSON.stringify({uid:'other',項次:999}),9,7,0);
 f.sqlite.prepare('INSERT INTO tasun_store(id,json) VALUES(?,?)').run('tasun:sequence:sxdh-material-inspection-control','1000');
 const write=(rows,snapshot=new Map(),authority=auth)=>writeOfficialOrdinaryCandidateBatch({db:f.db,snapshot,rows,authority,itemNumbers:true});
 const item=uid=>JSON.parse(f.read(uid).data).項次;
 const counter=()=>f.sqlite.prepare('SELECT json FROM tasun_store WHERE id=?').get(sequence)?.json;
 const one=make('device-a','3'),two=make('device-b','3');
 const results=await Promise.all([write([one]),write([two])]);
 assert.deepEqual(results.map(x=>x.count),[1,1]);assert.deepEqual([item(one.uid),item(two.uid)],['5','6']);assert.equal(counter(),'6');
 const current=f.read(one.uid);
 const retry={...one,data:JSON.stringify({uid:one.uid,文號:one.uid,項次:'999',主旨:'valid edit'})};
 assert.equal((await write([retry],new Map([[one.uid,current]]))).count,1);
 assert.equal(item(one.uid),'5');assert.equal(JSON.parse(f.read(one.uid).data).主旨,'valid edit');assert.equal(counter(),'6');
 const next=make('device-c',''),next2=make('device-d','');
 assert.equal((await write([next,next2])).count,2);
 assert.deepEqual([item(next.uid),item(next2.uid)],['7','8']);
 assert.deepEqual(f.read(a.uid),a);assert.deepEqual(f.read(b.uid),b);assert.deepEqual(f.read(old.uid),old);
 assert.equal(f.sqlite.prepare('SELECT json FROM tasun_store WHERE id=?').get('tasun:sequence:sxdh-material-inspection-control').json,'1000');
});
test('official sequence transaction rejects concurrent same UID and revoked authority without consuming numbers',async t=>{
 const f=realSqlFixture(t),auth={...f.auth,access:false},seq='tasun:sequence:official-documents';
 const make=(uid,item='')=>raw({uid,文號:uid,項次:item});
 const write=(rows,snapshot=new Map())=>writeOfficialOrdinaryCandidateBatch({db:f.db,snapshot,rows,authority:auth,itemNumbers:true});
 const counter=()=>f.sqlite.prepare('SELECT json FROM tasun_store WHERE id=?').get(seq)?.json;
 await write([make('initial')]);assert.equal(counter(),'1');
 const a=make('new-a'),b=make('new-b');
 f.race(()=>f.insert({...b,data:JSON.stringify({uid:b.uid,文號:b.uid,項次:'20'})}));
 await assert.rejects(write([a,b]),/ATTACHMENT_CONCURRENT_WRITE/);
 assert.equal(counter(),'1');assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS n FROM tasun_rows WHERE uid=?').get(a.uid).n,0);
 f.race(()=>{});await write([a]);assert.equal(JSON.parse(f.read(a.uid).data).項次,'21');
 f.race(()=>f.sqlite.exec("UPDATE tasun_users SET enabled=0"));
 await assert.rejects(write([make('revoked')]),/ATTACHMENT_CONCURRENT_WRITE/);assert.equal(counter(),'21');
 f.race(()=>{});f.sqlite.exec("UPDATE tasun_users SET enabled=1");
 await assert.rejects(write([raw({uid:'bad-link',文號:'bad-link',文號__url:'fixture-link'})]),/OFFICIAL_ATTACHMENT_BASE_REQUIRED/);assert.equal(counter(),'21');
 f.sqlite.prepare('UPDATE tasun_store SET json=? WHERE id=?').run('invalid',seq);
 await assert.rejects(write([make('bad-counter')]),/ATTACHMENT_CONCURRENT_WRITE/);assert.equal(counter(),'invalid');
});
test('official item allocation candidate remains off unless explicitly enabled and never shares material counter',()=>{
 const worker=readFileSync(new URL('../tasun-api/worker_tasun.js',import.meta.url),'utf8');
 assert.match(worker,/officialItemNumbers=resourceKey===OFFICIAL_DOCUMENT_RESOURCE_KEY&&env\.TASUN_OFFICIAL_ITEM_NUMBERS==='1'/);
 assert.match(worker,/writeOfficialOrdinaryCandidateBatch\(\{db:env\.DB,snapshot,rows:guardedRows,authority,itemNumbers:officialItemNumbers\}\)/);
});

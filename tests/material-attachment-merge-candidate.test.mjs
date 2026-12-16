import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {validateMaterialAttachmentBase as validateBase,validateMaterialAttachmentMerge as validate,writeMaterialAttachmentCandidateRow as rawWrite,writeMaterialAttachmentCandidateBatch as rawBatch,writeMaterialOrdinaryCandidateBatch as ordinaryBatch} from '../tasun-api/material-attachment-merge-candidate.mjs';
const row=(uid,url,deleted=false)=>({uid,'附件':url,deleted});
const old=row('1','legacy');
const args=(rows)=>({enabled:true,candidates:rows,storedByUid:new Map([['1',old]]),authorize:async()=>true,verify:async url=>({ok:true,url,audience:'no_one',folder:'/example'})});
test('merge candidate defaults off; enabling without bindings fails closed before sequence writes',async()=>{
 await validate({enabled:false});
 await assert.rejects(validate({enabled:true,candidates:[],storedByUid:new Map()}),{code:'ATTACHMENT_POLICY_UNAVAILABLE',status:503});
 const w=readFileSync(new URL('../tasun-api/worker_tasun.js',import.meta.url),'utf8');
 const f=w.slice(w.indexOf('async function prepareMaterialRowsForMerge'),w.indexOf('async function prepareInspectionRowsForMerge'));
 assert.ok(f.indexOf('await validateMaterialAttachmentMerge')>=0);
 assert.ok(f.indexOf('await validateMaterialAttachmentMerge')<f.indexOf('await ensureMaterialSequence'));
 assert.match(f,/env\.TASUN_MATERIAL_ATTACHMENT_ENABLED === '1'/);
});
test('merge candidate preserves unchanged links and clear operation; only verifies new or changed links',async()=>{
 const calls=[];const a=args([old,row('2','new'),row('3','')]);
 await validate({...a,verify:async url=>{calls.push(url);return {ok:true,url,audience:'no_one',folder:'/example'};}});
 assert.deepEqual(calls,['new']);
 await validate({...args([row('1','')]),verify:async()=>{throw Error('unexpected');}});
 await assert.rejects(validate({...args([row('1','')]),authorize:async()=>false}),{code:'ATTACHMENT_FORBIDDEN'});
});
test('merge candidate rejects missing page grant, unverified links and tombstone injection',async()=>{
 const a=args([row('1','changed')]);
 await assert.rejects(validate({...a,authorize:async()=>false}),{code:'ATTACHMENT_FORBIDDEN'});
 for(const result of [{ok:false},{ok:true,url:'changed',audience:'public',folder:'/example'},{ok:true,url:'other',audience:'no_one',folder:'/example'}]){
  await assert.rejects(validate({...a,verify:async()=>result}),{code:'ATTACHMENT_UNVERIFIED'});
 }
 await assert.rejects(validate(args([row('1','changed',true)])),{code:'ATTACHMENT_UNVERIFIED'});
 await assert.rejects(validate({...args([old]),storedByUid:new Map([['1',row('1','legacy',true)]]),verify:async()=>({ok:false})}),{code:'ATTACHMENT_UNVERIFIED'});
});

const resourceKey='sxdh-material-inspection-control';
const matrixJson=JSON.stringify({users:{operator:{'汐東文件管理表.html':{xidong_material_inspection_control:true}}}});
const authority=()=>({username:'operator',role:'write',expiresAt:Date.now()+600000,matrixJson});
const write=args=>rawWrite({authority:authority(),...args});
const batch=args=>rawBatch({authority:authority(),...args});
function database(){
 const sqlite=new DatabaseSync(':memory:');
 sqlite.exec('CREATE TABLE tasun_rows (resourceKey TEXT NOT NULL, uid TEXT NOT NULL, data TEXT, updatedAt INTEGER DEFAULT 0, rev INTEGER DEFAULT 0, deleted INTEGER DEFAULT 0, PRIMARY KEY(resourceKey,uid))');
 sqlite.exec("CREATE TABLE tasun_store(id TEXT PRIMARY KEY,json TEXT);CREATE TABLE tasun_users(username TEXT PRIMARY KEY,enabled INTEGER);CREATE TABLE tasun_auth(username TEXT PRIMARY KEY,role TEXT)");
 sqlite.prepare('INSERT INTO tasun_store VALUES (?,?)').run('auth-table:permMatrix',matrixJson);
 sqlite.prepare('INSERT INTO tasun_users VALUES (?,?)').run('operator',1);
 sqlite.prepare('INSERT INTO tasun_auth VALUES (?,?)').run('operator','write');
 const db={prepare:sql=>({bind:(...args)=>({run:()=>{const r=sqlite.prepare(sql).run(...args);return {success:true,meta:{changes:Number(r.changes)}};}})}),batch:async statements=>{
  sqlite.exec('BEGIN');try{const results=statements.map(s=>s.run());sqlite.exec('COMMIT');return results;}catch(e){sqlite.exec('ROLLBACK');throw e;}
 }};
 const read=uid=>sqlite.prepare('SELECT * FROM tasun_rows WHERE resourceKey=? AND uid=?').get(resourceKey,uid);
 const seed=(r)=>sqlite.prepare('INSERT INTO tasun_rows VALUES(?,?,?,?,?,?)').run(r.resourceKey,r.uid,r.data,r.updatedAt,r.rev,r.deleted);
 return {sqlite,db,read,seed};
}
const record=(uid,data,updatedAt=1,rev=1,deleted=0)=>({resourceKey,uid,data,updatedAt,rev,deleted});
test('candidate row compare-and-write rejects intervening same-version attachment changes',async()=>{
 const h=database();try{
  h.seed(record('1','old'));
  const snapshot=new Map([['1',h.read('1')]]);
  h.sqlite.prepare('UPDATE tasun_rows SET data=? WHERE resourceKey=? AND uid=?').run('other',resourceKey,'1');
  await assert.rejects(write({db:h.db,snapshot,row:record('1','stale',2,2)}),{code:'ATTACHMENT_CONCURRENT_WRITE',status:409});
  assert.equal(h.read('1').data,'other');
  const current=new Map([['1',h.read('1')]]);
  await write({db:h.db,snapshot:current,row:record('1','verified',2,2)});
  assert.equal(h.read('1').data,'verified');
 }finally{h.sqlite.close();}
});
test('candidate row compare-and-write rejects concurrent insert, deletion and stale version',async()=>{
 const h=database();try{
  h.seed(record('1','other',5,5));
  await assert.rejects(write({db:h.db,snapshot:new Map(),row:record('1','stale',6,6)}),{code:'ATTACHMENT_CONCURRENT_WRITE'});
  const snapshot=new Map([['1',h.read('1')]]);
  await assert.rejects(write({db:h.db,snapshot,row:record('1','older',4,4)}),{code:'ATTACHMENT_CONCURRENT_WRITE'});
  h.sqlite.prepare('UPDATE tasun_rows SET deleted=1 WHERE resourceKey=? AND uid=?').run(resourceKey,'1');
  await assert.rejects(write({db:h.db,snapshot,row:record('1','stale',6,6)}),{code:'ATTACHMENT_CONCURRENT_WRITE'});
  assert.equal(h.read('1').deleted,1);
  await write({db:h.db,snapshot:new Map(),row:record('2','new')});
  assert.equal(h.read('2').data,'new');
 }finally{h.sqlite.close();}
});
test('material row compare-and-write remains enabled independently of attachment policy and fails closed on missing snapshot',async()=>{
 await assert.rejects(write({db:{},row:record('1','new')}),{code:'ATTACHMENT_SNAPSHOT_INVALID'});
 const w=readFileSync(new URL('../tasun-api/worker_tasun.js',import.meta.url),'utf8');
 assert.match(w,/const attachmentGuard = resourceKey === MATERIAL_RESOURCE_KEY \? \{\} : null/);
 assert.match(w,/const attachmentEnabled = env\.TASUN_MATERIAL_ATTACHMENT_ENABLED === '1'/);
 assert.match(w,/if\(attachmentEnabled\) await writeMaterialOrdinaryCandidateBatch\(args\);\s*else await writeMaterialLegacyItemBatch\(args\)/);
 assert.match(w,/if \(attachmentGuard\) \{[\s\S]*?await writeMaterialAttachmentCandidateBatch/);
 assert.match(w,/guardedRows\.push\(/);
 assert.match(w,/attachmentGuard.snapshot = new Map/);
});

test('candidate batch rolls back first row when a later row conflicts',async()=>{
 const h=database();try{
  h.seed(record('1','first'));h.seed(record('2','second'));
  const snapshot=new Map([['1',h.read('1')],['2',h.read('2')]]);
  h.sqlite.prepare('UPDATE tasun_rows SET data=? WHERE resourceKey=? AND uid=?').run('concurrent',resourceKey,'2');
  await assert.rejects(batch({db:h.db,snapshot,rows:[record('1','new first',2,2),record('2','new second',2,2)]}),{code:'ATTACHMENT_CONCURRENT_WRITE',status:409});
  assert.equal(h.read('1').data,'first');assert.equal(h.read('2').data,'concurrent');
 }finally{h.sqlite.close();}
});
test('candidate batch commits valid rows together and rejects duplicate IDs before mutation',async()=>{
 const h=database();try{
  h.seed(record('1','first'));
  const snapshot=new Map([['1',h.read('1')]]);
  await assert.rejects(batch({db:h.db,snapshot,rows:[record('1','new',2,2),record('1','duplicate',2,2)]}),{code:'ATTACHMENT_SNAPSHOT_INVALID'});
  assert.equal(h.read('1').data,'first');
  await batch({db:h.db,snapshot,rows:[record('1','new',2,2),record('2','inserted')]});
  assert.equal(h.read('1').data,'new');assert.equal(h.read('2').data,'inserted');
 }finally{h.sqlite.close();}
});
test('candidate batch does not fall back to per-row writes on provider failure',async()=>{
 let calls=0;const db={prepare:()=>({bind:()=>({run:()=>{throw Error('unexpected individual write');}})}),batch:async()=>{calls++;throw Error('provider unavailable');}};
 await assert.rejects(batch({db,snapshot:new Map(),rows:[record('1','new'),record('2','new')]}),{code:'ATTACHMENT_WRITE_UNAVAILABLE'});
 assert.equal(calls,1);
});

test('candidate batch requires server authority and rejects revoked or expired sessions before mutation',async()=>{
 const h=database();try{
  h.seed(record('1','old'));const snapshot=new Map([['1',h.read('1')]]),rows=[record('1','new',2,2)];
  for(const a of [undefined,{...authority(),expiresAt:0},{...authority(),role:'read'}])await assert.rejects(rawBatch({db:h.db,snapshot,rows,authority:a}),{code:'ATTACHMENT_FORBIDDEN'});
  assert.equal(h.read('1').data,'old');
 }finally{h.sqlite.close();}
});
test('candidate batch aborts atomically when authority changes after validation',async()=>{
 const edits=[
  "UPDATE tasun_store SET json='{}' WHERE id='auth-table:permMatrix'",
  "UPDATE tasun_users SET enabled=0 WHERE username='operator'",
  "UPDATE tasun_auth SET role='read' WHERE username='operator'",
  "DELETE FROM tasun_auth WHERE username='operator'",
  "INSERT INTO tasun_users VALUES (' operator ',1)",
  "INSERT INTO tasun_auth VALUES (' operator ','write')"
 ];
 for(const sql of edits){const h=database();try{
  h.seed(record('1','first'));h.seed(record('2','second'));
  const snapshot=new Map([['1',h.read('1')],['2',h.read('2')]]),a=authority();
  h.sqlite.exec(sql);
  await assert.rejects(rawBatch({db:h.db,snapshot,rows:[record('1','new first',2,2),record('2','new second',2,2)],authority:a}),{code:'ATTACHMENT_CONCURRENT_WRITE',status:409});
  assert.equal(h.read('1').data,'first');assert.equal(h.read('2').data,'second');
 }finally{h.sqlite.close();}}
});
test('candidate batch rolls back all rows if authority changes during the transaction',async()=>{
 const h=database();try{
  h.seed(record('1','first'));h.seed(record('2','second'));
  const snapshot=new Map([['1',h.read('1')],['2',h.read('2')]]);
  // Synthetic trigger simulates a change between row statements. Never installed in D1.
  h.sqlite.exec("CREATE TRIGGER fixture_revoke AFTER UPDATE ON tasun_rows WHEN NEW.uid='1' BEGIN UPDATE tasun_users SET enabled=0 WHERE username='operator'; END");
  await assert.rejects(batch({db:h.db,snapshot,rows:[record('1','new first',2,2),record('2','new second',2,2)]}),{code:'ATTACHMENT_CONCURRENT_WRITE'});
  assert.equal(h.read('1').data,'first');assert.equal(h.read('2').data,'second');
  assert.equal(h.sqlite.prepare("SELECT enabled FROM tasun_users WHERE username='operator'").get().enabled,1);
 }finally{h.sqlite.close();}
});
test('worker uses fresh authority snapshot in transactional write and canonical SQL matches existing lookup',()=>{
 const w=readFileSync(new URL('../tasun-api/worker_tasun.js',import.meta.url),'utf8');
 const m=readFileSync(new URL('../tasun-api/material-attachment-merge-candidate.mjs',import.meta.url),'utf8');
 assert.equal(m.match(/const authorityNameSQL='([^']+)'/)[1],w.match(/const USERNAME_SQL = '([^']+)'/)[1]);
 assert.match(w,/const authority = await attachmentGuard\.captureWriteAuthority\(\);[\s\S]*?writeMaterialAttachmentCandidateBatch\(\{[^}]*authority \}\)/);
});

test('candidate attachment change requires exact prior server version before accepting a newer timestamp',()=>{
 const previous={uid:'1','附件':'old',updatedAt:5,rev:6,deleted:false},next={uid:'1','附件':'new',updatedAt:100,rev:100,deleted:false};
 const storedByUid=new Map([['1',previous]]),base={uid:'1',updatedAt:5,rev:6,previousAttachment:'old',nextAttachment:'new'};
 assert.doesNotThrow(()=>validateBase({incomingRows:[next],storedByUid,base}));
 assert.throws(()=>validateBase({incomingRows:[next],storedByUid}),{code:'ATTACHMENT_BASE_REQUIRED'});
 for(const changed of [{...previous,updatedAt:6},{...previous,rev:7},{...previous,'附件':'other'},{...previous,deleted:true}]){
  assert.throws(()=>validateBase({incomingRows:[next],storedByUid:new Map([['1',changed]]),base}),{code:'ATTACHMENT_BASE_CONFLICT'});
 }
 assert.throws(()=>validateBase({incomingRows:[next,{uid:'2','附件':''}],storedByUid,base}),{code:'ATTACHMENT_BASE_REQUIRED'});
 assert.throws(()=>validateBase({incomingRows:[{...next,'附件':''}],storedByUid}),{code:'ATTACHMENT_BASE_REQUIRED'});
 assert.doesNotThrow(()=>validateBase({incomingRows:[{...next,'附件':'old'}],storedByUid}));
 assert.throws(()=>validateBase({incomingRows:[{uid:'2','附件':'new',updatedAt:100,rev:100}],storedByUid}),{code:'ATTACHMENT_BASE_REQUIRED'});
});

test('ordinary create, edit and delete preserve attachment invariants without a Dropbox provider',async()=>{
 const old={...row('1','legacy'),updatedAt:1,rev:1};
 const storedByUid=new Map([['1',old]]);
 for(const next of [{...old,updatedAt:2,rev:2,subject:'edited'},{...old,updatedAt:2,rev:2,deleted:true},{...row('2',''),updatedAt:2,rev:2}]){
  validateBase({incomingRows:[next],storedByUid});
  await validate({enabled:true,candidates:[next],storedByUid,authorize:async()=>true,verify:async()=>{throw Error('provider must not be called');}});
 }
 const next={...old,'附件':'new',updatedAt:2,rev:2};
 assert.throws(()=>validateBase({incomingRows:[next],storedByUid}),{code:'ATTACHMENT_BASE_REQUIRED'});
 validateBase({incomingRows:[next],storedByUid,base:{uid:'1',updatedAt:1,rev:1,previousAttachment:'legacy',nextAttachment:'new'}});
 await assert.rejects(validate({enabled:true,candidates:[next],storedByUid,authorize:async()=>true,verify:async()=>({ok:false,error:'ATTACHMENT_POLICY_UNAVAILABLE'})}),{code:'ATTACHMENT_UNVERIFIED'});
});


test('ordinary candidate transaction preserves legacy editor rights without grant and independently blocks link mutations',async()=>{
 const h=database();try{
  const data=JSON.stringify({'附件':'legacy','主旨':'old'});
  h.seed(record('1',data));
  h.sqlite.prepare("UPDATE tasun_store SET json='{}' WHERE id='auth-table:permMatrix'").run();
  const a={username:'operator',role:'write',expiresAt:Date.now()+600000,access:false};
  const snapshot=new Map([['1',h.read('1')]]);
  const edit=record('1',JSON.stringify({'附件':'legacy','主旨':'edit'}),2,2);
  for(const changed of [record('1',JSON.stringify({'附件':'new'}),2,2),record('1',JSON.stringify({'附件':''}),2,2),record('2',JSON.stringify({'附件':'new'})),record('1',JSON.stringify({'附件':null}),2,2)]){
   await assert.rejects(ordinaryBatch({db:h.db,snapshot,rows:[edit.uid===changed.uid?changed:edit,...(edit.uid===changed.uid?[]:[changed])],authority:a}),{code:'ATTACHMENT_FORBIDDEN'});
   assert.equal(h.read('1').data,data);assert.equal(h.read('2'),undefined);
  }
  await ordinaryBatch({db:h.db,snapshot,rows:[edit,record('2',JSON.stringify({'附件':''}))],authority:a});
  assert.equal(h.read('1').data,edit.data);
  const latest=new Map([['1',h.read('1')]]);
  await ordinaryBatch({db:h.db,snapshot:latest,rows:[{...edit,deleted:1,updatedAt:3,rev:3}],authority:a});
  await assert.rejects(ordinaryBatch({db:h.db,snapshot:new Map([['1',h.read('1')]]),rows:[{...edit,updatedAt:4,rev:4}],authority:a}),{code:'ATTACHMENT_FORBIDDEN'});
  h.sqlite.prepare("UPDATE tasun_auth SET role='read' WHERE username='operator'").run();
  await assert.rejects(ordinaryBatch({db:h.db,snapshot:new Map([['2',h.read('2')]]),rows:[record('2','{}',2,2)],authority:a}),{code:'ATTACHMENT_CONCURRENT_WRITE'});
 }finally{h.sqlite.close();}
});
test('ordinary validator reports no attachment authorization needed for unchanged data, but clears and resurrection are protected',async()=>{
 const storedByUid=new Map([['1',{...old,updatedAt:1,rev:1}]]);
 const deny=async()=>{throw Error('no attachment authority/provider should be called');};
 assert.equal(await validate({enabled:true,candidates:[{...old,subject:'changed'},{uid:'2','附件':''}],storedByUid,authorize:deny,verify:deny}),false);
 assert.equal(await validate({...args([row('1','')]),verify:deny}),true);
 assert.throws(()=>validateBase({incomingRows:[{...old,'附件':null,updatedAt:2,rev:2}],storedByUid}),{code:'ATTACHMENT_BASE_REQUIRED'});
 assert.throws(()=>validateBase({incomingRows:[{...old,updatedAt:2,rev:2}],storedByUid:new Map([['1',{...old,deleted:true,updatedAt:1,rev:1}]])}),{code:'ATTACHMENT_BASE_REQUIRED'});
});

test('material live-number guard rejects racing claims and rolls back the whole transaction, including with attachment policy off',async()=>{
 for(const legacy of [false,true]){
  const h=database();try{
   const a={username:'operator',role:'admin',expiresAt:Date.now()+600000,access:false};
   h.sqlite.exec("UPDATE tasun_auth SET role='admin'");
   const data=n=>JSON.stringify({'項次':n,'附件':'legacy'});
   h.seed(record('a',data(4)));h.seed(record('b',data(5)));h.seed(record('history',data(1),1,1,1));
   const snap=new Map(['a','b','history'].map(uid=>[uid,h.read(uid)]));
   const invoke=legacy?(await import('../tasun-api/material-attachment-merge-candidate.mjs')).writeMaterialLegacyItemBatch:ordinaryBatch;
   await invoke({db:h.db,snapshot:snap,rows:[record('a',data(1),2,2)],authority:a,itemNumbers:true});
   assert.equal(h.read('history').data,data(1));assert.equal(h.read('history').deleted,1);
   // Second client still has a valid snapshot of its own row, but the number was taken.
   await assert.rejects(invoke({db:h.db,snapshot:snap,rows:[record('b',data(1),2,2)],authority:a,itemNumbers:true}),{code:'ATTACHMENT_CONCURRENT_WRITE'});
   assert.equal(h.read('b').data,data(5));
   // Abort a batch with an earlier successful statement.
   const latest=new Map(['a','b','history'].map(uid=>[uid,h.read(uid)]));
   await assert.rejects(invoke({db:h.db,snapshot:latest,rows:[record('b',data(6),3,3),record('c',JSON.stringify({'項次':1,'附件':''}),3,3)],authority:a,itemNumbers:true}),{code:'ATTACHMENT_CONCURRENT_WRITE'});
   assert.equal(h.read('b').data,data(5));assert.equal(h.read('c'),undefined);
   h.sqlite.exec("UPDATE tasun_auth SET role='write'");
   await assert.rejects(invoke({db:h.db,snapshot:latest,rows:[record('b',data(7),3,3)],authority:{...a,role:'write'},itemNumbers:true}),{code:'ITEM_NUMBER_FORBIDDEN'});
  }finally{h.sqlite.close();}
 }
});

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {validateMaterialAttachmentMerge as validate,writeMaterialAttachmentCandidateRow as write,writeMaterialAttachmentCandidateBatch as batch} from '../tasun-api/material-attachment-merge-candidate.mjs';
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
function database(){
 const sqlite=new DatabaseSync(':memory:');
 sqlite.exec('CREATE TABLE tasun_rows (resourceKey TEXT NOT NULL, uid TEXT NOT NULL, data TEXT, updatedAt INTEGER DEFAULT 0, rev INTEGER DEFAULT 0, deleted INTEGER DEFAULT 0, PRIMARY KEY(resourceKey,uid))');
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
test('candidate row compare-and-write is isolated behind disabled material flag and fails closed on missing snapshot',async()=>{
 await assert.rejects(write({db:{},row:record('1','new')}),{code:'ATTACHMENT_SNAPSHOT_INVALID'});
 const w=readFileSync(new URL('../tasun-api/worker_tasun.js',import.meta.url),'utf8');
 assert.match(w,/const attachmentGuard = resourceKey === MATERIAL_RESOURCE_KEY && env.TASUN_MATERIAL_ATTACHMENT_ENABLED === '1'/);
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

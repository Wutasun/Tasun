import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createHash,webcrypto} from 'node:crypto';
import worker from '../tasun-api/worker_tasun.js';

if(!globalThis.crypto)globalThis.crypto=webcrypto;

// Actual Worker request handlers and transactions, independent in-memory DB.
// No production credentials, network requests or Cloudflare deployment.
test('official item candidate: actual Worker HTTP contract across detail/register, old clients, batch import and independent readback',async t=>{
 const sql=new DatabaseSync(':memory:');
 t.after(()=>sql.close());
 t.mock.method(globalThis,'fetch',async()=>{throw Error('External requests are forbidden in this fixture');});
 const DB={
  prepare(query){
   function statement(args){return {bind:(...next)=>statement(next),all:async()=>({results:sql.prepare(query).all(...args)}),first:async()=>sql.prepare(query).get(...args)??null,run:()=>({success:true,meta:{changes:Number(sql.prepare(query).run(...args).changes)}})};}
   return statement([]);
  },
  async batch(statements){sql.exec('BEGIN');try{const out=statements.map(s=>s.run());sql.exec('COMMIT');return out;}catch(e){sql.exec('ROLLBACK');throw e;}}
 };
 const origin='https://fixture.invalid', api='https://worker.fixture.invalid', resourceKey='official-documents', sequence='tasun:sequence:official-documents';
 const env={DB,AUTH_SECRET:'fictional-test-only-auth-secret-not-for-deployment',CORS_ALLOW_ORIGINS:origin,TASUN_OFFICIAL_ATTACHMENT_PROTECT:'1'};
 async function call(path,body,token,status=200){
  const res=await worker.fetch(new Request(api+path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)}),env);
  const data=await res.json();assert.equal(res.status,status,path+': '+String(data.error||'')+' '+String(data.detail||''));return data;
 }
 await call('/api/tasun/login',{},null,400);
 const password='fictional-password',hash=createHash('sha256').update(password).digest('hex');
 for(const [name,role] of [['qa-admin','admin'],['qa-detail','write'],['qa-register','write'],['qa-reader','read']]){
  sql.prepare('INSERT INTO tasun_users(username,pass_hash,role,enabled) VALUES(?,?,?,1)').run(name,hash,role);
  sql.prepare('INSERT INTO tasun_auth(username,role) VALUES(?,?)').run(name,role);
 }
 const login=async username=>(await call('/api/tasun/login',{username,password})).token;
 const [admin,detail,register,reader]=await Promise.all(['qa-admin','qa-detail','qa-register','qa-reader'].map(login));
 const fixture=(uid,item,extra={})=>({uid,文號:uid,項次:item,主旨:'fictional',rev:100,updatedAt:100,deleted:false,...extra});
 const seed=(r)=>sql.prepare('INSERT INTO tasun_rows(resourceKey,uid,data,updatedAt,rev,deleted) VALUES(?,?,?,?,?,?)').run(resourceKey,r.uid,JSON.stringify(r),r.updatedAt,r.rev,Number(r.deleted));
 const old=fixture('existing','3',{文號__url:'https://fixture.invalid/old.pdf'}),dead=fixture('deleted','4',{deleted:true});
 seed(fixture('first','1'));seed(old);seed(dead);
 const raw=uid=>({...sql.prepare('SELECT * FROM tasun_rows WHERE resourceKey=? AND uid=?').get(resourceKey,uid)});
 const oldRaw=raw(old.uid),deadRaw=raw(dead.uid);
 const read=(token,pageKey)=>call('/api/tasun/read',{resourceKey,pageKey},token);
 const merge=(rows,token,pageKey,status=200)=>call('/api/tasun/merge',{resourceKey,pageKey,payload:{db:rows}},token,status);
 const counter=()=>sql.prepare('SELECT json FROM tasun_store WHERE id=?').get(sequence)?.json;
 const detailKey='xidong-official-doc-detail',registerKey='xidong-official-doc-register';
 assert.equal((await read(detail,detailKey)).officialDocumentItemNumbers,false);assert.equal(counter(),undefined);
 env.TASUN_OFFICIAL_ITEM_NUMBERS='1';
 assert.equal((await read(register,registerKey)).officialDocumentItemNumbers,true);
 // Old client sends a proposed number; new client sends empty. The server owns both.
 const a=fixture('device-a','3'),b=fixture('device-b','');
 const responses=await Promise.all([merge([a],detail,detailKey),merge([b],register,registerKey)]);
 assert.ok(responses.every(r=>r.count===1&&r.officialDocumentItemNumbers===true));
 const d=await read(detail,detailKey),r=await read(register,registerKey);
 const selected=x=>x.rows.filter(y=>[a.uid,b.uid].includes(y.uid)).map(y=>[y.uid,String(y.項次)]).sort();
 assert.deepEqual(selected(d),selected(r));assert.deepEqual(selected(d).map(x=>x[1]).sort(),['5','6']);assert.equal(counter(),'6');
 const firstNumber=selected(d).find(x=>x[0]===a.uid)[1];
 // Lost response/retry of the same UID must not reserve a second number.
 await merge([a],register,registerKey);
 assert.equal(counter(),'6');assert.equal(String((await read(reader,detailKey)).rows.find(x=>x.uid===a.uid).項次),firstNumber);
 // Import-style batch ignores incoming item hints (not an Excel UI test).
 const imports=[fixture('import-a','1'),fixture('import-b','9999')];
 assert.equal((await merge(imports,register,registerKey)).count,2);
 const after=await read(detail,detailKey);assert.deepEqual(after.rows.filter(x=>imports.some(y=>y.uid===x.uid)).map(x=>String(x.項次)).sort(),['7','8']);assert.equal(counter(),'8');
 const current=after.rows.find(x=>x.uid===old.uid);
 await merge([{...current,項次:'777',主旨:'ordinary edit',rev:101,updatedAt:101}],detail,detailKey);
 const edited=(await read(register,registerKey)).rows.find(x=>x.uid===old.uid);
 assert.equal(String(edited.項次),'3');assert.equal(edited.主旨,'ordinary edit');assert.equal(edited.文號__url,old.文號__url);
 const beforeBad=raw(old.uid);
 await merge([{...edited,文號__url:'https://fixture.invalid/replacement.pdf',rev:102,updatedAt:102},fixture('should-not-exist','')],admin,detailKey,409);
 assert.deepEqual(raw(old.uid),beforeBad);assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM tasun_rows WHERE uid=?').get('should-not-exist').n,0);
 await merge([fixture('reader-denied','')],reader,detailKey,403);assert.equal(counter(),'8');
 assert.deepEqual(raw(dead.uid),deadRaw);assert.equal(JSON.parse(oldRaw.data).項次,'3');
 // Recovery: disable numbering without dropping independently enabled attachment protection.
 const preservedUids=['first','existing','deleted','device-a','device-b','import-a','import-b'];
 const preserved=preservedUids.map(raw);
 env.TASUN_OFFICIAL_ITEM_NUMBERS='0';
 const disabled=await read(detail,detailKey);
 assert.equal(disabled.officialDocumentItemNumbers,false);
 assert.equal(disabled.officialDocumentAttachmentProtected,true);
 assert.equal(counter(),'8');
 await merge([{...edited,文號__url:'https://fixture.invalid/rollback-replacement.pdf',rev:103,updatedAt:103}],admin,detailKey,409);
 assert.deepEqual(preservedUids.map(raw),preserved);
 assert.equal(counter(),'8');
 // Simulate an old client's historical allocation during the disabled interval.
 // Seed only the isolated SQL fixture; this is not a claim that disabled writes are safe.
 seed(fixture('rollback-history','12',{deleted:true}));
 const rollbackHistory=raw('rollback-history');
 env.TASUN_OFFICIAL_ITEM_NUMBERS='1';
 assert.equal((await read(register,registerKey)).officialDocumentItemNumbers,true);
 assert.equal(counter(),'8');
 const resumed=fixture('resumed-after-rollback','1');
 await merge([resumed],register,registerKey);
 const resumedRead=await read(detail,detailKey);
 assert.equal(String(resumedRead.rows.find(x=>x.uid===resumed.uid).項次),'13');
 assert.equal(counter(),'13');
 assert.deepEqual(preservedUids.map(raw),preserved);
 assert.deepEqual(raw('rollback-history'),rollbackHistory);
 await merge([resumed],detail,detailKey);
 assert.equal(counter(),'13');
 env.TASUN_OFFICIAL_ATTACHMENT_WRITE_HOLD='1';
 await merge([fixture('held','')],detail,detailKey,503);
 assert.equal(counter(),'13');assert.equal((await read(detail,detailKey)).officialDocumentItemNumbers,true);
});

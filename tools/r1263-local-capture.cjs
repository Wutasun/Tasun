'use strict';
// Pure read-only capture preparation; no invocation on import, no file or
// network operation. Only a separately authorized operator may call capture
// on the actual page. Returned bundle is PRIVATE, never console-log/upload it.
const keys=['tasun_official_documents_rows_v1','tasun_official_documents_rows_cache_v1','tasun_official_documents_cloud_rows_v1','tasun_official_documents_local_rows_v1'];
const marker='tasun_official_documents_local_mutation_r1089_v1';
const journal='tasun_duplicate_resolution_journal_v1';
const prefix='tasun:official-documents:attachment-journal:';
const resource='official-documents',format='r1263-local-capture-v1';
const fail=()=>{throw Error('CAPTURE_STOP');};
function validRows(rows){
 if(!Array.isArray(rows)||!rows.length||rows.length>5000)fail();
 const seen=new Set();
 for(const r of rows){
  if(!r||typeof r!=='object'||Array.isArray(r)||typeof r.uid!=='string'||!r.uid.trim()||seen.has(r.uid)||![r.rev,r.updatedAt].every(v=>Number.isSafeInteger(v)&&v>0)||Object.hasOwn(r,'resourceKey')&&r.resourceKey!==resource)fail();
  seen.add(r.uid);
 }
 return rows;
}
function capture(local,session,memoryMutation){
 const take=()=>{
  const values=[],ledgers=[];
  for(const store of [local,session]){
   if(!store||typeof store.getItem!=='function'||!Number.isInteger(store.length))fail();
   if(store.getItem(marker)!==null)fail();
   for(let i=0;i<store.length;i++){const k=store.key(i);if(typeof k!=='string'||k.startsWith(prefix))fail();}
   for(const k of keys){const v=store.getItem(k);if(typeof v!=='string')fail();values.push(v);}
   const j=store.getItem(journal);if(typeof j!=='string'||!Array.isArray(JSON.parse(j)))fail();ledgers.push(j);
  }
  if(values.some(x=>x!==values[0])||ledgers[0]!==ledgers[1])fail();
  return {raw:values[0],ledger:ledgers[0]};
 };
 if(memoryMutation!==false)fail();
 const a=take(),b=take();
 if(a.raw!==b.raw||a.ledger!==b.ledger)fail();
 const rows=validRows(JSON.parse(a.raw));
 return {format,resource,copyCount:8,exactCopies:true,journalCount:JSON.parse(a.ledger).length,mutationAbsent:true,rows};
}
// Metadata is an observation, not a signature, not proof of live generation.
// CLI rejects naked arrays and never interprets this as sync authorization.
function validateBundle(b){
 if(!b||b.format!==format||b.resource!==resource||b.copyCount!==8||b.exactCopies!==true||b.mutationAbsent!==true||!Number.isSafeInteger(b.journalCount)||b.journalCount<0)fail();
 return validRows(b.rows);
}
module.exports={capture,validateBundle};

'use strict';
const {test}=require('node:test'),a=require('node:assert/strict'),{EventEmitter}=require('node:events');
const {hiddenToken}=require('../tools/r1263-d1-read-once.cjs');
const {capture,validateBundle}=require('../tools/r1263-local-capture.cjs');
const keys=['tasun_official_documents_rows_v1','tasun_official_documents_rows_cache_v1','tasun_official_documents_cloud_rows_v1','tasun_official_documents_local_rows_v1'];
const journal='tasun_duplicate_resolution_journal_v1',marker='tasun_official_documents_local_mutation_r1089_v1';
const raw=JSON.stringify([{uid:'fixture-only',rev:10,updatedAt:20,deleted:false,附件:'https://example.invalid/private'}]);
function store(){const m=new Map(keys.map(k=>[k,raw]));m.set(journal,JSON.stringify(Array(478).fill({fixture:true})));return {m,get length(){return m.size;},key:i=>[...m.keys()][i]??null,getItem:k=>m.get(k)??null,setItem(){throw Error('write forbidden');},removeItem(){throw Error('write forbidden');}};}
test('A5 capture reads eight exact copies, preserves journal, excludes ledger content',()=>{
 const l=store(),s=store(),before=JSON.stringify([...l.m,...s.m]),b=capture(l,s,false);
 a.equal(b.copyCount,8);a.equal(b.journalCount,478);a.equal(b.rows.length,1);a.equal(validateBundle(b).length,1);
 a.equal(JSON.stringify([...l.m,...s.m]),before);a.equal(Object.hasOwn(b,'ledger'),false);
});
test('A5 capture rejects missing, divergent, pending, or invalid source without mutation',()=>{
 for(const mutate of [s=>s.m.delete(keys[1]),s=>s.m.set(keys[0],'[]'),s=>s.m.set(journal,'[]'),s=>s.m.set(marker,'{}'),s=>s.m.set('tasun:official-documents:attachment-journal:fixture','{}')]){
  const l=store(),s=store();mutate(s);const before=JSON.stringify([...l.m,...s.m]);a.throws(()=>capture(l,s,false),/CAPTURE_STOP/);a.equal(JSON.stringify([...l.m,...s.m]),before);
 }
 a.throws(()=>capture(store(),store(),true));a.throws(()=>validateBundle(JSON.parse(raw)));
 const b=capture(store(),store(),false);a.throws(()=>validateBundle({...b,copyCount:7}));
});
function tty(rawMode=false){const x=new EventEmitter();x.isTTY=true;x.isRaw=rawMode;x.setRawMode=v=>{x.isRaw=v;};x.pause=()=>{};x.resume=()=>{};let out='';return {x,output:{write:v=>{out+=v;}},out:()=>out};}
test('A5 hidden input accepts fictional token and restores mode without echo',async()=>{
 const t=tty(),p=hiddenToken(t.x,t.output,1000);a.equal(t.x.isRaw,true);t.x.emit('data',Buffer.from('fixture-token\r'));a.equal(await p,'fixture-token');a.equal(t.x.isRaw,false);a.doesNotMatch(t.out(),/fixture-token/);a.equal(t.x.listenerCount('data'),0);
});
test('A5 hidden input cancels, times out, rejects invalid input and restores prior mode',async()=>{
 for(const input of ['\u0003','\u001b','bad space','\r',null]){
  const t=tty(true),p=hiddenToken(t.x,t.output,5);if(input!==null)t.x.emit('data',Buffer.from(input));await a.rejects(p,/INPUT_STOP/);a.equal(t.x.isRaw,true);a.equal(t.x.listenerCount('data'),0);a.doesNotMatch(t.out(),/bad space/);
 }
 const t=tty();t.x.isTTY=false;await a.rejects(hiddenToken(t.x,t.output,5),/TTY_REQUIRED/);
});

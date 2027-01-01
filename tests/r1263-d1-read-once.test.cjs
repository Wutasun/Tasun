'use strict';
const {test}=require('node:test'),a=require('node:assert/strict');
const {runOnce,adaptRows}=require('../tools/r1263-d1-read-once.cjs');
const account='a'.repeat(32),token='fictional-not-a-real-credential',db='ecb1ff1d-eb3d-4fe8-ba2c-8b7cc884bd84';
const row=(i)=>({uid:'fictional-uid-'+i,resourceKey:'official-documents',rev:10,updatedAt:20,deleted:false,文號:'fixture-'+i,文號URL:'https://example.invalid/private'});
const raw=r=>({uid:r.uid,resourceKey:r.resourceKey,rev:r.rev,updatedAt:r.updatedAt,deleted:Number(r.deleted),data:JSON.stringify(r)});
const packet=rows=>({success:true,result:[{success:true,meta:{rows_written:0,changes:0},results:rows}]});
const response=p=>new Response(JSON.stringify(p),{status:200});
test('A5 one fixed parameterized SELECT only, no redirect, no secret or content output',async()=>{
 const cloud=Array.from({length:179},(_,i)=>({...row(i),deleted:i>=32})),local=structuredClone(cloud.slice(0,32));local[0].文號URL='https://example.invalid/changed';
 let n=0;
 const out=await runOnce({account,token,local,fetchImpl:async(url,opt)=>{
  n++;a.equal(url,'https://api.cloudflare.com/client/v4/accounts/'+account+'/d1/database/'+db+'/query');
  a.equal(opt.method,'POST');a.equal(opt.redirect,'error');a.equal(opt.headers.Authorization,'Bearer '+token);
  a.deepEqual(JSON.parse(opt.body),{sql:'SELECT resourceKey, uid, data, updatedAt, rev, deleted FROM tasun_rows WHERE resourceKey = ? ORDER BY uid LIMIT 5001',params:['official-documents']});
  return response(packet(cloud.map(raw)));
 }});
 a.equal(n,1);a.equal(out.status,'OBSERVATION_ONLY');a.equal(out.rowsWritten,0);a.equal(out.comparison.matched,32);a.equal(out.comparison.cloudOnly,147);a.equal(out.comparison.completeUidCoverage,false);a.equal(out.comparison.attachmentGuardDifference,1);
 a.doesNotMatch(JSON.stringify(out),/fictional|example\.invalid|Bearer/);
});
test('A5 invalid target, local input, or missing credential prevents request',async()=>{
 let n=0;const fetchImpl=async()=>{n++;throw Error('secret');};
 for(const x of [{account:'wrong'},{token:''},{local:[]},{local:[row(1),row(1)]}]){const out=await runOnce({account,token,local:[row(1)],fetchImpl,...x});a.equal(out.status,'PRECHECK_STOP');}
 a.equal(n,0);
});
test('A5 transport errors, HTTP failures and invalid contract stop without retry or error leakage',async()=>{
 for(const make of [()=>{throw Error(token);},()=>new Response(token,{status:401}),()=>response({success:false,error:token}),()=>response({success:true,result:[]}),()=>response({success:true,result:[{success:true,meta:{rows_written:1},results:[raw(row(1))]}]}),()=>response({success:true,result:[{success:true,meta:{},results:[raw(row(1))]}]})]){
  let n=0;const out=await runOnce({account,token,local:[row(1)],fetchImpl:async()=>{n++;return make();}});a.equal(n,1);a.equal(out.status,'READ_STOP');a.doesNotMatch(JSON.stringify(out),/fictional/);
 }
});
test('A5 raw adapter rejects embedded UID, resource or version conflicts and malformed payload',()=>{
 const x=raw(row(1));
 for(const v of [{...x,uid:'wrong'},{...x,resourceKey:'other'},{...x,rev:11},{...x,data:'not-json'},{...x,deleted:1},{...x,data:'[]'}])a.throws(()=>adaptRows([v]));
 a.throws(()=>adaptRows([x,x]));a.deepEqual(adaptRows([x]),[row(1)]);
});
test('A5 missing cloud rows or oversized result cannot pass as complete snapshot',async()=>{
 for(const rows of [[],Array(5001).fill(raw(row(1)))]){
  const out=await runOnce({account,token,local:[row(1)],fetchImpl:async()=>response(packet(rows))});a.equal(out.status,'READ_STOP');
 }
});
test('A5 local unknown or inconsistent UID cannot be silently accepted',async()=>{
 let calls=0;const x=row(1);delete x.uid;const out=await runOnce({account,token,local:[x],fetchImpl:async()=>{calls++;}});a.equal(out.status,'PRECHECK_STOP');a.equal(calls,0);
});

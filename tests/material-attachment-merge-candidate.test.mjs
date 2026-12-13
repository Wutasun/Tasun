import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validateMaterialAttachmentMerge as validate} from '../tasun-api/material-attachment-merge-candidate.mjs';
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

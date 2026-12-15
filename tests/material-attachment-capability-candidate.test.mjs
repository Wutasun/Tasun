import {test} from 'node:test';
import assert from 'node:assert/strict';
import {handleMaterialAttachmentCandidate as handle} from '../tasun-api/material-attachment-route-candidate.mjs';
test('generic capability requires authoritative page and row grants; no provider side effects',async()=>{
 const path='/api/tasun/material/attachment/capability',origin='https://fixture.invalid';
 const args=()=>({request:new Request('https://api.fixture.invalid'+path,{method:'POST',headers:{Origin:origin},body:JSON.stringify({uid:'row-1'})}),path,env:{TASUN_MATERIAL_ATTACHMENT_ENABLED:'1',TASUN_MATERIAL_ATTACHMENT_ORIGIN:origin},requireSession:async()=>({ok:true,me:{u:'actor',r:'write',exp:Date.now()+60000,source:'cookie'}}),authorizeMaterial:async()=>true,authorizeRow:async(me,uid)=>me.u==='actor'&&uid==='row-1',createService:()=>{throw Error('unexpected provider access');},maxRequestBytes:4096});
 assert.deepEqual(await handle(args()),{status:200,body:{ok:true,enabled:true,user:'actor',uid:'row-1',canCreateFolder:true,canCheckFolderDeletion:false}});
 assert.deepEqual(await handle({...args(),requireSession:async()=>({ok:true,me:{u:'actor',r:'admin',exp:Date.now()+60000,source:'cookie'}})}),{status:200,body:{ok:true,enabled:true,user:'actor',uid:'row-1',canCreateFolder:true,canCheckFolderDeletion:true}});
 for(const override of [{authorizeRow:undefined},{authorizeRow:async()=>false},{authorizeMaterial:async()=>false}])assert.equal((await handle({...args(),...override})).status,403);
 assert.equal((await handle({...args(),env:{}})).status,503);
});

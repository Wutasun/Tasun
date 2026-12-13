'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const dir=path.join(__dirname,'../tasun-api/attachment-auth-staging');
test('B2 dashboard bundle matches current source modules exactly',()=>{
 const bundle=fs.readFileSync(path.join(dir,'worker.bundle.mjs'),'utf8');
 const body=['storage.mjs','vault.mjs','worker.mjs'].map(file=>fs.readFileSync(path.join(dir,file),'utf8').replace(/^import \{create(?:Storage|Vault)\} from '\.\/(?:storage|vault)\.mjs';\s*/m,'').replace(/^export (async function|function) /m,'$1 ')).join('\n');
 assert.equal(bundle.split('\n').slice(4).join('\n'),body);
 assert.equal((bundle.match(/export default/g)||[]).length,1);
});
test('B2 dashboard bundle rejects requests while disabled or outside staging',async()=>{
 const {default:worker}=await import('../tasun-api/attachment-auth-staging/worker.bundle.mjs');
 const req=new Request('https://tasun-attachment-auth-staging.wutasun.workers.dev/refresh',{method:'POST',headers:{Origin:'https://fix-material-dropbox-pkce-20.tasun-g3-pr104-preview.pages.dev'}});
 for(const env of [{ATTACHMENT_ENV:'staging',ATTACHMENT_ENABLED:'0'},{ATTACHMENT_ENV:'production',ATTACHMENT_ENABLED:'1'}]){
 const r=await worker.fetch(req,env);assert.equal(r.status,503);assert.deepEqual(await r.json(),{ok:false,error:'DISABLED'});
 }
});

// Dedicated staging credential DB only. Never bind the engineering DB.
export function createStorage(db){
 if(!db||typeof db.prepare!=='function')throw Error('missing credential storage');
 return Object.freeze({
  async read(id){
   const r=await db.prepare('SELECT version, revoked, iv, ciphertext, tag FROM attachment_grants WHERE principal = ?').bind(id).first();
   return r?{version:r.version,revoked:r.revoked===1,iv:r.iv,ciphertext:r.ciphertext,tag:r.tag}:null;
  },
  async compareAndSwap(id,expected,value){
   if(!Number.isSafeInteger(expected)||expected<0||value.version!==expected+1)throw Error('invalid version');
   const fields=[value.version,value.revoked?1:0,value.revoked?null:value.iv,value.revoked?null:value.ciphertext,value.revoked?null:value.tag];
   const result=expected===0
    ?await db.prepare('INSERT INTO attachment_grants (principal,version,revoked,iv,ciphertext,tag) VALUES (?,?,?,?,?,?) ON CONFLICT(principal) DO NOTHING').bind(id,...fields).run()
    :await db.prepare('UPDATE attachment_grants SET version=?,revoked=?,iv=?,ciphertext=?,tag=? WHERE principal=? AND version=?').bind(...fields,id,expected).run();
   if(!result.success)throw Error('credential storage failed');
   return result.meta.changes===1;
  }
 });
}

// Dormant server-side merge validator. All authority is supplied by reviewed server bindings.
// Validation is paired with a per-row atomic snapshot comparison at write time.
// This is not a multi-row transaction; a conflict can leave earlier rows committed.
// Activation still requires reviewed explicit policy/provider bindings.
function deny(code,status){
 const error=new Error(code);error.code=code;error.status=status;throw error;
}
export async function validateMaterialAttachmentMerge({enabled,candidates,storedByUid,authorize,verify}={}){
 if(enabled!==true)return;
 if(typeof authorize!=='function'||typeof verify!=='function'||!Array.isArray(candidates)||!(storedByUid instanceof Map))deny('ATTACHMENT_POLICY_UNAVAILABLE',503);
 const pending=[];
 for(const row of candidates){
  const uid=String(row.uid),previous=storedByUid.get(uid);
  const value=row['附件']??'',old=previous?.['附件']??'';
  if(value===old&&!(previous?.deleted&&!row.deleted))continue;
  if(typeof value!=='string')deny('ATTACHMENT_UNVERIFIED',400);
  if(value==='')continue;
  // Tombstones cannot carry a newly introduced link that might later be restored.
  if(row.deleted)deny('ATTACHMENT_UNVERIFIED',400);
  pending.push({uid,url:value});
 }
 if(!pending.length)return;
 if(await authorize()!==true)deny('ATTACHMENT_FORBIDDEN',403);
 for(const change of pending){
  let result;try{result=await verify(change.url);}catch{deny('ATTACHMENT_UNVERIFIED',400);}
  if(!result||result.ok!==true||result.url!==change.url||result.audience!=='no_one'||typeof result.folder!=='string'||!result.folder.startsWith('/'))deny('ATTACHMENT_UNVERIFIED',400);
 }
}

// Candidate only: condition and mutation occur in the same SQLite statement.
// No schema, trigger, D1 transaction API or client-supplied snapshot is required.
export async function writeMaterialAttachmentCandidateRow({db,snapshot,row}={}){
 if(!db||!(snapshot instanceof Map)||!row||row.resourceKey!=='sxdh-material-inspection-control'||typeof row.uid!=='string'||!row.uid||typeof row.data!=='string'||!Number.isFinite(row.updatedAt)||!Number.isFinite(row.rev)||![0,1].includes(row.deleted))deny('ATTACHMENT_SNAPSHOT_INVALID',503);
 const old=snapshot.get(row.uid);
 if(snapshot.has(row.uid)&&(!old||old.resourceKey!==row.resourceKey||old.uid!==row.uid))deny('ATTACHMENT_SNAPSHOT_INVALID',503);
 let result;
 try{
  if(old){
   result=await db.prepare(`
    UPDATE tasun_rows SET data=?,updatedAt=?,rev=?,deleted=?
    WHERE resourceKey=? AND uid=?
      AND data IS ? AND updatedAt IS ? AND rev IS ? AND deleted IS ?
      AND (? > updatedAt OR (? = updatedAt AND ? >= rev))
   `).bind(row.data,row.updatedAt,row.rev,row.deleted,row.resourceKey,row.uid,old.data??null,old.updatedAt??null,old.rev??null,old.deleted??null,row.updatedAt,row.updatedAt,row.rev).run();
  }else{
   result=await db.prepare(`
    INSERT INTO tasun_rows(resourceKey,uid,data,updatedAt,rev,deleted)
    VALUES(?,?,?,?,?,?) ON CONFLICT(resourceKey,uid) DO NOTHING
   `).bind(row.resourceKey,row.uid,row.data,row.updatedAt,row.rev,row.deleted).run();
  }
 }catch{deny('ATTACHMENT_WRITE_UNAVAILABLE',503);}
 if(result?.success!==true||!Number.isInteger(result?.meta?.changes))deny('ATTACHMENT_WRITE_UNCONFIRMED',503);
 if(result.meta.changes!==1)deny('ATTACHMENT_CONCURRENT_WRITE',409);
}

// Dormant server-side merge validator. All authority is supplied by reviewed server bindings.
// Candidate row writes use one transactional D1 batch with an aborting SQL guard.
// Existing item-sequence reservations occur earlier and are not rolled back by this batch.
// Activation still requires reviewed explicit policy/provider bindings and D1 integration tests.
function deny(code,status){
 const error=new Error(code);error.code=code;error.status=status;throw error;
}
// A changed existing attachment needs the version observed before editing.
// Client timestamps never prove which server version was edited.
export function validateMaterialAttachmentBase({incomingRows,storedByUid,base}={}){
 if(!Array.isArray(incomingRows)||!(storedByUid instanceof Map))deny('ATTACHMENT_SNAPSHOT_INVALID',503);
 if(base!==undefined&&base!==null){
  if(!base||typeof base.uid!=='string'||!base.uid||!Number.isSafeInteger(base.updatedAt)||!Number.isSafeInteger(base.rev)||typeof base.previousAttachment!=='string'||typeof base.nextAttachment!=='string'||base.previousAttachment===base.nextAttachment||incomingRows.length!==1)deny('ATTACHMENT_BASE_REQUIRED',409);
  const row=incomingRows[0],old=storedByUid.get(base.uid);
  if(!row||row.uid!==base.uid||row.deleted||!old||old.deleted||old.updatedAt!==base.updatedAt||old.rev!==base.rev||(old['附件']??'')!==base.previousAttachment||row['附件']!==base.nextAttachment||!Number.isSafeInteger(row.updatedAt)||!Number.isSafeInteger(row.rev)||!(row.updatedAt>old.updatedAt||(row.updatedAt===old.updatedAt&&row.rev>old.rev)))deny('ATTACHMENT_BASE_CONFLICT',409);
 }
 for(const row of incomingRows){
  const old=storedByUid.get(row.uid);
  if(old&&(row.updatedAt<old.updatedAt||(row.updatedAt===old.updatedAt&&row.rev<old.rev)))continue;
  const next=row['附件']??old?.['附件']??'',previous=old?.['附件']??'';
  if(next===previous&&!(old?.deleted&&!row.deleted&&next))continue;
  if(!base||base.uid!==row.uid)deny('ATTACHMENT_BASE_REQUIRED',409);
 }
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

// Each statement checks the original snapshot and writes atomically. A mismatch
// deliberately violates the existing NOT NULL resourceKey constraint, so a D1
// transactional batch rolls back ALL row mutations, including earlier statements.
// A row conflict or authority change aborts the same batch (409); no per-row fallback.
// Never split this batch or retry individual statements on failure.
// Match the existing Worker's whitespace-preserving canonical username lookup.
// The authority snapshot must come from the server's fresh signed-session gate.
const authorityNameSQL='TRIM(username, char(9,10,11,12,13,32,160,5760,8192,8193,8194,8195,8196,8197,8198,8199,8200,8201,8202,8232,8233,8239,8287,12288,65279))';
const authorityRoleSQL=authorityNameSQL.replace('username','role');
export async function writeMaterialAttachmentCandidateBatch({db,snapshot,rows,authority}={}){
 if(!db||typeof db.batch!=='function'||!(snapshot instanceof Map)||!Array.isArray(rows))deny('ATTACHMENT_SNAPSHOT_INVALID',503);
 if(!authority||typeof authority.username!=='string'||!authority.username||authority.username!==authority.username.trim()||!['admin','write'].includes(authority.role)||!Number.isFinite(authority.expiresAt)||authority.expiresAt<=Date.now()||typeof authority.matrixJson!=='string'||!authority.matrixJson)deny('ATTACHMENT_FORBIDDEN',403);
 // The same D1 transaction checks the original page grant, unique active user,
 // unchanged role and unexpired signed session before each guarded row write.
 // SQLite clock is rounded conservatively by at most one second.
 const authorityCondition=`EXISTS (SELECT 1 FROM tasun_store WHERE id='auth-table:permMatrix' AND json IS ?)
 AND (SELECT COUNT(*) FROM tasun_users WHERE ${authorityNameSQL}=?)=1
 AND EXISTS (SELECT 1 FROM tasun_users WHERE ${authorityNameSQL}=? AND enabled=1)
 AND (SELECT COUNT(*) FROM tasun_auth WHERE ${authorityNameSQL}=?)=1
 AND EXISTS (SELECT 1 FROM tasun_auth WHERE ${authorityNameSQL}=? AND LOWER(${authorityRoleSQL})=?)
 AND (CAST(strftime('%s','now') AS INTEGER)*1000+999) < ?`;
 const authorityParams=[authority.matrixJson,authority.username,authority.username,authority.username,authority.username,authority.role,authority.expiresAt];
 const statements=[],seen=new Set();
 for(const row of rows){
  if(!row||row.resourceKey!=='sxdh-material-inspection-control'||typeof row.uid!=='string'||!row.uid||seen.has(row.uid)||typeof row.data!=='string'||!Number.isFinite(row.updatedAt)||!Number.isFinite(row.rev)||![0,1].includes(row.deleted))deny('ATTACHMENT_SNAPSHOT_INVALID',503);
  seen.add(row.uid);
  const old=snapshot.get(row.uid);
  if(snapshot.has(row.uid)&&(!old||old.resourceKey!==row.resourceKey||old.uid!==row.uid))deny('ATTACHMENT_SNAPSHOT_INVALID',503);
  // Identical timestamps alone are insufficient: compare the original JSON and deletion state.
  const condition=old
   ? 'EXISTS (SELECT 1 FROM tasun_rows WHERE resourceKey=? AND uid=? AND data IS ? AND updatedAt IS ? AND rev IS ? AND deleted IS ? AND (? > updatedAt OR (? = updatedAt AND ? >= rev)))'
   : 'NOT EXISTS (SELECT 1 FROM tasun_rows WHERE resourceKey=? AND uid=?)';
  const params=old
   ? [row.resourceKey,row.uid,old.data??null,old.updatedAt??null,old.rev??null,old.deleted??null,row.updatedAt,row.updatedAt,row.rev]
   : [row.resourceKey,row.uid];
  statements.push(db.prepare(`
   INSERT INTO tasun_rows(resourceKey,uid,data,updatedAt,rev,deleted)
   VALUES(CASE WHEN (${condition}) AND (${authorityCondition}) THEN ? ELSE NULL END,?,?,?,?,?)
   ON CONFLICT(resourceKey,uid) DO UPDATE SET
    data=excluded.data,updatedAt=excluded.updatedAt,rev=excluded.rev,deleted=excluded.deleted
  `).bind(...params,...authorityParams,row.resourceKey,row.uid,row.data,row.updatedAt,row.rev,row.deleted));
 }
 if(!statements.length)return;
 let results;
 try{results=await db.batch(statements);}
 catch(e){
  if(/NOT NULL constraint failed: tasun_rows\.resourceKey/i.test(String(e?.message||'')))deny('ATTACHMENT_CONCURRENT_WRITE',409);
  deny('ATTACHMENT_WRITE_UNAVAILABLE',503);
 }
 // A malformed response is an uncertain outcome, never a signal to retry automatically.
 if(!Array.isArray(results)||results.length!==rows.length||results.some(r=>r?.success!==true||r?.meta?.changes!==1))deny('ATTACHMENT_WRITE_UNCONFIRMED',503);
}
export async function writeMaterialAttachmentCandidateRow({db,snapshot,row,authority}={}){
 return writeMaterialAttachmentCandidateBatch({db,snapshot,rows:[row],authority});
}

// Dormant server-side merge validator. All authority is supplied by reviewed server bindings.
// Candidate row writes use one transactional D1 batch with an aborting SQL guard.
// Existing item-sequence reservations occur earlier and are not rolled back by this batch.
// Activation still requires reviewed explicit policy/provider bindings and D1 integration tests.
function deny(code,status){
 const error=new Error(code);error.code=code;error.status=status;throw error;
}
// Compare the final effective attachment, including restoring a tombstone with a link.
// Deleting a row without changing its stored link remains an ordinary row operation;
// this does not call Dropbox or delete the external file.
function attachmentChanged(row,old){
 const next=row['附件']??'',previous=old?.['附件']??'';
 return next!==previous || (!!old?.deleted&&!row.deleted&&next!=='');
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
  const effective={...(old||{}),...row};
  if(!attachmentChanged(effective,old))continue;
  if(!base||base.uid!==row.uid)deny('ATTACHMENT_BASE_REQUIRED',409);
 }
}
export async function validateMaterialAttachmentMerge({enabled,candidates,storedByUid,authorize,verify}={}){
 if(enabled!==true)return;
 if(typeof authorize!=='function'||typeof verify!=='function'||!Array.isArray(candidates)||!(storedByUid instanceof Map))deny('ATTACHMENT_POLICY_UNAVAILABLE',503);
 const pending=[];
 let requiresAuthority=false;
 for(const row of candidates){
  const uid=String(row.uid),previous=storedByUid.get(uid);
  if(!attachmentChanged(row,previous))continue;
  requiresAuthority=true;
  const value=row['附件']??'';
  if(typeof value!=='string')deny('ATTACHMENT_UNVERIFIED',400);
  if(value==='')continue;
  // Tombstones cannot carry a newly introduced link that might later be restored.
  if(row.deleted)deny('ATTACHMENT_UNVERIFIED',400);
  pending.push({uid,url:value});
 }
 if(!requiresAuthority)return false;
 // Clearing an attachment also requires explicit authorization; only a nonempty
 // changed link requires the Dropbox provider.
 if(await authorize()!==true)deny('ATTACHMENT_FORBIDDEN',403);
 for(const change of pending){
  let result;try{result=await verify(change.url);}catch{deny('ATTACHMENT_UNVERIFIED',400);}
  if(!result||result.ok!==true||result.url!==change.url||result.audience!=='no_one'||typeof result.folder!=='string'||!result.folder.startsWith('/'))deny('ATTACHMENT_UNVERIFIED',400);
 }
 return true;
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
export async function writeMaterialAttachmentCandidateBatch(args={}){
 return writeCandidateBatch(args,false);
}
export async function writeMaterialOrdinaryCandidateBatch(args={}){
 return writeCandidateBatch(args,true);
}
// Only the server's disabled attachment-policy branch may use this entry.
export async function writeMaterialLegacyItemBatch(args={}){
 return writeCandidateBatch({...args,itemNumbers:true},true,true);
}
function storedAttachmentRecord(raw){
 try{
  const data=JSON.parse(raw.data);
  if(!data||typeof data!=='object'||Array.isArray(data))deny('ATTACHMENT_SNAPSHOT_INVALID',503);
  return {...data,deleted:!!raw.deleted};
 }catch{deny('ATTACHMENT_SNAPSHOT_INVALID',503);}
}
// Construction uses the same compare-and-write transaction, but a fixed,
// server-selected resource and its own explicit grant. Never accept a client scope.
export async function writeInspectionAttachmentCandidateBatch(args={}){
 const {explicitInspectionPageGrant}=await import('./material-attachment-bindings-candidate.mjs');
 let granted=false;
 try{granted=explicitInspectionPageGrant(JSON.parse(args.authority.matrixJson),args.authority.username);}catch{}
 if(!granted)deny('ATTACHMENT_FORBIDDEN',403);
 return writeCandidateBatch(args,false,false,'sxdh-inspection-control');
}
export async function writeInspectionOrdinaryCandidateBatch(args={}){
 return writeCandidateBatch(args,true,false,'sxdh-inspection-control');
}
async function writeCandidateBatch({db,snapshot,rows,authority,itemNumbers=false}={},ordinary,legacyAttachment=false,resource='sxdh-material-inspection-control'){
 if(!db||typeof db.batch!=='function'||!(snapshot instanceof Map)||!Array.isArray(rows))deny('ATTACHMENT_SNAPSHOT_INVALID',503);
 if(!authority||typeof authority.username!=='string'||!authority.username||authority.username!==authority.username.trim()||!['admin','write'].includes(authority.role)||!Number.isFinite(authority.expiresAt)||authority.expiresAt<=Date.now()||(!ordinary&&(typeof authority.matrixJson!=='string'||!authority.matrixJson))||(ordinary&&typeof authority.access!=='boolean'))deny('ATTACHMENT_FORBIDDEN',403);
 // The same D1 transaction checks the original page grant, unique active user,
 // unchanged role and unexpired signed session before each guarded row write.
 // SQLite clock is rounded conservatively by at most one second.
 const accountCondition=`(SELECT COUNT(*) FROM tasun_users WHERE ${authorityNameSQL}=?)=1
 AND EXISTS (SELECT 1 FROM tasun_users WHERE ${authorityNameSQL}=? AND enabled=1)
 AND (SELECT COUNT(*) FROM tasun_auth WHERE ${authorityNameSQL}=?)=1
 AND EXISTS (SELECT 1 FROM tasun_auth WHERE ${authorityNameSQL}=? AND LOWER(${authorityRoleSQL})=?)`;
 const expiryCondition="(CAST(strftime('%s','now') AS INTEGER)*1000+999) < ?";
 const conditions=[],authorityParams=[];
 if(!ordinary){conditions.push("EXISTS (SELECT 1 FROM tasun_store WHERE id='auth-table:permMatrix' AND json IS ?)");authorityParams.push(authority.matrixJson);}
 // Only the ordinary path may use the existing verified Cloudflare Access
 // session mapping (which does not require a local D1 account).
 if(!ordinary||!authority.access){conditions.push(accountCondition);authorityParams.push(authority.username,authority.username,authority.username,authority.username,authority.role);}
 conditions.push(expiryCondition);authorityParams.push(authority.expiresAt);
 const authorityCondition=conditions.join(' AND ');
 const statements=[],seen=new Set();
 for(const row of rows){
  if(!row||row.resourceKey!==resource||typeof row.uid!=='string'||!row.uid||seen.has(row.uid)||typeof row.data!=='string'||!Number.isFinite(row.updatedAt)||!Number.isFinite(row.rev)||![0,1].includes(row.deleted))deny('ATTACHMENT_SNAPSHOT_INVALID',503);
  seen.add(row.uid);
  const old=snapshot.get(row.uid);
  if(snapshot.has(row.uid)&&(!old||old.resourceKey!==row.resourceKey||old.uid!==row.uid))deny('ATTACHMENT_SNAPSHOT_INVALID',503);
  // Independent final payload check: ordinary writes cannot change attachment
  // content or restore a linked tombstone even if classification regresses.
  if(ordinary&&!legacyAttachment&&attachmentChanged(storedAttachmentRecord(row),old?storedAttachmentRecord(old):undefined))deny('ATTACHMENT_FORBIDDEN',403);
  // Identical timestamps alone are insufficient: compare the original JSON and deletion state.
  const condition=old
   ? 'EXISTS (SELECT 1 FROM tasun_rows WHERE resourceKey=? AND uid=? AND data IS ? AND updatedAt IS ? AND rev IS ? AND deleted IS ? AND (? > updatedAt OR (? = updatedAt AND ? >= rev)))'
   : 'NOT EXISTS (SELECT 1 FROM tasun_rows WHERE resourceKey=? AND uid=?)';
  const params=old
   ? [row.resourceKey,row.uid,old.data??null,old.updatedAt??null,old.rev??null,old.deleted??null,row.updatedAt,row.updatedAt,row.rev]
   : [row.resourceKey,row.uid];
  let itemCondition='1=1',itemParams=[];
  if(itemNumbers&&!row.deleted){
   const raw=String(storedAttachmentRecord(row)['項次']??'').trim(),number=Number(raw);
   if(!/^[1-9]\d*$/.test(raw)||!Number.isSafeInteger(number))deny('ITEM_NUMBER_INVALID',400);
   if(old&&!old.deleted&&authority.role!=='admin'&&Number(storedAttachmentRecord(old)['項次'])!==number)deny('ITEM_NUMBER_FORBIDDEN',403);
   // The SQL check and write are one statement, including conflicts from other UIDs.
   itemCondition=`NOT EXISTS (SELECT 1 FROM tasun_rows WHERE resourceKey=? AND uid<>? AND deleted=0 AND CAST(json_extract(data,'$."項次"') AS INTEGER)=?)`;
   itemParams=[row.resourceKey,row.uid,number];
  }
  statements.push(db.prepare(`
   INSERT INTO tasun_rows(resourceKey,uid,data,updatedAt,rev,deleted)
   VALUES(CASE WHEN (${condition}) AND (${authorityCondition}) AND (${itemCondition}) THEN ? ELSE NULL END,?,?,?,?,?)
   ON CONFLICT(resourceKey,uid) DO UPDATE SET
    data=excluded.data,updatedAt=excluded.updatedAt,rev=excluded.rev,deleted=excluded.deleted
  `).bind(...params,...authorityParams,...itemParams,row.resourceKey,row.uid,row.data,row.updatedAt,row.rev,row.deleted));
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

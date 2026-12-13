// Dormant server-side merge validator. All authority is supplied by reviewed server bindings.
// Snapshot validation is not an atomic commit guard. Activation additionally requires
// a reviewed concurrent-write strategy and explicit policy/provider bindings.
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

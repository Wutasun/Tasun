// Dormant A4 candidate; no production wiring or schema changes.
// Only the server's persisted snapshot may be used to construct a single-row write.
import {validateOfficialDocumentAttachmentBase} from './official-document-attachment-target-candidate.mjs';
import {explicitOfficialDocumentGrant} from './official-document-attachment-bindings-candidate.mjs';
const resource='official-documents', keys=['文號__url','文號_url','文號URL'];
const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const integer=v=>Number.isSafeInteger(v)&&v>=0;
function deny(code,status=409){throw Object.assign(new Error(code),{code,status});}
function hydrate(raw){
 if(!raw||raw.resourceKey!==resource||typeof raw.uid!=='string'||!raw.uid||typeof raw.data!=='string'||!integer(raw.rev)||!integer(raw.updatedAt)||![0,1].includes(raw.deleted))deny('OFFICIAL_ATTACHMENT_SNAPSHOT_INVALID',503);
 let data;try{data=JSON.parse(raw.data);}catch{deny('OFFICIAL_ATTACHMENT_SNAPSHOT_INVALID',503);}
 if(!record(data)||(data.uid!==undefined&&data.uid!==raw.uid))deny('OFFICIAL_ATTACHMENT_SNAPSHOT_INVALID',503);
 return {...data,uid:raw.uid,rev:raw.rev,updatedAt:raw.updatedAt,deleted:!!raw.deleted};
}
function sameRaw(a,b){return !!a&&!!b&&['resourceKey','uid','data','rev','updatedAt','deleted'].every(k=>a[k]===b[k]);}
const historyKeys=new Set(['文件處理歷程','documentStageHistory','stageHistory','監造回覆明細清單','展延歷程','extensionHistory','extensions']);
// R573/R615 readers accept explicit legacy aliases, normalized labels and
// raw link-bearing values (including JSON objects and Markdown). Protect the
// actual stored fields, not only the first visible URL, to prevent shadowing.
const compactLabel=k=>k.replace(/\\n/g,'').replace(/[\s()（）\u200b-\u200d\u2060\ufeff]/g,'').toLowerCase();
const rawAttachmentLabels=new Set(['收/發文附件','附件','文件連結','附件連結']);
const linkSuffix=/(?:__url|_url|url)$/i;
function explicitLinkField(k){
 const label=compactLabel(k);
 return label==='回覆文號超連結'||(linkSuffix.test(label)&&(/文號/.test(label)||label.replace(linkSuffix,'')==='收/發文附件'));
}
function rawLinkField(k){
 const label=compactLabel(k);
 return rawAttachmentLabels.has(label)||label==='收/發文附件名稱'||label.includes('文號')&&!linkSuffix.test(label)&&label!=='回覆文號超連結';
}
// Use the strongest of the two existing R573 readers' normalization rules.
// This is detection only: preserve the original stored bytes in the projection.
// Match the detail page R766_VISIBLE_TEXT_WHITESPACE_RE, including internal
// whitespace and zero-width characters, before testing prefixes or parsing.
const legacyWhitespace=/[\s\u00A0\u1680\u2000-\u200D\u2028\u2029\u202F\u205F\u2060\u3000\uFEFF]+/gu;
const normalizeLegacyText=v=>String(v??'').replace(legacyWhitespace,'').trim();
const legacyLinkKeys=['url','href','link','webUrl','openUrl','text','display','label','name','title','value'];
function looksLegacyUrl(value){
 const s=normalizeLegacyText(value);
 return /^(https?:\/\/|file:\/\/|ftp:\/\/|mailto:|\/|\.\/|\.\.\/|www\.)/i.test(s)||/(?:dropbox\.com|drive\.google\.com|docs\.google\.com|onedrive\.live\.com|sharepoint\.com)/i.test(s);
}
function hasLegacyUrl(v){
 if(record(v)){
  // Inspect all supported aliases, not just the selected/fallback property.
  // R573Text may itself consume an object-valued display or URL alias.
  return legacyLinkKeys.some(key=>Object.hasOwn(v,key)&&hasLegacyUrl(v[key]));
 }
 if(typeof v!=='string')return false;
 const normalized=normalizeLegacyText(v);
 if(!normalized)return false;
 if(looksLegacyUrl(normalized))return true;
 // The detail reader normalizes before parsing JSON. Also inspect the original
 // JSON for register-page compatibility and escaped Unicode whitespace.
 for(const candidate of new Set([v.trim(),normalized])){
  if(candidate[0]==='{'){
   let parsed;try{parsed=JSON.parse(candidate);}catch{continue;}
   if(record(parsed)&&hasLegacyUrl(parsed))return true;
  }
 }
 const md=normalized.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
 return md!==null&&looksLegacyUrl(md[2]);
}
function associatedDocNo(node,key){
 const label=compactLabel(key),field=label.replace(linkSuffix,'');
 const candidates=field==='收/發文附件'||rawAttachmentLabels.has(label)||label==='收/發文附件名稱'?['文號']:
  field==='回覆文號超連結'||field==='回覆文號'?['回覆文號監造','回覆文號']:[field];
 // Bind every actual matching field, including normalized legacy labels.
 const matches=Object.keys(node).filter(k=>candidates.includes(compactLabel(k))&&typeof node[k]==='string').sort();
 return JSON.stringify(matches.map(k=>[k,node[k]]));
}
// Include old aliases and serialized histories, not just the currently visible URL.
// Stable persisted IDs permit reordering, while ambiguous legacy paths fail closed.
function linkProjection(row){
 const out=new Map();
 const visit=(node,path,deleted)=>{
  if(Array.isArray(node)){
   const seen=new Set();
   node.forEach((item,index)=>{
    if(!record(item))return;
    const id=item['階段UID']||item['回覆明細UID']||item['展延紀錄UID']||item.uid||item.stageUid||item.replyUid||item.extUid;
    const tag=typeof id==='string'&&id?['uid',id]:['index',index];
    const key=JSON.stringify(tag);if(seen.has(key))deny('OFFICIAL_ATTACHMENT_TARGET_AMBIGUOUS');seen.add(key);
    visit(item,[...path,tag],deleted);
   });return;
  }
  if(!record(node))return;
  const inactive=deleted||node.deleted===true||node.deleted===1||node.deleted==='1'||node.deleted==='true';
  for(const [k,v] of Object.entries(node)){
   if(explicitLinkField(k)){
    if(v===undefined||v===null||v==='')continue;
    if(typeof v!=='string')deny('OFFICIAL_ATTACHMENT_SNAPSHOT_INVALID',503);
    out.set(JSON.stringify([...path,k]),{value:v,docNo:associatedDocNo(node,k),inactive});
   }else if(rawLinkField(k)&&hasLegacyUrl(v)){
    // A raw field containing a URL cannot be added, removed or rewritten by ordinary sync.
    out.set(JSON.stringify([...path,k]),{value:JSON.stringify(v),docNo:associatedDocNo(node,k),inactive});
   }else if(historyKeys.has(k)&&typeof v==='string'&&v.trim()){
    let parsed;try{parsed=JSON.parse(v);}catch{deny('OFFICIAL_ATTACHMENT_SNAPSHOT_INVALID',503);}
    if(!Array.isArray(parsed))deny('OFFICIAL_ATTACHMENT_SNAPSHOT_INVALID',503);
    visit(parsed,[...path,k],inactive);
   }else if(record(v)||Array.isArray(v))visit(v,[...path,k],inactive);
  }
 };
 if(row)visit(row,[],false);return out;
}
export function assertOfficialOrdinaryAttachmentUnchanged(old,next){
 const before=linkProjection(old),after=linkProjection(next);
 if(before.size!==after.size)deny('OFFICIAL_ATTACHMENT_BASE_REQUIRED');
 for(const [k,v] of before){
  const n=after.get(k);
  if(!n||n.value!==v.value||n.docNo!==v.docNo||(v.inactive&&!n.inactive))deny('OFFICIAL_ATTACHMENT_BASE_REQUIRED');
 }
}
// Separate write candidate, not a generic client-supplied merge row.
export function buildOfficialAttachmentWrite(raw,{base,nextAttachment,nextRev,nextUpdatedAt,now=Date.now()}={}){
 const row=hydrate(raw),resolved=validateOfficialDocumentAttachmentBase(row,base);
 if(typeof nextAttachment!=='string'||!nextAttachment||nextAttachment!==nextAttachment.trim()||nextAttachment===resolved.previousAttachment)deny('OFFICIAL_ATTACHMENT_UNVERIFIED',400);
 if(!integer(nextRev)||!integer(nextUpdatedAt)||nextRev<=raw.rev||nextUpdatedAt<=raw.updatedAt||nextRev>now+60000||nextUpdatedAt>now+60000)deny('OFFICIAL_ATTACHMENT_VERSION_INVALID',400);
 const data=JSON.parse(raw.data),targetRow={...data,uid:raw.uid,rev:raw.rev,updatedAt:raw.updatedAt,deleted:false};
 const target=validateOfficialDocumentAttachmentBase(targetRow,base);
 const stage=targetRow['文件處理歷程'].find(s=>s['階段UID']===base.target.stageUid);
 const changedNodes=new Set([target.node,target.mirror,stage].filter(n=>n&&n!==targetRow));
 for(const node of changedNodes){
  if((node.rev!==undefined&&(!integer(node.rev)||node.rev>=nextRev))||(node.updatedAt!==undefined&&(!integer(node.updatedAt)||node.updatedAt>=nextUpdatedAt)))deny('OFFICIAL_ATTACHMENT_VERSION_INVALID',400);
 }
 for(const node of [target.node,target.mirror].filter(Boolean))for(const key of keys)node[key]=nextAttachment;
 for(const node of changedNodes){node.rev=nextRev;node.updatedAt=nextUpdatedAt;}
 // Keep existing root metadata representation exactly as persisted.
 delete targetRow.rev;delete targetRow.updatedAt;delete targetRow.deleted;
 if(!Object.hasOwn(data,'uid'))delete targetRow.uid;
 for(const k of ['rev','updatedAt','deleted'])if(Object.hasOwn(data,k))targetRow[k]=data[k];
 return {...raw,data:JSON.stringify(targetRow),rev:nextRev,updatedAt:nextUpdatedAt};
}
const userSQL='TRIM(username, char(9,10,11,12,13,32,160,5760,8192,8193,8194,8195,8196,8197,8198,8199,8200,8201,8202,8232,8233,8239,8287,12288,65279))';
const roleSQL=userSQL.replace('username','role');
function authorityParams(authority,ordinary){
 if(!authority||typeof authority.username!=='string'||!authority.username||authority.username.trim()!==authority.username||!['admin','write'].includes(authority.role)||!integer(authority.expiresAt)||authority.expiresAt<=Date.now()||(ordinary&&typeof authority.access!=='boolean'))deny('ATTACHMENT_FORBIDDEN',403);
 const conditions=[],params=[];
 if(!ordinary){
  let granted=false;try{granted=explicitOfficialDocumentGrant(JSON.parse(authority.matrixJson),authority.username,authority.page);}catch{}
  if(!granted)deny('ATTACHMENT_FORBIDDEN',403);
  conditions.push("EXISTS (SELECT 1 FROM tasun_store WHERE id='auth-table:permMatrix' AND json IS ?)");params.push(authority.matrixJson);
 }
 if(!ordinary||!authority.access){
  conditions.push("(SELECT COUNT(*) FROM tasun_users WHERE "+userSQL+"=?)=1 AND EXISTS (SELECT 1 FROM tasun_users WHERE "+userSQL+"=? AND enabled=1) AND (SELECT COUNT(*) FROM tasun_auth WHERE "+userSQL+"=?)=1 AND EXISTS (SELECT 1 FROM tasun_auth WHERE "+userSQL+"=? AND LOWER("+roleSQL+")=?)");
  params.push(authority.username,authority.username,authority.username,authority.username,authority.role);
 }
 conditions.push("(CAST(strftime('%s','now') AS INTEGER)*1000+999) < ?");params.push(authority.expiresAt);
 return {condition:conditions.join(' AND '),params};
}
// Official-document item allocation candidate. Dedicated counter in the
// existing store; allocation and row CAS share one atomic D1 batch.
// Root item is server authority; never rewrite historical stage records.
const officialSequenceKey='tasun:sequence:official-documents';
const officialMaxItem=Number.MAX_SAFE_INTEGER;
const officialHistoryMax="COALESCE((SELECT MAX(CASE WHEN json_valid(data) THEN CAST(json_extract(data,'$.\"項次\"') AS INTEGER) ELSE 0 END) FROM tasun_rows WHERE resourceKey='official-documents'),0)";
const officialSequenceMax="COALESCE((SELECT CAST(json AS INTEGER) FROM tasun_store WHERE id='tasun:sequence:official-documents'),0)";
const officialSequenceValid="NOT EXISTS (SELECT 1 FROM tasun_store WHERE id='tasun:sequence:official-documents' AND (json IS NULL OR json='' OR json GLOB '*[^0-9]*' OR CAST(json AS INTEGER)<1 OR CAST(json AS INTEGER)>9007199254740991))";
function officialItemWrite(db,row,prior,gate,condition,args){
 if(prior){
  const data=JSON.parse(row.data),previous=JSON.parse(prior.data);
  // No item-edit operation exists on these pages. Both ordinary roles
  // preserve the exact stored item (including missing/legacy values).
  if(Object.hasOwn(previous,'項次'))data['項次']=previous['項次'];else delete data['項次'];
  const sql="INSERT INTO tasun_rows(resourceKey,uid,data,updatedAt,rev,deleted) VALUES(CASE WHEN ("+condition+") AND ("+gate.condition+") THEN ? ELSE NULL END,?,?,?,?,?) ON CONFLICT(resourceKey,uid) DO UPDATE SET data=excluded.data,updatedAt=excluded.updatedAt,rev=excluded.rev,deleted=excluded.deleted";
  return [db.prepare(sql).bind(...args,...gate.params,resource,row.uid,JSON.stringify(data),row.updatedAt,row.rev,row.deleted)];
 }
 if(row.deleted)deny('OFFICIAL_NEW_TOMBSTONE_UNCONFIRMED');
 const token=crypto.randomUUID(),now=String(Date.now()),floor="MAX(0,"+officialHistoryMax+","+officialSequenceMax+")";
 const reserve=db.prepare("INSERT INTO tasun_store(id,json,updatedAt,rev) SELECT ?,CAST("+floor+"+1 AS TEXT),?,? WHERE "+officialSequenceValid+" AND "+floor+" < ? ON CONFLICT(id) DO UPDATE SET json=excluded.json,updatedAt=excluded.updatedAt,rev=excluded.rev").bind(officialSequenceKey,now,token,officialMaxItem);
 const valid="EXISTS (SELECT 1 FROM tasun_store WHERE id=? AND rev=? AND CAST(json AS INTEGER)>"+officialHistoryMax+" AND CAST(json AS INTEGER) BETWEEN 1 AND 9007199254740991)";
 // A failed allocation, changed UID, or revoked authority triggers the
 // original NOT NULL CAS rollback, including the reserved counter.
 const insert=db.prepare("INSERT INTO tasun_rows(resourceKey,uid,data,updatedAt,rev,deleted) VALUES(CASE WHEN ("+condition+") AND ("+gate.condition+") AND ("+valid+") THEN ? ELSE NULL END,?,json_set(?,'$.\"項次\"',(SELECT json FROM tasun_store WHERE id=?)),?,?,?)").bind(...args,...gate.params,officialSequenceKey,token,resource,row.uid,row.data,officialSequenceKey,row.updatedAt,row.rev,row.deleted);
 return [reserve,insert];
}
async function guardedBatch({db,snapshot,rows,authority,ordinary,itemNumbers=false}){
 if(!db||typeof db.batch!=='function'||!(snapshot instanceof Map)||!Array.isArray(rows)||(!ordinary&&rows.length!==1))deny('OFFICIAL_ATTACHMENT_SNAPSHOT_INVALID',503);
 const gate=authorityParams(authority,ordinary),statements=[],seen=new Set();let rowCount=0;
 for(const row of rows){
  const next=hydrate(row),old=snapshot.get(row.uid);
  if(seen.has(row.uid)||snapshot.has(row.uid)&&(!old||old.uid!==row.uid))deny('OFFICIAL_ATTACHMENT_SNAPSHOT_INVALID',503);
  seen.add(row.uid);
  const prior=old?hydrate(old):null;
  if(prior&&(row.updatedAt<old.updatedAt||(row.updatedAt===old.updatedAt&&row.rev<old.rev)))continue;
  if(ordinary)assertOfficialOrdinaryAttachmentUnchanged(prior,next);
  else if(!prior||old.deleted||row.deleted||row.updatedAt<=old.updatedAt||row.rev<=old.rev)deny('OFFICIAL_ATTACHMENT_BASE_CONFLICT');
  const condition=old?'EXISTS (SELECT 1 FROM tasun_rows WHERE resourceKey=? AND uid=? AND data IS ? AND updatedAt IS ? AND rev IS ? AND deleted IS ?)':'NOT EXISTS (SELECT 1 FROM tasun_rows WHERE resourceKey=? AND uid=?)';
  const args=old?[resource,row.uid,old.data,old.updatedAt,old.rev,old.deleted]:[resource,row.uid];
  rowCount++;
  if(ordinary&&itemNumbers){statements.push(...officialItemWrite(db,row,old,gate,condition,args));continue;}
  statements.push(db.prepare("INSERT INTO tasun_rows(resourceKey,uid,data,updatedAt,rev,deleted) VALUES(CASE WHEN ("+condition+") AND ("+gate.condition+") THEN ? ELSE NULL END,?,?,?,?,?) ON CONFLICT(resourceKey,uid) DO UPDATE SET data=excluded.data,updatedAt=excluded.updatedAt,rev=excluded.rev,deleted=excluded.deleted").bind(...args,...gate.params,resource,row.uid,row.data,row.updatedAt,row.rev,row.deleted));
 }
 if(!statements.length)return {count:0};
 let result;try{result=await db.batch(statements);}catch(e){if(/NOT NULL constraint failed: tasun_rows\.resourceKey/i.test(String(e?.message||'')))deny('ATTACHMENT_CONCURRENT_WRITE');deny('ATTACHMENT_WRITE_UNAVAILABLE',503);}
 if(!Array.isArray(result)||result.length!==statements.length||result.some(x=>x?.success!==true||x?.meta?.changes!==1))deny('ATTACHMENT_WRITE_UNCONFIRMED',503);
 return {count:rowCount};
}
export async function writeOfficialOrdinaryCandidateBatch(args){return guardedBatch({...args,ordinary:true});}
// Server-only route entry: re-authorize before and after remote link verification.
// No client-supplied row content, batch, role, or account is used for the write.
export async function saveOfficialDocumentAttachmentCandidate({db,bindings,me,page,base,nextAttachment,nextRev,nextUpdatedAt,folder,name,recoveryHash,recoverySize}={}){
 if(!bindings||typeof bindings.authorize!=='function'||typeof bindings.service?.verifyDirectoryLink!=='function')deny('ATTACHMENT_DISABLED',503);
 const first=await bindings.authorize(me,page,base);if(!first)deny('ATTACHMENT_FORBIDDEN',403);
 const row=buildOfficialAttachmentWrite(first.raw,{base,nextAttachment,nextRev,nextUpdatedAt});
 let result;try{result=await bindings.service.verifyDirectoryLink({role:me.r,direction:first.direction,url:nextAttachment,folder,name,expectedContentHash:recoveryHash,expectedSize:recoverySize});}catch{deny('OFFICIAL_ATTACHMENT_UNVERIFIED',400);}
 if(result?.ok!==true||((recoveryHash!==undefined||recoverySize!==undefined)&&result.contentMatched!==true)||result.url!==nextAttachment||result.audience!=='no_one'||typeof result.folder!=='string'||!result.folder.startsWith('/'))deny('OFFICIAL_ATTACHMENT_UNVERIFIED',400);
 const second=await bindings.authorize(me,page,base);
 if(!second||first.direction!==second.direction||!sameRaw(first.raw,second.raw)||first.authority.matrixJson!==second.authority.matrixJson||first.authority.username!==second.authority.username||first.authority.role!==second.authority.role)deny('OFFICIAL_ATTACHMENT_BASE_CONFLICT');
 await guardedBatch({db,snapshot:new Map([[row.uid,first.raw]]),rows:[row],authority:second.authority,ordinary:false});
 return {ok:true,uid:row.uid,rev:row.rev,updatedAt:row.updatedAt,target:base.target,attachment:nextAttachment};
}

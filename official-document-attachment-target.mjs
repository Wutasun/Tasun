// Isolated candidate: pure target resolution, no provider, DB writes or activation.
// Never synthesize stage/reply identities from document numbers or client indexes.
const history='文件處理歷程', replies='監造回覆明細清單';
const types=new Set(['起始文件','監造回覆','統包回覆來文']);
const keys=['文號__url','文號_url','文號URL'];
const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const uid=v=>typeof v==='string'&&v.length>0&&v.length<=256&&v===v.trim()&&!/[\x00-\x1f\x7f]/.test(v);
const active=v=>record(v)&&(v.deleted===undefined||v.deleted===false||v.deleted===0);
const integer=v=>Number.isSafeInteger(v)&&v>=0;
function fail(code='OFFICIAL_ATTACHMENT_TARGET_INVALID'){throw Object.assign(new Error(code),{code});}
function list(v){if(!Array.isArray(v)||!v.every(record))fail();return v;}
function one(items,key,value){const matches=items.filter(x=>x[key]===value);if(matches.length!==1||!active(matches[0]))fail();return matches[0];}
function link(node){const values=keys.map(k=>node[k]??'');if(values.some(v=>typeof v!=='string'||v!==v.trim()))fail();const nonempty=[...new Set(values.filter(Boolean))];if(nonempty.length>1)fail('OFFICIAL_ATTACHMENT_ALIAS_CONFLICT');return nonempty[0]||'';}
export function resolveOfficialDocumentAttachment(row,target){
 if(!active(row)||!record(target)||!uid(target.rowUid)||row.uid!==target.rowUid||!integer(row.rev)||!integer(row.updatedAt)||!uid(target.stageUid)||!types.has(target.stageType)||target.field!=='文號')fail();
 const stages=list(row[history]),stage=one(stages,'階段UID',target.stageUid);
 if(stage['階段類型']!==target.stageType)fail();
 let node=stage,mirror=null;
 if(target.stageType==='起始文件'){
  if(target.replyUid||stages.filter(s=>active(s)&&s['階段類型']==='起始文件').length!==1||row['文號']!==stage['文號'])fail();
  node=row;mirror=stage;
 }else if(target.stageType==='監造回覆'){
  if(!uid(target.replyUid))fail();
  node=one(list(stage[replies]),'回覆明細UID',target.replyUid);
 }else if(target.replyUid)fail();
 if(typeof node['文號']!=='string'||!node['文號'].trim()||node['文號']!==target.docNo)fail();
 const previousAttachment=link(node);
 if(mirror&&link(mirror)&&link(mirror)!==previousAttachment)fail('OFFICIAL_ATTACHMENT_ALIAS_CONFLICT');
 return {node,mirror,previousAttachment};
}
export function validateOfficialDocumentAttachmentBase(row,base){
 if(!record(base)||!integer(base.rev)||!integer(base.updatedAt)||row?.rev!==base.rev||row?.updatedAt!==base.updatedAt)fail('OFFICIAL_ATTACHMENT_BASE_CONFLICT');
 const resolved=resolveOfficialDocumentAttachment(row,base.target);
 if(typeof base.previousAttachment!=='string'||resolved.previousAttachment!==base.previousAttachment)fail('OFFICIAL_ATTACHMENT_BASE_CONFLICT');
 return resolved;
}

// Direction is an explicit persisted choice, never inferred from a stage type,
// a document number, a root row's direction for a follow-up, or a request path.
export function resolveOfficialDocumentDirection(row,target){
 const resolved=resolveOfficialDocumentAttachment(row,target);
 const stage=one(list(row[history]),'階段UID',target.stageUid);
 const value=target.stageType==='起始文件'?row['收/發文']:stage['收/發文'];
 if(!['收文','發文'].includes(value))fail('OFFICIAL_ATTACHMENT_DIRECTION_REQUIRED');
 const mirror=target.stageType==='起始文件'?stage:resolved.node;
 if(mirror&&mirror!==row&&mirror['收/發文']!==undefined&&mirror['收/發文']!==null&&mirror['收/發文']!==''&&mirror['收/發文']!==value)fail('OFFICIAL_ATTACHMENT_DIRECTION_CONFLICT');
 if(target.direction!==undefined&&target.direction!==value)fail('OFFICIAL_ATTACHMENT_DIRECTION_CONFLICT');
 return value;
}

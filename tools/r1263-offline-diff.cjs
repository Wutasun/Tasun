'use strict';
// A2 offline-only characterization tool. No transport, storage, logging or CLI.
// Exact R1263 guard and projection helper extracted from fixed main
// 9a460cefb00a013e460e4057bf647a774bc5b6d6.
// No summary URL exemption: countersOnly=true. Bidirectional attachment guard
// is conservative and not identical to the one-way production merge classifier.
function rOfficialDuplicateReplayAttachmentSafe(before,after,diagnostic){
 const record=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
 const deny=code=>{throw new Error(code);};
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
function assertOfficialOrdinaryAttachmentUnchanged(old,next){
 const before=linkProjection(old),after=linkProjection(next);
 if(before.size!==after.size)deny('OFFICIAL_ATTACHMENT_BASE_REQUIRED');
 for(const [k,v] of before){
  const n=after.get(k);
  if(!n||n.value!==v.value||n.docNo!==v.docNo||(v.inactive&&!n.inactive))deny('OFFICIAL_ATTACHMENT_BASE_REQUIRED');
 }
}

 if(diagnostic){try{const a=linkProjection(before),b=linkProjection(after);for(const [k,v] of a){const n=b.get(k);if(!n)diagnostic.removed++;else{if(n.value!==v.value)diagnostic.changed++;if(n.docNo!==v.docNo)diagnostic.documentBindingChanged++;if(v.inactive!==n.inactive)diagnostic.activityChanged++;}}for(const k of b.keys())if(!a.has(k))diagnostic.added++;}catch(e){if(e.message==='OFFICIAL_ATTACHMENT_TARGET_AMBIGUOUS')diagnostic.ambiguous++;else diagnostic.invalid++;}return false;}
 try{assertOfficialOrdinaryAttachmentUnchanged(before,after);return true;}catch(_e){return false;}
}
function rOfficialSyncComputedProjectionEqual(local,remote,hasMutation,countersOnly=false,legacyBlankNote=false){
 if(hasMutation||!Array.isArray(local)||!Array.isArray(remote)||!local.length||local.length!==remote.length)return false;
 try{
  const map=new Map(remote.map(r=>[r.uid,r]));
  if(map.size!==remote.length||remote.some(r=>typeof r.uid!=="string"||!r.uid)||new Set(local.map(r=>r.uid)).size!==local.length)return false;
  const names=new Set(["現行處理文號__url","現行處理文號_url","現行處理文號URL"]);
  const rootDays=new Set(["距今日天數(監造)","距今日數(展延)","展延距今日天數","展延距今天數"]);
  const stageDays=new Set(["展延距今日天數","展延距今天數","統包需回覆距今天數","處理期限距今天數(監造)"]);
  const field=k=>k.replace(/\\n/g,"").replace(/[\s　]/g,"");
  const equal=(a,b,path,summaryProven)=>{
   if(a===b)return true;
   if(a===null||b===null||typeof a!=="object"||typeof b!=="object"||Array.isArray(a)!==Array.isArray(b))return false;
   if(Array.isArray(a))return a.length===b.length&&a.every((v,i)=>equal(v,b[i],path.concat("*"),summaryProven));
   for(const k of new Set([...Object.keys(a),...Object.keys(b)])){
    const f=field(k),parent=path.join("/");
    const derived=(parent===""&&rootDays.has(f))||(parent==="文件處理歷程/*"&&stageDays.has(f))||(parent==="文件處理歷程/*/監造回覆明細清單/*"&&f==="統包需回覆距今天數")||(parent==="展延歷程/*"&&(f==="是否逾期"||f==="監造審查天數"));
    if(derived||(parent===""&&summaryProven&&names.has(k)))continue;
    // r706CanonicalBase fills a missing root note with an empty string.
    if(legacyBlankNote&&parent===""&&k==="備註"&&Object.hasOwn(a,k)&&a[k]===""&&!Object.hasOwn(b,k))continue;
    if(!Object.hasOwn(a,k)||!Object.hasOwn(b,k)||!equal(a[k],b[k],path.concat(k),summaryProven))return false;
   }return true;
  };
  return local.every(row=>{
   const raw=map.get(row.uid);if(!raw)return false;
   let summaryProven=false;
   // Only an explicit link on the selected persisted source record proves a
   // derived root URL. A root fallback, manual override, conflicting aliases
   // or any change to the source record cannot qualify.
   if(!countersOnly&&[...names].some(k=>row[k]!==raw[k])&&Array.isArray(raw["展延歷程"])&&
      !["現行處理文號__manual","現行處理文號__manual_url"].some(k=>row[k]||raw[k])){
    const source=r701CurrentProcessingDocSource(raw,raw["展延歷程"]);
    if(source?.record&&raw["展延歷程"].includes(source.record)&&["統包申請文號","統包實際再送文號","監造回覆文號"].includes(source.field)&&
       source.value===raw["現行處理文號"]&&source.value===row["現行處理文號"]&&source.record[source.field]===source.value&&typeof source.url==="string"&&source.url){
     const aliases=[source.field+"__url",source.field+"_url",source.field+"URL"].map(k=>source.record[k]).filter(v=>v!==undefined&&v!==null&&v!=="");
     summaryProven=aliases.length>0&&aliases.every(v=>v===source.url)&&[...names].every(k=>row[k]===source.url);
    }
   }
   return equal(row,raw,[],summaryProven);
  });
 }catch(_e){return false;}
}
const historyKeys=['文件處理歷程','documentStageHistory','stageHistory','監造回覆明細清單','展延歷程','extensionHistory','extensions','__tasunDuplicateResolutionV1'];
function stable(v){
 if(Array.isArray(v))return '['+v.map(stable).join(',')+']';
 if(v!==null&&typeof v==='object')return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}';
 return JSON.stringify(v);
}
function compareOffline(local,cloud,options={}){
 const out={status:'OBSERVATION_ONLY',invalid:false,authorizesSync:false,completeUidCoverage:false,localTotal:0,cloudTotal:0,matched:0,localOnly:0,cloudOnly:0,exact:0,counterOnly:0,attachmentGuardDifference:0,versionDifference:0,identityDifference:0,deletedDifference:0,historyDifference:0,otherDifference:0,attachmentTypes:{added:0,removed:0,changed:0,documentBindingChanged:0,activityChanged:0,ambiguous:0,invalid:0}};
 try{
  const index=rows=>{
   if(!Array.isArray(rows)||rows.length>5000)throw Error('invalid');
   const map=new Map();
   for(const r of rows){
    if(!r||typeof r!=='object'||Array.isArray(r)||typeof r.uid!=='string'||!r.uid.trim()||map.has(r.uid)||![r.rev,r.updatedAt].every(v=>Number.isSafeInteger(v)&&v>0))throw Error('invalid');
    map.set(r.uid,r);
   }
   return map;
  };
  const l=index(local),c=index(cloud);out.localTotal=l.size;out.cloudTotal=c.size;
  if(options.hasMutation!==undefined&&options.hasMutation!==false){out.status='HOLD_MUTATION';return out;}
  for(const [uid,a] of l){
   if(!c.has(uid)){out.localOnly++;continue;}
   const b=c.get(uid);out.matched++;
   const same=stable(a)===stable(b);
   const attachment=!rOfficialDuplicateReplayAttachmentSafe(b,a)||!rOfficialDuplicateReplayAttachmentSafe(a,b);
   const version=a.rev!==b.rev||a.updatedAt!==b.updatedAt;
   const identity=stable(a.文號)!==stable(b.文號)||stable(a.pk)!==stable(b.pk)||stable(a.項次)!==stable(b.項次);
   const deleted=stable(a.deleted)!==stable(b.deleted);
   const history=historyKeys.some(k=>stable(a[k])!==stable(b[k]));
   if(attachment){out.attachmentGuardDifference++;rOfficialDuplicateReplayAttachmentSafe(a,b,out.attachmentTypes);}
   if(version)out.versionDifference++;
   if(identity)out.identityDifference++;
   if(deleted)out.deletedDifference++;
   if(history)out.historyDifference++;
   if(same&&!attachment)out.exact++;
   else if(!attachment&&!version&&!identity&&!deleted&&rOfficialSyncComputedProjectionEqual([a],[b],false,true,false))out.counterOnly++;
   else if(!attachment)out.otherDifference++;
  }
  for(const uid of c.keys())if(!l.has(uid))out.cloudOnly++;
  out.completeUidCoverage=out.localOnly===0&&out.cloudOnly===0;
  return out;
 }catch(_){return {status:'INVALID_INPUT',invalid:true,authorizesSync:false,completeUidCoverage:false};}
}
module.exports={compareOffline};

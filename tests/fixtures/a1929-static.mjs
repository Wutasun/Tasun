// A19-29 offline-only instrumented derivative; never deploy/import in Worker.
// Generated from immutable frontend SHA 945bdab52ccc1615e0852ebcf5134eda25c875b0, git blob e0a2cfcca93e2aae66effb27038d39fac1fa1e01; do not edit.
// Isolated diagnostic replay. No DOM, network, real browser storage, or D1 access.
export const sourceSha="945bdab52ccc1615e0852ebcf5134eda25c875b0",sourceBlob="e0a2cfcca93e2aae66effb27038d39fac1fa1e01";
const a197NativeDate=Date,a197NativeMath=Math;
function a197Environment(epoch){
 if(!Number.isSafeInteger(epoch))throw Error("CLOCK");
 let generated=0,unsupported=0;const offset=8*3600000;
 const parse=s=>{s=String(s);if(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(s))return a197NativeDate.parse(s+"+08:00");if(/^\d{4}-\d{2}-\d{2}$/.test(s)||/(?:Z|[+-]\d{2}:?\d{2})$/i.test(s))return a197NativeDate.parse(s);const v=a197NativeDate.parse(s);if(Number.isFinite(v))unsupported++;return NaN;};
 const Clock=class extends a197NativeDate{constructor(...a){if(!a.length)super(epoch);else if(a.length===1)super(typeof a[0]==="string"?parse(a[0]):a[0]);else super(a197NativeDate.UTC(...a)-offset);}
 static now(){return epoch;}static parse(v){return parse(v);}static UTC(...a){return a197NativeDate.UTC(...a);}
 getFullYear(){return new a197NativeDate(this.getTime()+offset).getUTCFullYear();}getMonth(){return new a197NativeDate(this.getTime()+offset).getUTCMonth();}getDate(){return new a197NativeDate(this.getTime()+offset).getUTCDate();}getDay(){return new a197NativeDate(this.getTime()+offset).getUTCDay();}getTimezoneOffset(){return -480;}}
 const storage=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k),get length(){return m.size},key:i=>[...m.keys()][i]??null,clear:()=>m.clear()};};
 const math=Object.create(a197NativeMath);Object.defineProperty(math,"random",{value:()=>{generated++;return 0.123456789;}});
 return {Date:Clock,Math:math,window:{__TASUN_PAGE_CONFIG__:{CLOUD_API_BASE:"https://tasun-worker-staging.wutasun.workers.dev"}},location:{hostname:"tasun-auth-roster-preview.tasun-g3-pr104-preview.pages.dev"},localStorage:storage(),sessionStorage:storage(),crypto:{randomUUID:()=>"a197-isolated-"+(++generated)},stats:()=>({generated,unsupported})};
}
function a197Validate(input){
 if(!Array.isArray(input)||input.length!==8)throw Error("INPUT_SCOPE");
 const todo=[{value:input,depth:0}];let count=0;
 while(todo.length){const {value,depth}=todo.pop();if(++count>100000||depth>18)throw Error("INPUT_LIMIT");if(value&&typeof value==="object")for(const k of Object.keys(value)){if(["__proto__","constructor","prototype"].includes(k))throw Error("INPUT_KEY");todo.push({value:value[k],depth:depth+1});}}
}

function replay(input,epoch=a197NativeDate.now()){
a197Validate(input);const a197Env=a197Environment(epoch);const {Date,Math,window,location,localStorage,sessionStorage,crypto}=a197Env;
const PAGE_KEY="xidong-official-doc-detail";
const RESOURCE_KEY="official-documents";
const DB_NAME="tasun_official_documents_idb_v1";
const TABLE_ID="officialDocumentTable";
const DEFAULT_API_BASE="https://tasun-worker.wutasun.workers.dev";
const CANONICAL_API_BASE=norm(window.__TASUN_PAGE_CONFIG__&&window.__TASUN_PAGE_CONFIG__.CLOUD_API_BASE||DEFAULT_API_BASE).replace(/\/+$/g,"");
const COLUMNS=["項次", "收/發文", "文號", "主旨", "文號整體最新狀況", "審查權責", "文件類別", "來文/發文日期", "收文日期", "收文編號", "來文單位", "受文單位", "文件編號", "文件名稱", "版本", "系統", "收/發文附件", "是否需回覆", "承辦人", "處理期限(日)\n(監造)", "到期日期\n(監造)", "距今日天數\n(監造)", "回覆文號\n(監造)", "發文日期\n(監造)", "處理情形", "是否展延", "展延次數", "現行處理文號", "現行處理期限", "最新展延狀態", "統包下次應送日", "距今日數\n(展延)", "展延管理"];
const LEGACY_FIELD_MAP={
  "收/發文文件": "收/發文附件",
  "收/發文附件名稱": "收/發文附件",
  "處理期限": "處理期限(日)\n(監造)",
  "處理期限\n(監造)": "處理期限(日)\n(監造)",
  "處理期限 (監造)": "處理期限(日)\n(監造)",
  "處理期限(監造)": "處理期限(日)\n(監造)",
  "處理期限(日)(監造)": "處理期限(日)\n(監造)",
  "處理期限(日)(監造)": "處理期限(日)\n(監造)",
  "處理期限(日)\\n(監造)": "處理期限(日)\n(監造)",
  "處理期限（日） (監造)": "處理期限(日)\n(監造)",
  "處理期限（日）(監造)": "處理期限(日)\n(監造)",
  "到期日期": "到期日期\n(監造)",
  "到期日期 (監造)": "到期日期\n(監造)",
  "到期日期(監造)": "到期日期\n(監造)",
  "到期日期\\n(監造)": "到期日期\n(監造)",
  "期限日期": "距今日天數\n(監造)",
  "期限日期\n(監造)": "距今日天數\n(監造)",
  "逾期天數": "距今日天數\n(監造)",
  "距今日天數": "距今日天數\n(監造)",
  "距今日天數 (監造)": "距今日天數\n(監造)",
  "距今日天數(監造)": "距今日天數\n(監造)",
  "距今日天數\\n(監造)": "距今日天數\n(監造)",
  "回覆文號": "回覆文號\n(監造)",
  "回覆文號 (監造)": "回覆文號\n(監造)",
  "回覆文號(監造)": "回覆文號\n(監造)",
  "回覆日期": "發文日期\n(監造)",
  "回覆日期 (監造)": "發文日期\n(監造)",
  "回覆日期(監造)": "發文日期\n(監造)",
  "發文日期 (監造)": "發文日期\n(監造)",
  "發文日期(監造)": "發文日期\n(監造)",
  "展延距今日天數": "展延距今日\n天數",
  "展延距今日 天數": "展延距今日\n天數",
  "展延距今日\\n天數": "展延距今日\n天數",
  "展延實際提交文號": "展延實際提送文號",
  "展延實際提送 文號": "展延實際提送文號",
  "展延提送文號": "展延實際提送文號",
  "展延實際提送日期": "展延實際提送日",
  "展延實際提交日": "展延實際提送日",
  "展延實際提交日期": "展延實際提送日",
  "展延提送日": "展延實際提送日",
  "展延提送狀態": "展延提送狀態"
};
let unsaved=false;
function norm(v){return v===undefined||v===null?"":String(v).trim();}
function safeJson(v,f){try{return JSON.parse(v);}catch(_){return f;}}
function today(){const d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");}
function uuid(){try{return crypto.randomUUID();}catch(_){return "uid_"+Date.now().toString(36)+"_"+Math.random().toString(36).slice(2,10);}}
const R766_VISIBLE_TEXT_WHITESPACE_RE=/[\s\u00A0\u1680\u2000-\u200D\u2028\u2029\u202F\u205F\u2060\u3000\uFEFF]+/gu;
function r766StripVisibleTextWhitespace(v){return String(v===undefined||v===null?"":v).replace(R766_VISIBLE_TEXT_WHITESPACE_RE,"").trim();}
function normalizeText(v){return r766StripVisibleTextWhitespace(v);}
function r772TimeMs(value,fallback=0){
  if(typeof value==="number"&&Number.isFinite(value)&&value>0)return Math.trunc(value);
  const s=norm(value);if(!s)return Number(fallback)||0;
  if(/^\d+(?:\.\d+)?$/.test(s)){let n=Number(s);if(Number.isFinite(n)){if(n>0&&n<100000000000)n*=1000;return Math.trunc(n);}}
  const parsed=Date.parse(s);return Number.isFinite(parsed)?parsed:(Number(fallback)||0);
}
function r774Boolean(value){
  if(value===true||value===1)return true;if(value===false||value===0||value===null||value===undefined)return false;
  const s=norm(value).toLowerCase();if(!s||s==="0"||s==="false"||s==="no"||s==="n"||s==="否"||s==="未刪除")return false;
  if(s==="1"||s==="true"||s==="yes"||s==="y"||s==="是"||s==="已刪除")return true;
  return false;
}
function r774HashText(value){let h=2166136261;const text=String(value||"");for(let i=0;i<text.length;i++){h^=text.charCodeAt(i);h=Math.imul(h,16777619);}return (h>>>0).toString(16).padStart(8,"0");}
function r774StableUidForRow(row){const doc=normalizeText(row&&row["文號"]||"").toLowerCase();return doc?"official-doc-"+r774HashText(doc):uuid();}
function r772StableRowSignature(row){
  const skip=new Set(["項次","pk","tableId","dbName","resourceKey"]),src=row&&typeof row==="object"?row:{};
  const normalizeValue=(value,depth)=>{if(depth<=0)return "[depth]";if(value===null||value===undefined)return "";if(Array.isArray(value))return value.map(v=>normalizeValue(v,depth-1));if(typeof value==="object"){const out={};Object.keys(value).sort().forEach(k=>{if(!skip.has(k))out[k]=normalizeValue(value[k],depth-1);});return out;}return typeof value==="string"?normalizeText(value):value;};
  try{return JSON.stringify(normalizeValue(src,7));}catch(_e){return String(src&&src.uid||"");}
}
function r772ChooseIncoming(oldRow,newRow){
  if(!oldRow)return true;
  const nt=r772TimeMs(newRow&&newRow.updatedAt,0),ot=r772TimeMs(oldRow&&oldRow.updatedAt,0);if(nt!==ot)return nt>ot;
  const nr=Number(newRow&&newRow.rev||0),or=Number(oldRow&&oldRow.rev||0);if(nr!==or)return nr>or;
  const nd=r774Boolean(newRow&&newRow.deleted),od=r774Boolean(oldRow&&oldRow.deleted);if(nd!==od)return nd;
  const nu=norm(newRow&&newRow.uid||newRow&&newRow.pk),ou=norm(oldRow&&oldRow.uid||oldRow&&oldRow.pk);if(nu!==ou)return nu.localeCompare(ou,"en",{numeric:true,sensitivity:"base"})>0;
  return r772StableRowSignature(newRow).localeCompare(r772StableRowSignature(oldRow),"en",{numeric:true,sensitivity:"variant"})>0;
}
function migrateLegacyRowFields(row){
  const out={...(row||{})};
  Object.keys(LEGACY_FIELD_MAP).forEach(oldKey=>{
    const newKey=LEGACY_FIELD_MAP[oldKey];
    if(newKey && (out[newKey]===undefined || !norm(out[newKey])) && norm(out[oldKey])) out[newKey]=out[oldKey];
  });
  ["回覆日期","回覆日期 (監造)","回覆日期(監造)","回覆日期\n(監造)"].forEach(key=>{if(Object.prototype.hasOwnProperty.call(out,key))delete out[key];});
  return out;
}
function normalizeRowText(row){const out=migrateLegacyRowFields(row||{}); COLUMNS.forEach(k=>{if(typeof out[k]==="string") out[k]=normalizeText(out[k]);}); return out;}
function getApiBase(){window.__TASUN_OFFICIAL_DOCS_R774_CANONICAL_API_BASE__=CANONICAL_API_BASE;return CANONICAL_API_BASE;}
const R1092_LOCAL_MUTATION_KEY="tasun_official_documents_local_mutation_r1089_v1";
function r1092ReadLocalMutation(){if(window.__TASUN_DETAIL_UNSTORED_MUTATION__)return window.__TASUN_DETAIL_UNSTORED_MUTATION__;for(const store of [sessionStorage,localStorage]){try{const raw=store.getItem(R1092_LOCAL_MUTATION_KEY)||"",m=safeJson(raw,null);if(m&&m.resourceKey===RESOURCE_KEY)return m;}catch(_e){}}return null;}
const R696_EXTENSION_HISTORY_KEY="展延歷程";
const R697_MAIN_FIELD_LINK_KEY="主表欄位連結";
function r696Date(v){const s=norm(v);if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return null;const p=s.split("-").map(Number),d=new Date(p[0],p[1]-1,p[2]);return isNaN(d)?null:d;}
function r696DayDiff(from,to){const a=r696Date(from),b=r696Date(to);return a&&b?Math.round((b-a)/86400000):null;}
function r696ReviewDays(rec){const start=norm(rec["監造收件日期"]),end=norm(rec["監造回覆日期"])||today();const d=r696DayDiff(start,end);return d===null?"":String(Math.max(0,d)+1);}
function r696NextSubmitDate(rec){return norm(rec["統包下次應送日"]||rec["核准展延至"]||rec["申請展延至"]);}
function r696DistanceText(rec){const actual=norm(rec["統包實際再送日期"]||rec["統包實際再送文號"]);if(actual)return"已提送";const due=r696NextSubmitDate(rec);if(!due)return"";const d=r696DayDiff(today(),due);if(d===null)return"";return d>0?"剩餘"+d+"日":d===0?"今日到期":"逾期"+Math.abs(d)+"日";}
function r696OverdueText(rec){const actual=norm(rec["統包實際再送日期"]||rec["統包實際再送文號"]);const due=r696NextSubmitDate(rec);if(!due)return"";if(actual){const d=r696DayDiff(due,norm(rec["統包實際再送日期"]));return d!==null&&d>0?"逾期"+d+"日":"期限內提送";}const d=r696DayDiff(today(),due);return d!==null&&d<0?"逾期"+Math.abs(d)+"日":"未逾期";}
function r700IsFollowupExtensionRecord(rec){return !!norm(rec&& (rec["前次監造回覆文號"]||rec["再展延來源回覆文號"]||rec["followupSourceReplyDocNo"]||rec["sourceReplyDocNo"]));}
function r697MainRequestValues(row){row=row||{};return{requestDate:norm(row["來文/發文日期"]||row["收文日期"]),requestDocNo:norm(row["文號"]),requestedUntil:norm(row["展延日期"])};}
function r697ReadMainFieldLink(rec){let raw=rec&&rec[R697_MAIN_FIELD_LINK_KEY];if(typeof raw==="string")raw=safeJson(raw,{});if(!raw||typeof raw!=="object"||Array.isArray(raw))raw={};return{requestDate:raw.requestDate===true,requestDocNo:raw.requestDocNo===true,requestedUntil:raw.requestedUntil===true};}
function r697WriteMainFieldLink(rec,link){if(rec)rec[R697_MAIN_FIELD_LINK_KEY]={requestDate:!!(link&&link.requestDate),requestDocNo:!!(link&&link.requestDocNo),requestedUntil:!!(link&&link.requestedUntil)};return rec;}
function r697LinkFirstExtensionFromMain(row,list){const first=(Array.isArray(list)?list:[]).find(r=>r&&!r.deleted);if(!row||!first)return false;if(r700IsFollowupExtensionRecord(first))return false;const main=r697MainRequestValues(row),link=r697ReadMainFieldLink(first);const pairs=[['requestDate','統包申請日期'],['requestDocNo','統包申請文號'],['requestedUntil','申請展延至']];pairs.forEach(([flag,field])=>{const mv=norm(main[flag]),rv=norm(first[field]);if(link[flag]||!rv||(mv&&rv===mv)){if(mv)first[field]=mv;link[flag]=true;}});r697WriteMainFieldLink(first,link);return true;}
function r697ExtensionEvidence(row,list){
  if(Array.isArray(list)&&list.length)return true;
  const manual=norm(row&&row["是否展延__manual"]);
  if(/^(是|有|需展延|展延)/.test(manual))return true;
  const s=[row&&row["文件類別"],row&&row["處理情形"],row&&row["主旨"],row&&row["展延日期"],row&&row["展延實際提送文號"],row&&row["展延實際提送日"]].map(norm).join(" ");
  return /展延/.test(s);
}
function r701CurrentProcessingDocSource(row,list){
  const active=(Array.isArray(list)?list:[]).filter(r=>r&&!r.deleted);
  const pairs=[
    ["統包實際再送文號",["統包實際再送文號__url","統包實際再送文號_url","統包實際再送文號URL","展延實際提送文號__url","展延實際提送文號_url","展延實際提送文號URL"]],
    ["監造回覆文號",["監造回覆文號__url","監造回覆文號_url","監造回覆文號URL","回覆文號\n(監造)__url","回覆文號 (監造)__url","回覆文號URL","回覆文號超連結"]],
    ["統包申請文號",["統包申請文號__url","統包申請文號_url","統包申請文號URL","文號__url","文號_url","文號URL","收/發文附件__url"]]
  ];
  for(let i=active.length-1;i>=0;i--){
    const rec=active[i]||{};
    for(const [field,keys] of pairs){
      const value=norm(rec[field]);if(!value)continue;
      let url="";for(const k of keys){url=norm(rec[k]||row&&row[k]);if(url)break;}
      return{record:rec,index:i,field,value,url:url?(typeof r573NormalizeOpenUrl==="function"?(r573NormalizeOpenUrl(url)||url):url):""};
    }
  }
  const value=norm(row&&row["現行處理文號__manual"]||row&&row["現行處理文號"]);
  const url=norm(row&&row["現行處理文號__manual_url"]||row&&row["現行處理文號__url"]||row&&row["現行處理文號_url"]||row&&row["現行處理文號URL"]);
  return{record:null,index:-1,field:"現行處理文號",value,url};
}
function r697CurrentProcessingDocNo(row,list){return r701CurrentProcessingDocSource(row,list).value||"";}
function r697CurrentProcessingDocUrl(row,list){return r701CurrentProcessingDocSource(row,list).url||"";}
function r697OverallDocStatus(row,list,latest,latestStatus){
  if(norm(row&&row["是否需回覆"])==="否")return "結案";
  const active=Array.isArray(list)?list:[];
  if(active.length){const parts=["第"+active.length+"次展延",norm(latestStatus)||"待審查"],distance=latest?r696DistanceText(latest):"";if(distance&&distance!=="已提送"&&!parts.includes(distance))parts.push(distance);return parts.join("｜");}
  if(r697ExtensionEvidence(row,active))return"展延資料待建立";
  const reply=norm(row&&row["回覆文號\n(監造)"]||row&&row["發文日期\n(監造)"]||row&&row["回覆文號 (監造)"]);if(reply)return"已回覆";
  const handling=norm(row&&row["處理情形"]);if(/結案|已回覆|已發文/.test(handling))return handling;
  const days=norm(row&&row["距今日天數\n(監造)"]);if(days)return"待監造回覆｜"+days;return handling||"待處理";
}
function r696NormalizeExtensionRecord(raw,idx){const r={...(raw||{})};const aliases={
  "展延紀錄UID":["uid","extUid","id"],"展延次數":["seq","extensionNo"],"統包申請日期":["requestDate"],"統包申請文號":["requestDocNo"],"申請展延至":["requestedUntil"],"申請展延日數":["requestedDays"],"監造收件日期":["supervisorReceivedDate"],"監造審查狀態":["supervisorStatus","status"],"監造審查意見":["supervisorOpinion"],"監造回覆文號":["supervisorReplyDocNo"],"監造回覆日期":["supervisorReplyDate"],"前次監造回覆文號":["followupSourceReplyDocNo","sourceReplyDocNo","再展延來源回覆文號"],"前次監造回覆日期":["followupSourceReplyDate","sourceReplyDate"],"核定結果":["decisionResult"],"核准展延至":["approvedUntil"],"統包下次應送日":["contractorNextSubmitDate"],"統包實際再送日期":["actualSubmitDate"],"統包實際再送文號":["actualSubmitDocNo"],"備註":["note"]};
  Object.keys(aliases).forEach(k=>{if(!norm(r[k])){for(const a of aliases[k]){if(norm(r[a])){r[k]=r[a];break;}}}});
  r["展延紀錄UID"]=norm(r["展延紀錄UID"])||uuid();r["展延次數"]=Number(r["展延次數"]||idx+1)||idx+1;r["監造審查天數"]=r696ReviewDays(r);r["是否逾期"]=r696OverdueText(r);r.deleted=!!r.deleted;r.updatedAt=r772TimeMs(r.updatedAt,Date.now());r.rev=Number(r.rev||r.updatedAt||Date.now());if(r[R697_MAIN_FIELD_LINK_KEY])r697WriteMainFieldLink(r,r697ReadMainFieldLink(r));return r;
}
function r696ExtensionHistory(row,mutate=true){let src=row&&row[R696_EXTENSION_HISTORY_KEY];if(typeof src==="string")src=safeJson(src,[]);if(!Array.isArray(src))src=Array.isArray(row&&row.extensionHistory)?row.extensionHistory:(Array.isArray(row&&row.extensions)?row.extensions:[]);const hadStoredHistory=Array.isArray(src)&&src.length>0;let list=src.map(r696NormalizeExtensionRecord);
  const hasLegacy=norm(row&&row["展延日期"]||"")||norm(row&&row["展延實際提送文號"]||"")||norm(row&&row["展延實際提送日"]||"")||norm(row&&row["展延提送狀態"]||"");
  let r862ResolutionRaw=row&&row["__tasunDuplicateResolutionV1"];if(typeof r862ResolutionRaw==="string")try{r862ResolutionRaw=JSON.parse(r862ResolutionRaw);}catch(_e){r862ResolutionRaw=[];}const r862LegacyDocKey=typeof r777DocKey==="function"?r777DocKey(row&&row["展延實際提送文號"]||""):"",r862BlocksLegacyExtensionMigration=Array.isArray(r862ResolutionRaw)&&r862ResolutionRaw.some(raw=>{const entry=typeof r859NormalizeResolutionEntry==="function"?r859NormalizeResolutionEntry(raw):raw,loc=entry&&entry.locator||{};return !!entry&&(loc.kind==="extension"||loc.kind==="legacy"||(r862LegacyDocKey&&entry.docKey===r862LegacyDocKey));});
  if(!hadStoredHistory&&!list.some(r=>!r.deleted)&&hasLegacy&&!r862BlocksLegacyExtensionMigration){const main=r697MainRequestValues(row);list.push(r696NormalizeExtensionRecord({"展延次數":1,"統包申請日期":main.requestDate,"統包申請文號":main.requestDocNo,"申請展延至":main.requestedUntil,"統包下次應送日":main.requestedUntil,"統包實際再送文號":row["展延實際提送文號"]||"","統包實際再送日期":row["展延實際提送日"]||"","監造審查狀態":/已提送/.test(norm(row["展延提送狀態"]))?"已結案":"待審查",[R697_MAIN_FIELD_LINK_KEY]:{requestDate:true,requestDocNo:true,requestedUntil:true},"備註":"由舊版單次展延欄位自動轉入並連結主表"},0));}
  list=list.map(r696NormalizeExtensionRecord).sort((a,b)=>Number(a["展延次數"]||0)-Number(b["展延次數"]||0)||r772TimeMs(a.updatedAt,0)-r772TimeMs(b.updatedAt,0));let seq=0;list.forEach(r=>{if(!r.deleted)r["展延次數"]=++seq;});r697LinkFirstExtensionFromMain(row,list.filter(r=>!r.deleted));if(mutate&&row)row[R696_EXTENSION_HISTORY_KEY]=list;return list;
}
function r696ActiveExtensions(row){return r696ExtensionHistory(row,true).filter(r=>!r.deleted);}
function r696ApplyExtensionSummary(row){
  const list=r696ActiveExtensions(row),latest=list[list.length-1]||null,hasHistory=list.length>0,hasExtension=r697ExtensionEvidence(row,list);const approved=list.filter(r=>norm(r["核准展延至"])).slice(-1)[0];const currentDeadline=norm(approved&&approved["核准展延至"])||norm(row["到期日期\n(監造)"]);const next=latest?r696NextSubmitDate(latest):"";let status="";if(latest){status=norm(latest["監造審查狀態"])||"待審查";if(norm(latest["統包實際再送日期"]||latest["統包實際再送文號"]))status="已提送";else if(/^逾期/.test(r696DistanceText(latest)))status="逾期未送";}
  const currentDoc=r697CurrentProcessingDocNo(row,list),currentUrl=r697CurrentProcessingDocUrl(row,list),manualFlag=norm(row["是否展延__manual"]);
  row["是否展延"]=manualFlag||(hasExtension?"是":"否");row["展延次數"]=hasHistory?String(list.length)+"次":"0次";row["現行處理文號"]=hasExtension?currentDoc:"";row["現行處理文號__url"]=hasExtension?currentUrl:"";row["現行處理文號_url"]=hasExtension?currentUrl:"";row["現行處理文號URL"]=hasExtension?currentUrl:"";row["現行處理期限"]=hasExtension?currentDeadline:"";row["最新展延狀態"]=hasHistory?status:"";row["統包下次應送日"]=latest?next:"";row["距今日數\n(展延)"]=latest?r696DistanceText(latest):"";row["展延管理"]=hasExtension?(hasHistory?"歷程（"+list.length+"）":"新增展延"):"";row["文號整體最新狀況"]=r697OverallDocStatus(row,list,latest,status);
  const r862ProjectedSubmitDoc=latest?norm(latest["統包實際再送文號"]):"",r862ProjectedSubmitKey=typeof r777DocKey==="function"?r777DocKey(r862ProjectedSubmitDoc):"",r862EmbeddedResolvedKeys=new Set((typeof r859RowResolutionEntries==="function"?r859RowResolutionEntries(row):[]).map(entry=>entry&&entry.docKey).filter(Boolean)),r862SubmitResolved=!!(r862ProjectedSubmitKey&&r862EmbeddedResolvedKeys.has(r862ProjectedSubmitKey));
  row["展延日期"]=latest?norm(latest["申請展延至"]):"";row["展延距今日\n天數"]=row["距今日數\n(展延)"];row["展延實際提送文號"]=r862SubmitResolved?"":r862ProjectedSubmitDoc;row["展延實際提送日"]=r862SubmitResolved?"":(latest?norm(latest["統包實際再送日期"]):"");row["展延提送狀態"]=r862SubmitResolved?"":(latest?(norm(latest["統包實際再送日期"]||latest["統包實際再送文號"])?"已提送":"未提送"):"");return row;
}
function ensureRow(row){row=normalizeRowText(row||{}); r696ExtensionHistory(row,true); const now=Date.now(); if(!row.uid) row.uid=r774StableUidForRow(row); row.pk=row.uid; row.tableId=TABLE_ID; row.dbName=DB_NAME; row.resourceKey=RESOURCE_KEY; row.updatedAt=r772TimeMs(row.updatedAt,now); if(row.createdAt)row.createdAt=r772TimeMs(row.createdAt,row.updatedAt); row.rev=Number(row.rev||row.updatedAt||now);if(!Number.isFinite(row.rev))row.rev=row.updatedAt; row.deleted=r774Boolean(row.deleted); COLUMNS.forEach(k=>{if(row[k]===undefined||row[k]===null) row[k]="";}); return computeRow(row);}
function r829PrimaryFieldBlank(value){return String(value===undefined||value===null?"":value).replace(/[\s\u00A0\u3000\u200B-\u200D\uFEFF]+/g,"").replace(/[\-－—–_]+/g,"")==="";}
function r829AuditBlankPrimaryRows(input,reason,alreadyNormalized=false){const list=Array.isArray(input)?input:[],base=Date.now();let changed=0;const uids=[];const out=list.map((raw,index)=>{const row=alreadyNormalized?raw:ensureRow({...raw});if(row.deleted||!r829PrimaryFieldBlank(row["文號"])||!r829PrimaryFieldBlank(row["主旨"]))return row;const oldUpdated=Number(row.updatedAt||0)||0,oldRev=Number(row.rev||0)||0,stamp=Math.max(base+index,oldUpdated+1,oldRev+1);row.deleted=true;row.updatedAt=stamp;row.rev=Math.max(oldRev+1,stamp);row.pk=row.uid;changed++;uids.push(row.uid);return row;});window.__TASUN_R829_BLANK_PRIMARY_ROW_AUDIT__={reason:String(reason||"audit"),checked:list.length,tombstoned:changed,uids:uids.slice(0,100),at:Date.now()};return{rows:out,changed,uids};}
function dateNum(s){s=norm(s); if(!s) return 0; const t=Date.parse(s+"T00:00:00"); return isNaN(t)?0:t;}
const R815_CALENDAR_DAY_MS=86400000;
function r815CalendarDayOrdinal(value){
  const text=norm(value),match=text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);if(!match)return null;
  const y=Number(match[1]),m=Number(match[2]),d=Number(match[3]),stamp=Date.UTC(y,m-1,d),check=new Date(stamp);
  if(check.getUTCFullYear()!==y||check.getUTCMonth()!==m-1||check.getUTCDate()!==d)return null;
  return Math.trunc(stamp/R815_CALENDAR_DAY_MS);
}
function r815DateMinusTodayPlusOne(dateText,todayText){const target=r815CalendarDayOrdinal(dateText),current=r815CalendarDayOrdinal(todayText||today());return target===null||current===null?null:target-current+1;}
function r815InclusiveDistanceText(dateText,closed){if(closed)return"已結案";const value=r815DateMinusTodayPlusOne(dateText);if(value===null)return"";return value>=0?"剩"+value+"天":"逾期"+Math.abs(value)+"天";}
function parseDayCountR595(v){const st=normalizeText(v); if(!st) return NaN; const m=st.match(/-?\d+/); return m?Number(m[0]):NaN;}
function formatDateR595(ms){const d=new Date(ms); if(isNaN(d.getTime())) return ""; const y=d.getFullYear(); const mo=String(d.getMonth()+1).padStart(2,"0"); const day=String(d.getDate()).padStart(2,"0"); return y+"-"+mo+"-"+day;}
function addInclusiveSupervisorDaysR679(dateText,days){
  const base=dateNum(dateText);
  const n=Math.trunc(Number(days));
  if(!base||!Number.isFinite(n)||n<1) return "";
  return formatDateR595(base+(n-1)*86400000);
}
function dueDistanceTextR595(dueDate){
  return r815InclusiveDistanceText(dueDate,false);
}
function supervisorDaysFromDueDateR679(dueDate){
  return dueDistanceTextR595(dueDate);
}
function r633NormalizeDateText(v){
  let s=normalizeText(v);
  if(!s) return "";
  s=s.replace(/[年月.\/]/g,"-").replace(/日/g,"").replace(/\s+/g,"").replace(/-+/g,"-").replace(/^-|-$/g,"");
  return s;
}
function r633LooksLikeDateText(v){
  const s=r633NormalizeDateText(v);
  if(!s) return false;
  if(dateNum(s)) return true;
  return /^\d{2,4}-\d{1,2}-\d{1,2}$/.test(s);
}
function r633ReplyDateValue(row){
  const replyKey="發文日期\n(監造)";
  const v=r615GetFieldValue(row,replyKey,["發文日期 (監造)","發文日期(監造)","回覆日期\n(監造)","回覆日期 (監造)","回覆日期(監造)","回覆日期","回覆日"]);
  if(v) row[replyKey]=v;
  return v;
}
function hasReplyDateR633(row){
  const v=r633ReplyDateValue(row);
  return r633LooksLikeDateText(v);
}
function r615CompactFieldLabel(name){
  return normalizeText(String(name||"").replace(/\\n/g," ").replace(/\n/g," ").replace(/[　\s]+/g," ").trim()).replace(/[\s()（）]/g,"").toLowerCase();
}
function r615FieldCandidates(canonical,aliases){
  const list=[canonical,String(canonical||"").replace(/\n/g," "),String(canonical||"").replace(/\n/g,""),String(canonical||"").replace(/ /g,"")];
  (aliases||[]).forEach(function(k){list.push(k);list.push(String(k||"").replace(/\n/g," "));list.push(String(k||"").replace(/\\n/g," "));});
  const seen=new Set();
  return list.filter(function(k){k=String(k||""); if(!k||seen.has(k)) return false; seen.add(k); return true;});
}
function r615GetFieldValue(row,canonical,aliases){
  row=row||{};
  const candidates=r615FieldCandidates(canonical,aliases);
  for(const k of candidates){if(Object.prototype.hasOwnProperty.call(row,k)&&norm(row[k])) return normalizeText(row[k]);}
  const compactTargets=new Set(candidates.map(r615CompactFieldLabel));
  for(const k of Object.keys(row)){if(compactTargets.has(r615CompactFieldLabel(k))&&norm(row[k])) return normalizeText(row[k]);}
  return "";
}
function computeRow(row){
  row=row||{};
  const limitKey="處理期限(日)\n(監造)";
  const dueKey="到期日期\n(監造)";
  const daysKey="距今日天數\n(監造)";
  const issueDate=r615GetFieldValue(row,"來文/發文日期",["來文／發文日期","來文日期","發文日期","來文/發文 日期","來文發文日期"]);
  if(issueDate) row["來文/發文日期"]=issueDate;
  const receiveDate=r615GetFieldValue(row,"收文日期",["收文 日期","收文日期 ","收文日"]);
  if(receiveDate) row["收文日期"]=receiveDate;
  const limitValue=r615GetFieldValue(row,limitKey,["處理期限(日)(監造)","處理期限(日)(監造)","處理期限(日)\\n(監造)","處理期限\n(監造)","處理期限 (監造)","處理期限(監造)","處理期限","處理期限（日） (監造)","處理期限（日）(監造)"]);
  if(limitValue) row[limitKey]=limitValue;
  const existingDue=r615GetFieldValue(row,dueKey,["到期日期 (監造)","到期日期(監造)","到期日期\\n(監造)","到期日期"]);
  const limitDays=parseDayCountR595(limitValue);
  if(issueDate && Number.isFinite(limitDays) && limitDays>=1) row[dueKey]=addInclusiveSupervisorDaysR679(issueDate,limitDays);
  else row[dueKey]=existingDue||"";
  row[daysKey]=hasReplyDateR633(row)?"已回覆":(row[dueKey]?supervisorDaysFromDueDateR679(row[dueKey]):"");
  r696ApplyExtensionSummary(row);
  window.__TASUN_OFFICIAL_DOCS_R615_DUE_CANONICAL_SYNC_OK__=true;
  window.__TASUN_OFFICIAL_DOCS_R815_DUE_DATE_ISSUE_DATE_INCLUSIVE_FORMULA_OK__=true;
  window.__TASUN_OFFICIAL_DOCS_R815_DISTANCE_DAYS_DATE_MINUS_TODAY_PLUS_ONE_OK__=true;
  return row;
}
function r773CompareRowsDeterministic(a,b){
  const da=norm(a&&a["來文/發文日期"]||a&&a["收文日期"]),db=norm(b&&b["來文/發文日期"]||b&&b["收文日期"]);
  if(da!==db)return db.localeCompare(da);
  const ua=r772TimeMs(a&&a.updatedAt,0),ub=r772TimeMs(b&&b.updatedAt,0);if(ua!==ub)return ub-ua;
  const ra=Number(a&&a.rev||0),rb=Number(b&&b.rev||0);if(ra!==rb)return rb-ra;
  const na=normalizeText(a&&a["文號"]||""),nb=normalizeText(b&&b["文號"]||"");
  const docOrder=na.localeCompare(nb,"zh-Hant",{numeric:true,sensitivity:"base"});if(docOrder)return docOrder;
  const uidOrder=norm(a&&a.uid||a&&a.pk).localeCompare(norm(b&&b.uid||b&&b.pk),"en",{numeric:true,sensitivity:"base"});if(uidOrder)return uidOrder;
  return r772StableRowSignature(a).localeCompare(r772StableRowSignature(b),"en",{numeric:true,sensitivity:"variant"});
}
function logicalKey(row){
  // R618/R772：正式主鍵仍為文號；空白才 fallback uid，並由穩定決勝規則消除同版次輸入順序差異。
  const doc=normalizeText(row&&row["文號"]);
  if(doc) return "doc::"+doc.toLowerCase();
  return "uid::"+norm(row&&row.uid||row&&row.pk);
}
function r858TimeMs(v){if(typeof v==="number"&&Number.isFinite(v))return v;const n=Number(v);if(Number.isFinite(n)&&n>0)return n;const d=Date.parse(String(v||""));return Number.isFinite(d)?d:0;}
function r858FreshnessCompare(a,b){const at=r858TimeMs(a&&a.updatedAt),bt=r858TimeMs(b&&b.updatedAt);if(at!==bt)return at-bt;const ar=Number(a&&a.rev||0),br=Number(b&&b.rev||0);if(ar!==br)return ar-br;return 0;}
function r858MigrateLegacyClearedPrimaryDocNo(list){
  const input=Array.isArray(list)?list.slice():[],groups=new Map(),replace=new Map(),drop=new Set(),migrated=[];
  input.forEach((row,index)=>{if(!row||typeof row!=="object")return;const uid=normalizeText(row.uid||row.pk||"");if(!uid)return;const subject=normalizeText(row["主旨"]||"");const key=uid+"|"+subject;if(!groups.has(key))groups.set(key,[]);groups.get(key).push({row,index,docNo:normalizeText(row["文號"]||"")});});
  groups.forEach(items=>{
    const blanks=items.filter(x=>!x.docNo),docs=items.filter(x=>!!x.docNo);if(!blanks.length||!docs.length)return;
    const bestBlank=blanks.reduce((a,b)=>r858FreshnessCompare(b.row,a.row)>0?b:a),bestDoc=docs.reduce((a,b)=>r858FreshnessCompare(b.row,a.row)>0?b:a);
    if(!normalizeText(bestBlank.row["主旨"]||"")||normalizeText(bestBlank.row["主旨"]||"")!==normalizeText(bestDoc.row["主旨"]||"")||r858FreshnessCompare(bestBlank.row,bestDoc.row)<0)return;
    const fixed={...bestBlank.row},stamp=Math.max(r858TimeMs(bestBlank.row.updatedAt),r858TimeMs(bestDoc.row.updatedAt))+1;
    fixed["文號"]=bestDoc.docNo;fixed.deleted=true;fixed.updatedAt=stamp;fixed.rev=Math.max(Number(bestBlank.row.rev||0),Number(bestDoc.row.rev||0))+1;
    if(!fixed.uid&&bestDoc.row.uid)fixed.uid=bestDoc.row.uid;if(!fixed.pk&&(bestBlank.row.pk||bestDoc.row.pk))fixed.pk=bestBlank.row.pk||bestDoc.row.pk;
    replace.set(bestBlank.index,fixed);
    items.forEach(item=>{if(item.index!==bestBlank.index&&r858FreshnessCompare(bestBlank.row,item.row)>=0)drop.add(item.index);});
    migrated.push({uid:normalizeText(fixed.uid||fixed.pk),docNo:bestDoc.docNo,subject:normalizeText(fixed["主旨"]||""),updatedAt:stamp});
  });
  const out=[];input.forEach((row,index)=>{if(drop.has(index))return;out.push(replace.get(index)||row);});
  window.__TASUN_R858_LEGACY_CLEARED_DOCNO_TOMBSTONE_MIGRATION__={migrated:migrated.length,rows:migrated.slice(0,24),at:Date.now()};
  return out;
}
function dedupe(list,alreadyNormalized=false){
  const source=Array.isArray(list)?list:[],prepared=alreadyNormalized?source:source.map(row=>ensureRow(row)),map=new Map(),normalized=r858MigrateLegacyClearedPrimaryDocNo(prepared);
  normalized.forEach(r=>{const key=logicalKey(r),old=map.get(key);if(r772ChooseIncoming(old,r))map.set(key,r);});
  // Display sequence is computed by r1046DetailMotherRowSeq; sorting must not mutate persisted item numbers.
  return Array.from(map.values()).sort(r773CompareRowsDeterministic);
}
function r792RecordSyncDiagnostic(stage,detail){
  const list=Array.isArray(window.__TASUN_OFFICIAL_DOCS_R792_SYNC_DIAGNOSTICS__)?window.__TASUN_OFFICIAL_DOCS_R792_SYNC_DIAGNOSTICS__:[];list.push({stage:String(stage||""),at:Date.now(),...(detail&&typeof detail==="object"?detail:{detail:String(detail||"")})});while(list.length>24)list.shift();window.__TASUN_OFFICIAL_DOCS_R792_SYNC_DIAGNOSTICS__=list;return list[list.length-1];
}
function r792NormalizeGenericValue(value,key,depth=8){
  if(depth<=0)return value;if(value===null||value===undefined)return value;if(typeof value==="string")return R766_SKIP_TEXT_KEY_RE.test(String(key||""))?value.trim():normalizeText(value);
  if(Array.isArray(value))return value.map(item=>r792NormalizeGenericValue(item,key,depth-1));if(typeof value!=="object")return value;
  const out={};Object.keys(value).forEach(k=>out[k]=r792NormalizeGenericValue(value[k],k,depth-1));return out;
}
function r792PrepareSyncRows(input,reason,resourceKey=RESOURCE_KEY,options={}){
  const key=normalizeText(resourceKey||RESOURCE_KEY),list=Array.isArray(input)?input:[],opts=options&&typeof options==="object"?options:{},cloudRemote=opts.cloudRemote===true;let out=[],whitespaceChangedRows=0;
  if(key===RESOURCE_KEY){
    const a29This=reason==="r865-before-delta-merge-stable-v4-1";if(a29This)a29Batch("prepare-input",list);
    out=list.map(item=>{a29InEnsure=a29This;try{return ensureRow({...item});}finally{a29InEnsure=false;}});if(a29This)a29Batch("ensureRow",out);
    out.forEach(item=>{if(r766NormalizeLoadedRowWhitespace(item,true))whitespaceChangedRows++;});if(a29This)a29Batch("r766NormalizeLoadedRowWhitespace",out);
    const r829Audit=r829AuditBlankPrimaryRows(out,"detail-sync-"+String(reason||"prepare"),true);
    if(a29This)a29Batch("r829AuditBlankPrimaryRows",r829Audit.rows);out=dedupe(r829Audit.rows,true);if(a29This)a29Batch("dedupe",out);
    if(typeof r859ApplyDuplicateResolutionJournal==="function"&&!cloudRemote&&!window.__TASUN_R860_DETAIL_FINAL_PREPARE_ACTIVE__){window.__TASUN_R860_DETAIL_FINAL_PREPARE_ACTIVE__=true;try{out=r859ApplyDuplicateResolutionJournal(out,"r864-detail-local-union-merge-prepare",list.concat(out));}finally{window.__TASUN_R860_DETAIL_FINAL_PREPARE_ACTIVE__=false;}}
    if(a29This)a29Batch("r859ApplyDuplicateResolutionJournal",out);
  }else{
    const map=new Map();list.forEach(raw=>{if(!raw||typeof raw!=="object")return;const item=r792NormalizeGenericValue({...raw},"",8),uid=norm(item.uid||item.pk);if(!uid)return;item.uid=uid;item.pk=uid;item.resourceKey=key;item.updatedAt=r772TimeMs(item.updatedAt,Date.now());item.rev=Number(item.rev||item.updatedAt||Date.now());if(!Number.isFinite(item.rev))item.rev=item.updatedAt;item.deleted=r774Boolean(item.deleted);const old=map.get(uid);if(r772ChooseIncoming(old,item))map.set(uid,item);});out=Array.from(map.values()).sort((a,b)=>norm(a.uid).localeCompare(norm(b.uid),"en",{numeric:true,sensitivity:"base"}));
  }
  const diag={reason:String(reason||""),resourceKey:key,total:out.length,active:out.filter(item=>!r774Boolean(item.deleted)).length,digest:key===RESOURCE_KEY&&typeof r774DatasetDigest==="function"?r774DatasetDigest(out):"",cloudRemote,journalProjected:key===RESOURCE_KEY&&!cloudRemote,at:Date.now()};
  window.__TASUN_OFFICIAL_DOCS_R792_LAST_PREPARED_SYNC__=diag;
  if(key===RESOURCE_KEY&&/before-merge|upload|merge-resource/i.test(String(reason||""))){window.__TASUN_OFFICIAL_DOCS_R828_WHITESPACE_CLEAN_BEFORE_CLOUD__={checked:true,changedRows:whitespaceChangedRows,total:out.length,reason:String(reason||""),at:Date.now()};}
  if(reason==="r865-before-delta-merge-stable-v4-1")a29Batch("prepare-return",out);
  return out;
}
function r865PureWorkerRowClone(raw){return raw&&typeof raw==="object"?raw:null;/* R1006: worker readback verifier is read-only; do not deep-copy the full generation row-by-row. */}
function r865PureWorkerLogicalKey(row){const doc=normalizeText(row&&row["文號"]||"");if(doc)return"doc::"+doc.toLowerCase();const uid=norm(row&&row.uid||row&&row.pk||"");if(uid)return"uid::"+uid;return"anon::"+r774HashText(JSON.stringify(row||{}));}
function r865PureWorkerIncomingWins(old,row){if(!old)return true;const ou=r772TimeMs(old&&old.updatedAt,0),nu=r772TimeMs(row&&row.updatedAt,0);if(nu!==ou)return nu>ou;const or=Number(old&&old.rev||0),nr=Number(row&&row.rev||0);if(nr!==or)return nr>or;const os=String(old&&old.uid||old&&old.pk||""),ns=String(row&&row.uid||row&&row.pk||"");return ns.localeCompare(os,"en",{numeric:true,sensitivity:"base"})>=0;}
function r865PureWorkerRows(input,reason){const src=Array.isArray(input)?input:[],map=new Map();src.forEach(raw=>{const row=r865PureWorkerRowClone(raw);if(!row)return;const key=r865PureWorkerLogicalKey(row),old=map.get(key);if(r865PureWorkerIncomingWins(old,row))map.set(key,row);});const out=Array.from(map.values());window.__TASUN_R865_DETAIL_RAW_WORKER_AUTHORITY__={reason:String(reason||""),rawRows:src.length,pureRows:out.length,ensureRow:false,computeRow:false,audit:false,journal:false,at:Date.now()};return out;}
function r865ComparableBusinessSignature(row){const walk=(value,depth,isRoot)=>{if(depth<=0)return"[depth]";if(value===null||value===undefined)return undefined;if(typeof value==="string"){const v=normalizeText(value);return v===""?undefined:v;}if(Array.isArray(value)){const arr=value.map(v=>walk(v,depth-1,false)).filter(v=>v!==undefined);return arr.length?arr:undefined;}if(typeof value==="object"){const out={};Object.keys(value).sort().forEach(k=>{if(R836_SEMANTIC_METADATA_KEYS.has(k)||(isRoot&&k==="deleted"))return;const v=walk(value[k],depth-1,false);if(v!==undefined)out[k]=v;});return Object.keys(out).length?out:undefined;}return value;};try{return JSON.stringify(walk(row&&typeof row==="object"?row:{},10,true)||{});}catch(_e){return r836BusinessRowSignature(row);}}
let r774LifecycleBound=false,r774LifecycleTimer=0,r774LifecycleLastAt=0,r774BroadcastChannel=null,r792SyncRunSequence=0,r792ActiveSyncRunId=0;
function r774ActiveCount(list){return (Array.isArray(list)?list:[]).filter(r=>r&&!r774Boolean(r.deleted)).length;}
function r774DatasetDigest(list){const parts=dedupe(Array.isArray(list)?list:[]).map(r=>[logicalKey(r),r774Boolean(r.deleted)?"1":"0",r772TimeMs(r.updatedAt,0),Number(r.rev||0),norm(r.uid||r.pk),r772StableRowSignature(r)].join("~")).sort();let h=2166136261;const text=parts.join("||");for(let i=0;i<text.length;i++){h^=text.charCodeAt(i);h=Math.imul(h,16777619);}return (h>>>0).toString(16).padStart(8,"0")+":"+parts.length;}
function r793UidOwnerMap(list){const map=new Map();r865PureWorkerRows(Array.isArray(list)?list:[],"uid-owner-map").forEach(r=>{const uid=norm(r&&r.uid||r&&r.pk),key=r865PureWorkerLogicalKey(r);if(uid&&!map.has(uid))map.set(uid,key);});return map;}
function r793StableUidForLogicalKey(key,suffix){const base="official-doc-r793-"+r774HashText(String(key||""));return suffix?base+"-"+suffix:base;}
function r793EnsureUidLogicalKeyUniqueness(remoteRows,input,reason){
  const remoteOwners=r793UidOwnerMap(remoteRows),used=new Map(),source=dedupe(Array.isArray(input)?input:[]),out=[];let changed=0;
  source.forEach(raw=>{let r=ensureRow({...raw}),key=logicalKey(r),uid=norm(r.uid||r.pk),owner=uid?remoteOwners.get(uid):"",duplicateOwner=uid?used.get(uid):"";if(!uid||(owner&&owner!==key)||(duplicateOwner&&duplicateOwner!==key)){let next=r793StableUidForLogicalKey(key),n=1;while((remoteOwners.has(next)&&remoteOwners.get(next)!==key)||(used.has(next)&&used.get(next)!==key))next=r793StableUidForLogicalKey(key,String(++n));r.uid=next;r.pk=next;const now=Date.now();r.updatedAt=Math.max(r772TimeMs(r.updatedAt,0),now);r.rev=Math.max(Number(r.rev||0)+1,r.updatedAt);uid=next;changed++;}used.set(uid,key);out.push(ensureRow(r));});
  const normalized=dedupe(out);window.__TASUN_OFFICIAL_DOCS_R793_UID_AUTHORITY__={reason:String(reason||""),changed,total:normalized.length,active:r774ActiveCount(normalized),at:Date.now()};if(changed)r792RecordSyncDiagnostic("uid-logicalkey-rekey",window.__TASUN_OFFICIAL_DOCS_R793_UID_AUTHORITY__);return normalized;
}
const R836_SEMANTIC_METADATA_KEYS=new Set(["項次","pk","tableId","dbName","resourceKey","uid","rev","updatedAt","createdAt"]);
function r836BusinessRowSignature(row){
  const src=row&&typeof row==="object"?row:{};
  const walk=(value,depth,isRoot)=>{if(depth<=0)return"[depth]";if(value===null||value===undefined)return"";if(Array.isArray(value))return value.map(v=>walk(v,depth-1,false));if(typeof value==="object"){const out={};Object.keys(value).sort().forEach(k=>{if(R836_SEMANTIC_METADATA_KEYS.has(k))return;if(isRoot&&k==="deleted")return;out[k]=walk(value[k],depth-1,false);});return out;}return typeof value==="string"?normalizeText(value):value;};
  try{return JSON.stringify(walk(src,10,true));}catch(_e){return String(logicalKey(src)||"");}
}
function r835MetadataEquivalent(actual,expected){return norm(actual&&actual.uid||actual&&actual.pk)===norm(expected&&expected.uid||expected&&expected.pk)&&r772TimeMs(actual&&actual.updatedAt,0)===r772TimeMs(expected&&expected.updatedAt,0)&&Number(actual&&actual.rev||0)===Number(expected&&expected.rev||0);}
function rOfficialMutationScope(m){
 const register=m?.pageKey==="xidong-official-doc-register"&&m.reason==="r1063-application-committed";
 if(!m||m.phase!==undefined||m.resourceKey!==RESOURCE_KEY||(!register&&(m.pageKey!==PAGE_KEY||m.reason!=="detail-save-local"))||
    ![m.at,register?m.at:m.mutationRevision].every(n=>Number.isSafeInteger(n)&&n>0)||!Number.isSafeInteger(m.rows)||m.rows<0)return null;
 const ids=[m.uid,m.pk,m.rowUid].filter(x=>x!==undefined&&x!=="");
 if(ids.some(x=>typeof x!=="string"||!x.trim()||x!==x.trim()||x!==ids[0]))return null;
 const scope=ids.length?"row":"dataset";
 if(register&&(!ids.length||typeof m.docNo!=="string"||!m.docNo.trim()))return null;
 if(m.scope!==undefined&&m.scope!==scope)return null;
 return {scope,uid:ids[0]||""};
}
function rOfficialPendingStop(){
 throw Object.assign(new Error("OFFICIAL_PENDING_UNCONFIRMED"),{code:"OFFICIAL_PENDING_UNCONFIRMED"});
}
function rOfficialMutationSnapshot(){
 if(window.__TASUN_DETAIL_UNSTORED_MUTATION__)rOfficialPendingStop();
 const copies=[sessionStorage,localStorage].map(store=>store.getItem(R1092_LOCAL_MUTATION_KEY)).filter(x=>x!==null);
 if(!copies.length)return "";
 if(copies.some(x=>x!==copies[0])||!rOfficialMutationScope(safeJson(copies[0],null)))rOfficialPendingStop();
 return copies[0];
}
function rOfficialSyncSubsetJournalHold(){
 try{for(const store of [localStorage,sessionStorage]){for(let i=0;i<store.length;i++){const key=store.key(i);if(typeof key==="string"&&(key.startsWith("tasun:official-documents:attachment-journal:v1:")||key===R859_DUPLICATE_JOURNAL_KEY))return true;}}return false;}catch(_e){return true;}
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
function rOfficialRecoveryStable(value){
 const walk=v=>Array.isArray(v)?v.map(walk):v&&typeof v==="object"?Object.fromEntries(Object.keys(v).sort().map(k=>[k,walk(v[k])])):v;
 return JSON.stringify(walk(value));
}
const rOfficialPreparedDeltaRows=new WeakSet();
function rOfficialExactDeltaRows(input){
 if(!Array.isArray(input))throw Error("OFFICIAL_DELTA_INVALID");
 const uids=new Set(),keys=new Set();
 for(const row of input){
  if(!row||typeof row!=="object"||Array.isArray(row)||typeof row.uid!=="string"||!row.uid||uids.has(row.uid))throw Error("OFFICIAL_DELTA_UID_AMBIGUOUS");
  const key=r865PureWorkerLogicalKey(row);
  if(keys.has(key))throw Error("OFFICIAL_DELTA_LOGICAL_AMBIGUOUS");
  uids.add(row.uid);keys.add(key);
 }
 return JSON.parse(JSON.stringify(input));
}
function rOfficialBlockedFieldProfile(row,raw,knownFields){
 const allowed=new Set(knownFields),fields=[],unknown={count:0};
 const a=row||{},b=raw||{};
 for(const k of new Set([...Object.keys(a),...Object.keys(b)])){
  if(r865ComparableBusinessSignature({[k]:a[k]})===r865ComparableBusinessSignature({[k]:b[k]}))continue;
  if(allowed.has(k)){if(fields.length<64)fields.push(k);}else unknown.count++;
 }
 return {fields:fields.sort(),unlistedChangedFields:unknown.count,metadataEqual:!!raw&&r835MetadataEquivalent(raw,row),itemEqual:!!raw&&row["項次"]===raw["項次"],rawPresent:!!raw};
}
function rOfficialBlockedStagingProfile(prepared,gm,hasMutation){
 try{
  if(!/^(?:[a-z0-9-]+\.)?tasun-g3-pr104-preview\.pages\.dev$/i.test(location.hostname)||getApiBase()!=="https://tasun-worker-staging.wutasun.workers.dev")return null;
  const base=[...COLUMNS,...R706_BASE_FIELDS,...R706_SUPERVISOR_FIELDS,...R706_CONTRACTOR_FIELDS,"文件處理歷程","展延歷程","監造回覆明細清單","documentStageHistory","stageHistory","extensionHistory","extensions","__tasunDuplicateResolutionV1","現行處理文號__manual","現行處理文號__manual_url","距今日天數(監造)","距今日數(展延)","展延距今日天數","到期日期(監造)","處理期限(日)(監造)","文件編號 (來文)","文件名稱 (來文)","來/發文日期","收文日期(監造)","附件","文件連結","附件連結"];
  const known=[...base,...base.flatMap(k=>[k+"__url",k+"_url",k+"URL"])];
  return {hasMutation:!!hasMutation,preparedCount:prepared.length,profiles:prepared.slice(0,8).map(row=>rOfficialBlockedFieldProfile(row,gm.get(r865PureWorkerLogicalKey(row)),known))};
 }catch(_e){return null;}
}
function rOfficialClassifyTransportPair(row,raw,hasMutation){
 if(!raw)return "missing";
 if(row.uid!==raw.uid||r865PureWorkerLogicalKey(row)!==r865PureWorkerLogicalKey(raw))return "identity";
 if(rOfficialSyncComputedProjectionEqual([row],[raw],hasMutation))return "projection";
 if(!rOfficialDuplicateReplayAttachmentSafe(raw,row))return "attachment";
 return "business";
}
function rOfficialReadOnlyProjectionAuthority(plan,candidate,localIntent,remote,raw,emptyLocalProven=false){
 const reject=reason=>{r792RecordSyncDiagnostic("r865-read-only-projection-rejected",{reason,scalarOnly:true,mergeCount:0});return null;};
 try{
  const r=plan?.reasons;
  if(!r||!r.projection||r.content!==r.projection||plan.rows.length||plan.mergeCount||plan.deltaCount||r.missing||r.deleted||r.attachment||r.identity)return reject("plan-not-projection-only");
  if(unsaved||rOfficialMutationSnapshot()||rOfficialSyncSubsetJournalHold())return reject("local-mutation-or-journal");
  const baseline=rOfficialExactDeltaRows(raw),actual=rOfficialExactDeltaRows(remote);
  if(!baseline.length||baseline.length!==actual.length)return reject("raw-coverage");
  const byUid=new Map(baseline.map(row=>[row.uid,row]));
  if(!actual.every(row=>rOfficialRecoveryStable(row)===rOfficialRecoveryStable(byUid.get(row.uid))))return reject("raw-generation-mismatch");
  if(!rOfficialSyncComputedProjectionEqual(rOfficialExactDeltaRows(candidate),baseline,false))return reject("candidate-mismatch");
  const intent=rOfficialExactDeltaRows(localIntent);
  // Empty input is admissible only when the controller captured no local rows
  // before preparation. Never infer emptiness from a rendered row count.
  if(intent.length===0){if(emptyLocalProven!==true)return reject("empty-local-unproven");}
  else if(!rOfficialSyncComputedProjectionEqual(intent,baseline,false))return reject("local-intent-mismatch");
  return baseline;
 }catch(_e){return reject("invalid-or-ambiguous-input");}
}
function r837BuildMergePlan(expected,remote,reason){
  const exp=rOfficialExactDeltaRows(Array.isArray(expected)?expected:[]),got=r865PureWorkerRows(Array.isArray(remote)?remote:[],"merge-plan-remote"),gm=new Map(got.map(r=>[r865PureWorkerLogicalKey(r),r])),delta=[],reasons={missing:0,deleted:0,content:0,metadata:0,metadataAdopted:0,projection:0,attachment:0,identity:0};
  exp.forEach(r=>{const key=logicalKey(r),x=gm.get(key);if(!x){delta.push(r);reasons.missing++;return;}if(r.uid!==x.uid){reasons.identity++;return;}if(r774Boolean(x.deleted)!==r774Boolean(r.deleted)){delta.push(r);reasons.deleted++;return;}if(r865ComparableBusinessSignature(x)!==r865ComparableBusinessSignature(r)){delta.push(r);reasons.content++;return;}if(!r835MetadataEquivalent(x,r)){reasons.metadata++;reasons.metadataAdopted++;}});
  const hasMutation=!!r1092ReadLocalMutation()||unsaved;
  const prepared=rOfficialExactDeltaRows(delta.filter(row=>{const kind=rOfficialClassifyTransportPair(row,gm.get(r865PureWorkerLogicalKey(row)),hasMutation);if(kind==="projection"||kind==="attachment"||kind==="identity"){reasons[kind]++;return false;}return true;})),mergeRows=prepared,confirmationOnly=false;
  // Do not send a partial batch while another delta still needs proof. In
  // particular, a projection-only classification is not a sync receipt.
  if(reasons.attachment||reasons.identity||(reasons.projection&&prepared.length)){r792RecordSyncDiagnostic("official-delta-scope-blocked",{expectedTotal:exp.length,remoteTotal:got.length,reasons:{...reasons},mergeCount:0,scalarOnly:true,fieldProfile:rOfficialBlockedStagingProfile(prepared,gm,hasMutation)});throw Object.assign(new Error("OFFICIAL_ATTACHMENT_BASE_REQUIRED:DELTA_SCOPE_UNCONFIRMED"),{status:409,code:"OFFICIAL_DELTA_SCOPE_UNCONFIRMED"});}
  rOfficialPreparedDeltaRows.add(mergeRows);
  const plan={rows:mergeRows,deltaCount:prepared.length,mergeCount:mergeRows.length,confirmationOnly,readOnlyFastPath:!prepared.length,expectedTotal:exp.length,remoteTotal:got.length,reasons,at:Date.now()};window.__TASUN_OFFICIAL_DOCS_R837_LAST_MERGE_PLAN__=plan;r792RecordSyncDiagnostic("r865-delta-merge-plan",{reason:String(reason||""),deltaCount:plan.deltaCount,mergeCount:plan.mergeCount,confirmationOnly:false,expectedTotal:plan.expectedTotal,remoteTotal:plan.remoteTotal,reasons:{...reasons},rawWorkerAuthority:true});return plan;
}
function r573Text(v){
  try{
    if(v===undefined||v===null) return "";
    if(typeof v==="object"){
      return normalizeText(v.text||v.display||v.label||v.name||v.title||v.value||v.url||v.href||v.link||"");
    }
    return normalizeText(String(v));
  }catch(_e){return "";}
}
function r573NormalizeOpenUrl(v){
  v=r573Text(v);
  if(!v) return "";
  if(/^(https?:\/\/|file:\/\/|ftp:\/\/|mailto:|\/|\.\/|\.\.\/)/i.test(v)) return v;
  if(/^www\./i.test(v)) return "https://"+v;
  if(/(?:dropbox\.com|drive\.google\.com|docs\.google\.com|onedrive\.live\.com|sharepoint\.com)/i.test(v)) return "https://"+v;
  return "";
}
const R706_STAGE_HISTORY_KEY="文件處理歷程";
const R706_STAGE_START="起始文件",R706_STAGE_SUPERVISOR="監造回覆",R706_STAGE_CONTRACTOR="統包回覆來文";
const R806_PARENT_DOCS_FIELD="上階文號",R806_PARENT_DOCS_LIST_FIELD="上階文號清單",R806_PARENT_DOCS_SEPARATOR="；";
const R894_PARENT_STAGE_REFS_FIELD="上階監造回覆階段清單",R894_PARENT_UNITS_FIELD="上階監造回覆單位清單";
const R706_BASE_FIELDS=["項次","專案","收/發文","文件階段","文件期別","文號","主旨","處理期限(日)\n(監造)","到期日期 (監造)","距今日天數 (監造)","目前處理單位","目前處理狀況\n(文號整體最新狀況)","系統","審查權責","文件類別","來/發文\n日期","收文日期\n(監造)","收文編號\n(監造)","來文單位","受文單位","文件編號\n(來文)","文件名稱\n(來文)","版本","是否需回覆","承辦人","展延日期","展延距今天數","備註"];
const R954_START_EDIT_ALIAS_PAIRS=Object.freeze([
 ["來/發文\n日期","來文/發文日期"],
 ["收文日期\n(監造)","收文日期"],
 ["收文編號\n(監造)","收文編號"],
 ["文件編號\n(來文)","文件編號"],
 ["文件名稱\n(來文)","文件名稱"]
]);
const R954_START_COMPUTED_ALIAS_PAIRS=Object.freeze([
 ["到期日期 (監造)","到期日期\n(監造)"],
 ["距今日天數 (監造)","距今日天數\n(監造)"],
 ["目前處理狀況\n(文號整體最新狀況)","文號整體最新狀況"]
]);
function r954SyncUrlPair(target,source,ui,canonical){if(!target||!source||typeof r706Url!=="function"||typeof r706SetUrl!=="function")return;const url=r706Url(source,ui)||r706Url(source,canonical)||r706Url(target,ui)||r706Url(target,canonical);if(url){r706SetUrl(target,ui,url);r706SetUrl(target,canonical,url);}}
function r954HydrateStartBaseAliases(row){if(!row||typeof row!=="object")return row;R954_START_EDIT_ALIAS_PAIRS.forEach(([ui,canonical])=>{const formal=r706Text(row[canonical]),legacy=r706Text(row[ui]),value=formal||legacy;row[canonical]=value;row[ui]=value;r954SyncUrlPair(row,row,ui,canonical);});return row;}
function r954SyncStartComputedAliases(row){if(!row||typeof row!=="object")return row;R954_START_COMPUTED_ALIAS_PAIRS.forEach(([ui,canonical])=>{const value=r706Text(row[ui])||r706Text(row[canonical]);row[ui]=value;row[canonical]=value;});return row;}
const R798_CONTRACTOR_REPLY_DUE_FIELD="統包需回覆期限";
const R798_CONTRACTOR_REPLY_DAYS_FIELD="統包需回覆距今天數";
const R798_CONTRACTOR_REPLY_DUE_LEGACY_FIELDS=Object.freeze(["回覆來文\n日期","回覆來文日期","統包回覆來文\n日期","統包回覆來文日期"]);
const R798_CONTRACTOR_REPLY_DAYS_LEGACY_FIELDS=Object.freeze(["回覆來文\n距今日天數","回覆來文距今日天數","統包回覆來文\n距今日天數","統包回覆來文距今日天數"]);
const R846_SUPERVISOR_ISSUE_DATE_FIELD="發文日期(監造)";
const R846_SUPERVISOR_ISSUE_DATE_LEGACY_FIELDS=Object.freeze(["回覆日期","回覆日期 (監造)","回覆日期(監造)","回覆日期\n(監造)","處理期限(監造)","處理期限 (監造)","處理期限\n(監造)"]);
function r846MigrateSupervisorIssueDate(record){
  if(!record||typeof record!=="object")return record;
  if(!r706Text(record[R846_SUPERVISOR_ISSUE_DATE_FIELD])){
    for(const key of R846_SUPERVISOR_ISSUE_DATE_LEGACY_FIELDS){const value=r706Text(record[key]);if(value){record[R846_SUPERVISOR_ISSUE_DATE_FIELD]=value;break;}}
  }
  R846_SUPERVISOR_ISSUE_DATE_LEGACY_FIELDS.forEach(key=>{if(key!==R846_SUPERVISOR_ISSUE_DATE_FIELD&&Object.prototype.hasOwnProperty.call(record,key))delete record[key];});
  return record;
}
const R901_REPLY_UNIT_FIELD="回覆單位",R907_REPLY_UNIT_SEPARATOR="；";
function r907ReplyUnitValues(value){const source=Array.isArray(value)?value:[value],out=[],seen=new Set();source.flatMap(item=>Array.isArray(item)?item:String(item??"").split(/[;；,，|｜\n\r]+/)).forEach(item=>{const text=r706Text(item),key=text.toLocaleLowerCase("zh-Hant");if(text&&!seen.has(key)){seen.add(key);out.push(text);}});return out;}
function r907ReplyUnitDisplay(value){return r907ReplyUnitValues(value).join(R907_REPLY_UNIT_SEPARATOR);}
const R902_CONTRACTOR_EXTENSION_DATE_FIELD="展延日期(統包)";
const R706_SUPERVISOR_FIELDS=[R901_REPLY_UNIT_FIELD,"文號","主旨","版本",R846_SUPERVISOR_ISSUE_DATE_FIELD,R902_CONTRACTOR_EXTENSION_DATE_FIELD,"審查結果","是否需要\n回覆來文","回覆來文\n處理期限(日)",R798_CONTRACTOR_REPLY_DUE_FIELD,R798_CONTRACTOR_REPLY_DAYS_FIELD,"備註"];
const R908_SUPERVISOR_REPLIES_FIELD="監造回覆明細清單",R908_SUPERVISOR_REPLY_UID_FIELD="回覆明細UID";
function r908DeletedBool(value){return value===true||value===1||/^(1|true|yes|y|是|刪除|已刪除)$/i.test(r706Text(value));}
function r908NormalizeSupervisorReplies(stage){
 if(!stage||r706Text(stage["階段類型"])!==R706_STAGE_SUPERVISOR)return stage;
 let source=stage[R908_SUPERVISOR_REPLIES_FIELD];if(typeof source==="string")try{source=JSON.parse(source);}catch(_e){source=[];}
 if(!Array.isArray(source)||!source.length){window.__TASUN_R908_MIGRATION_PENDING_COUNT__=Number(window.__TASUN_R908_MIGRATION_PENDING_COUNT__||0)+1;const units=r907ReplyUnitValues(stage[R901_REPLY_UNIT_FIELD]);source=(units.length?units:[""]).map(unit=>{const entry={};R706_SUPERVISOR_FIELDS.forEach(field=>{if(field!=="版本"||stage[field]!=null)entry[field]=stage[field]??"";});entry[R901_REPLY_UNIT_FIELD]=unit;["文號","文件編號\n(來文)","文件名稱\n(來文)"].forEach(field=>{const url=typeof r706Url==="function"?r706Url(stage,field):"";if(url&&typeof r706SetUrl==="function")r706SetUrl(entry,field,url);});return entry;});}
 const now=Date.now(),seen=new Set(),list=[];source.forEach((raw,index)=>{if(!raw||typeof raw!=="object")return;const entry={...raw},uid=r706Text(entry[R908_SUPERVISOR_REPLY_UID_FIELD]||entry.uid||entry.replyUid)||uuid();if(seen.has(uid))return;seen.add(uid);entry[R908_SUPERVISOR_REPLY_UID_FIELD]=uid;entry.deleted=r908DeletedBool(entry.deleted);entry.updatedAt=Number(entry.updatedAt||stage.updatedAt||now);entry.rev=Number(entry.rev||entry.updatedAt||now);r846MigrateSupervisorIssueDate(entry);r794MigrateReviewResult(entry);r798MigrateSupervisorDeadlineFields(entry);R706_SUPERVISOR_FIELDS.forEach(field=>{if(field==="版本"&&(entry[field]===undefined||entry[field]===null))return;if(entry[field]===undefined||entry[field]===null)entry[field]=stage[field]??"";else if(typeof entry[field]==="string")entry[field]=normalizeText(entry[field]);});entry[R901_REPLY_UNIT_FIELD]=r907ReplyUnitValues(entry[R901_REPLY_UNIT_FIELD])[0]||"";list.push(entry);});stage[R908_SUPERVISOR_REPLIES_FIELD]=list;return r908SyncSupervisorSummary(stage);
}
function r908SupervisorReplies(stage,includeDeleted=false){if(!stage||r706Text(stage["階段類型"])!==R706_STAGE_SUPERVISOR)return[];r908NormalizeSupervisorReplies(stage);const list=stage[R908_SUPERVISOR_REPLIES_FIELD]||[];return includeDeleted?list:list.filter(entry=>entry&&!entry.deleted);}
function r908UniqueSummary(entries,field){const out=[],seen=new Set();entries.forEach(entry=>{const value=r706Text(entry&&entry[field]),key=value.toLocaleLowerCase("zh-Hant");if(value&&!seen.has(key)){seen.add(key);out.push(value);}});return out;}
function r908SyncSupervisorSummary(stage){const list=Array.isArray(stage&&stage[R908_SUPERVISOR_REPLIES_FIELD])?stage[R908_SUPERVISOR_REPLIES_FIELD]:[],active=list.filter(entry=>entry&&!entry.deleted);if(!active.length)return stage;stage[R901_REPLY_UNIT_FIELD]=r907ReplyUnitDisplay(active.map(entry=>entry[R901_REPLY_UNIT_FIELD]));stage["文號"]=r908UniqueSummary(active,"文號").join(R907_REPLY_UNIT_SEPARATOR);R706_SUPERVISOR_FIELDS.filter(field=>field!==R901_REPLY_UNIT_FIELD&&field!=="文號").forEach(field=>{if(field==="是否需要\n回覆來文")stage[field]=active.some(entry=>!r706No(entry[field]))?"是":"否";else if(field!=="版本"||active[0][field]!=null||stage[field]!=null)stage[field]=r706Text(active[0]&&active[0][field]);});return stage;}
function r908SupervisorDocNos(stage){return r908UniqueSummary(r908SupervisorReplies(stage),"文號");}
function r908StageMatchesDoc(stage,docNo){const key=r706Text(docNo).toLocaleLowerCase("zh-Hant");return !!key&&(r706Text(stage&&stage["文號"]).toLocaleLowerCase("zh-Hant")===key||r908SupervisorDocNos(stage).some(value=>value.toLocaleLowerCase("zh-Hant")===key));}
function r908ContractorExtensionForSupervisor(row,supervisorSequence,stages){const expected=Math.max(0,Number(supervisorSequence||0)-1);if(!row||expected<1)return"";const list=Array.isArray(stages)?stages:r706StageHistory(row,true).filter(stage=>stage&&!stage.deleted),contractor=list.find(stage=>r706Text(stage["階段類型"])===R706_STAGE_CONTRACTOR&&Number(stage["同類次數"]||0)===expected);return r706Date(contractor&&contractor[R777_REQUEST_DATE_FIELD]);}
function r908ApplySupervisorEntryComputed(row,stage,_legacyNext,stages){if(!stage||r706Text(stage["階段類型"])!==R706_STAGE_SUPERVISOR)return stage;const carried=r908ContractorExtensionForSupervisor(row,stage["同類次數"],stages),receivedOn=r817ContractorReceiveDateForSequence(stages,stage["同類次數"]);r908SupervisorReplies(stage,true).forEach(entry=>{if(entry.deleted)return;entry[R902_CONTRACTOR_EXTENSION_DATE_FIELD]=carried;const policy=r822SupervisorDuePolicy(entry[R798_CONTRACTOR_REPLY_DUE_FIELD],entry[R846_SUPERVISOR_ISSUE_DATE_FIELD],entry[R795_SUPERVISOR_REPLY_DEADLINE_FIELD],entry["是否需要\n回覆來文"],row);entry[R798_CONTRACTOR_REPLY_DUE_FIELD]=policy.value;entry[R798_CONTRACTOR_REPLY_DAYS_FIELD]=receivedOn?"已回覆":r706Remaining(policy.value,r706No(entry["是否需要\n回覆來文"]));});return r908SyncSupervisorSummary(stage);}
const R795_SUPERVISOR_REPLY_DEADLINE_FIELD="回覆來文\n處理期限(日)";
const R797_RETIRED_AGREEMENT_FIELDS=Object.freeze(["展延是否同意","展延是否同意(監造)"]);
const R802_CONTRACTOR_PROCESS_DUE_FIELD="處理期限(監造)";
const R802_CONTRACTOR_PROCESS_DAYS_FIELD="處理期限距今天數(監造)";
const R845_CONTRACTOR_PROCESS_LIMIT_FIELD="處理期限(日)\n(監造)";
function r802ContractorSourceDate(record){return r706Date(record&&record["收文日期(監造)"])||r706Date(record&&record["收文日期\n(監造)"])||r706Date(record&&record["回覆日期\n(統包)"])||r706Date(record&&record["回覆日期(統包)"])||r706Date(record&&record["來/發文\n日期"])||r706Date(record&&record["來文/發文日期"]);}
function r845DateMinusDays(dateText,days){const base=r706DateMs(dateText),n=Math.trunc(Number(days));return base&&Number.isFinite(n)?r706FormatDate(base-n*86400000):"";}
function r845StageProcessLimit(row,record){return r706Text(record&&record[R845_CONTRACTOR_PROCESS_LIMIT_FIELD])||r706Text(record&&record["處理期限(日)(監造)"])||r706Text(record&&record["處理期限(日) (監造)"])||r706Text(record&&record["處理期限"])||r706Text(row&&row["處理期限(日)\n(監造)"])||r706Text(row&&row["處理期限(日)(監造)"])||r706Text(row&&row["處理期限"]);}
function r802ContractorProcessDue(row,record){const extension=r706Date(record&&record[R777_REQUEST_DATE_FIELD]);if(extension)return r845DateMinusDays(extension,3);return r706Due(r802ContractorSourceDate(record),r845StageProcessLimit(row,record));}
const R706_CONTRACTOR_FIELDS=["文號","主旨","回覆日期\n(統包)","收文日期(監造)","收文編號\n(監造)","文件編號\n(來文)","文件名稱\n(來文)","版本",R802_CONTRACTOR_PROCESS_DUE_FIELD,R802_CONTRACTOR_PROCESS_DAYS_FIELD,"展延日期","展延距今天數","備註"];
function r706Text(v){try{return normalizeText(v);}catch(_e){return v===undefined||v===null?"":String(v).replace(/　/g," ").replace(/[\t\r\n]+/g," ").replace(/\s{2,}/g," ").trim();}}
function r806ParentDocNos(value){const source=Array.isArray(value)?value:[value],out=[],seen=new Set();source.flatMap(item=>Array.isArray(item)?item:String(item??"").split(/[;；,，,|\n\r]+/)).forEach(item=>{const text=r706Text(item),key=text.toLocaleLowerCase("zh-Hant");if(text&&!seen.has(key)){seen.add(key);out.push(text);}});return out;}
function r806ParentDocDisplay(value){return r806ParentDocNos(value).join(R806_PARENT_DOCS_SEPARATOR);}
function r806SetStageParents(stage,value){if(!stage||typeof stage!=="object")return stage;const type=r706Text(stage["階段類型"]||stage.type);if(type===R706_STAGE_START){stage["來源文號"]="";stage[R806_PARENT_DOCS_FIELD]="";stage[R806_PARENT_DOCS_LIST_FIELD]=[];return stage;}const parents=r806ParentDocNos(value);stage[R806_PARENT_DOCS_LIST_FIELD]=parents;stage[R806_PARENT_DOCS_FIELD]=r806ParentDocDisplay(parents);stage["來源文號"]=parents[0]||"";return stage;}
function r806NormalizeStageParents(stage,fallback=""){if(!stage||typeof stage!=="object")return stage;const type=r706Text(stage["階段類型"]||stage.type);if(type===R706_STAGE_START)return r806SetStageParents(stage,[]);const stored=Array.isArray(stage[R806_PARENT_DOCS_LIST_FIELD])&&stage[R806_PARENT_DOCS_LIST_FIELD].length?stage[R806_PARENT_DOCS_LIST_FIELD]:stage[R806_PARENT_DOCS_FIELD]||stage["來源文號"]||stage.sourceDocNo||fallback;return r806SetStageParents(stage,stored);}
function r894LinkContractorToAllSupervisorReplies(row,list){const stages=Array.isArray(list)?list:[];for(const stage of stages){if(!stage||stage.deleted||r706Text(stage["階段類型"])!==R706_STAGE_CONTRACTOR)continue;const parentNos=r806ParentDocNos(stage[R806_PARENT_DOCS_LIST_FIELD]||stage[R806_PARENT_DOCS_FIELD]||stage["來源文號"]),matches=stages.filter(s=>s&&!s.deleted&&r706Text(s["階段類型"])===R706_STAGE_SUPERVISOR&&parentNos.some(docNo=>r908StageMatchesDoc(s,docNo)));stage[R894_PARENT_STAGE_REFS_FIELD]=Array.from(new Set(matches.map(s=>r706Text(s["階段UID"])).filter(Boolean)));stage[R894_PARENT_UNITS_FIELD]=r907ReplyUnitValues(matches.flatMap(s=>r908SupervisorReplies(s).filter(entry=>parentNos.some(docNo=>r706Text(entry["文號"]).toLocaleLowerCase("zh-Hant")===r706Text(docNo).toLocaleLowerCase("zh-Hant"))).map(entry=>entry[R901_REPLY_UNIT_FIELD])));}return stages;}
function r798FirstSupervisorDeadlineValue(record,fields){if(!record||typeof record!=="object")return"";for(const field of fields){const value=r706Text(record[field]);if(value)return value;}return"";}
function r798MigrateSupervisorDeadlineFields(record){
  if(!record||typeof record!=="object")return record;
  const due=r798FirstSupervisorDeadlineValue(record,[R798_CONTRACTOR_REPLY_DUE_FIELD,...R798_CONTRACTOR_REPLY_DUE_LEGACY_FIELDS]);
  const days=r798FirstSupervisorDeadlineValue(record,[R798_CONTRACTOR_REPLY_DAYS_FIELD,...R798_CONTRACTOR_REPLY_DAYS_LEGACY_FIELDS]);
  if(due)record[R798_CONTRACTOR_REPLY_DUE_FIELD]=due;
  if(days)record[R798_CONTRACTOR_REPLY_DAYS_FIELD]=days;
  R798_CONTRACTOR_REPLY_DUE_LEGACY_FIELDS.forEach(field=>{if(Object.prototype.hasOwnProperty.call(record,field))delete record[field];});
  R798_CONTRACTOR_REPLY_DAYS_LEGACY_FIELDS.forEach(field=>{if(Object.prototype.hasOwnProperty.call(record,field))delete record[field];});
  return record;
}
const R794_REVIEW_RESULT_FIELD="審查結果";
const R794_REVIEW_RESULT_LEGACY_FIELDS=Object.freeze(["起始文件\n處理情形","起始文件處理情形","展延是否同意","展延是否同意(監造)"]);
function r797NormalizeReviewDecision(value){const text=r706Text(value).replace(/\s+/g,"");if(!text)return"";if(/不同意|駁回|退請|否決/.test(text))return"不同意";if(/部分同意|同意|核准|准予/.test(text))return"同意";return r706Text(value);}
function r794ReviewResultValue(record){
  if(!record||typeof record!=="object")return"";
  let value=r706Text(record[R794_REVIEW_RESULT_FIELD]);
  if(value)return value;
  for(const key of R794_REVIEW_RESULT_LEGACY_FIELDS){value=r706Text(record[key]);if(value)return /展延是否同意/.test(key)?r797NormalizeReviewDecision(value):value;}
  return"";
}
function r794MigrateReviewResult(record){
  if(!record||typeof record!=="object")return record;
  const value=r794ReviewResultValue(record);
  if(value)record[R794_REVIEW_RESULT_FIELD]=value;
  R794_REVIEW_RESULT_LEGACY_FIELDS.forEach(key=>{if(Object.prototype.hasOwnProperty.call(record,key))delete record[key];});
  return record;
}
function r706Yes(v){return /^(是|yes|y|true|1)$/i.test(r706Text(v));}
function r706No(v){return /^(否|no|n|false|0|不需|不需要)$/i.test(r706Text(v));}
function r706Date(v){v=r706Text(v);return /^\d{4}-\d{2}-\d{2}$/.test(v)?v:"";}
function r706DateMs(v){const s=r706Date(v);return s?Date.parse(s+"T00:00:00"):0;}
function r706FormatDate(ms){const d=new Date(ms);return isNaN(d.getTime())?"":d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");}
function r706Due(dateText,days){const base=r706DateMs(dateText),n=Math.trunc(Number(String(days||"").match(/-?\d+/)?.[0]||NaN));return base&&Number.isFinite(n)&&n>=1?r706FormatDate(base+(n-1)*86400000):"";}
function r844StartProcessDue(row){const extension=r706Date(row&&row[R777_REQUEST_DATE_FIELD]);if(extension)return r845DateMinusDays(extension,3);return r706Due(row&&[row["收文日期\n(監造)"],row["收文日期(監造)"]].find(r706Text)||"",row&&row["處理期限(日)\n(監造)"]);}
function r706Remaining(due,closed){return r815InclusiveDistanceText(due,closed);}
const R777_REQUEST_DATE_FIELD="展延日期",R777_EXTENSION_DAYS_FIELD="展延距今天數",R797_RETIRED_AGREEMENT_FIELD="展延是否同意";
const R799_EXTENSION_DATE_LEGACY_FIELDS=Object.freeze(["申請展延日期","統包申請日期","extensionRequestDate"]);
const R799_EXTENSION_DAYS_LEGACY_FIELDS=Object.freeze(["展延距今日天數","展延距今日\n天數","展延距今日 天數"]);
function r799MigrateExtensionFields(record){
 if(!record||typeof record!=="object")return record;
 const first=(canonical,legacy)=>{let value=r706Text(record[canonical]);if(value)return value;for(const key of legacy){value=r706Text(record[key]);if(value)return value;}return"";};
 const date=first(R777_REQUEST_DATE_FIELD,R799_EXTENSION_DATE_LEGACY_FIELDS),days=first(R777_EXTENSION_DAYS_FIELD,R799_EXTENSION_DAYS_LEGACY_FIELDS);
 if(date)record[R777_REQUEST_DATE_FIELD]=date;
 if(days)record[R777_EXTENSION_DAYS_FIELD]=days;
 R799_EXTENSION_DATE_LEGACY_FIELDS.forEach(key=>{if(key!==R777_REQUEST_DATE_FIELD&&Object.prototype.hasOwnProperty.call(record,key))delete record[key];});
 R799_EXTENSION_DAYS_LEGACY_FIELDS.forEach(key=>{if(key!==R777_EXTENSION_DAYS_FIELD&&Object.prototype.hasOwnProperty.call(record,key))delete record[key];});
 return record;
}
function r777AgreementValue(value){const text=r706Text(value).replace(/\s+/g,"");if(!text)return"";if(/不同意|駁回|退請|否決/.test(text))return"不同意";if(/部分同意/.test(text))return"同意";if(/同意|核准|准予/.test(text))return"同意";return text;}
function r777ExtensionRecords(row){try{return typeof r696ExtensionHistory==="function"?r696ExtensionHistory(row,false).filter(rec=>rec&&!rec.deleted):[];}catch(_e){return[];}}
function r777ExtensionRecordForSequence(row,sequence){const list=r777ExtensionRecords(row),n=Math.max(1,Number(sequence||1));return list.find(rec=>Number(rec["展延次數"]||0)===n)||list[n-1]||null;}
function r777RequestDateValue(target,row,sequence,type){r799MigrateExtensionFields(target);r799MigrateExtensionFields(row);let value=r706Text(target&&target[R777_REQUEST_DATE_FIELD]);if(value)return value;const rec=r777ExtensionRecordForSequence(row,sequence);value=r706Text(rec&&(rec[R777_REQUEST_DATE_FIELD]||rec["統包申請日期"]||rec.requestDate));if(value)return value;if(type===R706_STAGE_START)return r706Text(row&&row[R777_REQUEST_DATE_FIELD]);return"";}
function r777AgreementForStage(stage,row,sequence){let value=r777AgreementValue(r794ReviewResultValue(stage));if(value)return value;value=r777AgreementValue(stage&&stage[R797_RETIRED_AGREEMENT_FIELD]);if(value)return value;const rec=r777ExtensionRecordForSequence(row,sequence);return r777AgreementValue(rec&&(rec["核定結果"]||rec[R797_RETIRED_AGREEMENT_FIELD]||rec["監造審查狀態"]||rec.decisionResult));}
function r817EditScope(root){if(!root||typeof root.querySelectorAll!=="function")return null;return root.closest?.("#editForm")||root;}
function r817SupervisorIssueDateForSequence(stages,sequence,root){
 const current=Math.max(1,Number(sequence||1)),scope=r817EditScope(root);
 if(scope){const selector='.r742EditStageSection[data-r742-stage-type="'+R706_STAGE_SUPERVISOR+'"][data-r742-stage-count="'+current+'"]';for(const section of Array.from(scope.querySelectorAll(selector))){for(const input of Array.from(section.querySelectorAll('[name="'+CSS.escape(R846_SUPERVISOR_ISSUE_DATE_FIELD)+'"]'))){const date=r706Date(input.value);if(date)return date;}}}
 const list=Array.isArray(stages)?stages:[],stage=list.find(item=>item&&!item.deleted&&item["階段類型"]===R706_STAGE_SUPERVISOR&&Number(item["同類次數"]||0)===current);if(!stage)return"";
 if(typeof r908SupervisorReplies==="function"){for(const entry of r908SupervisorReplies(stage)){const date=r706Date(entry&&entry[R846_SUPERVISOR_ISSUE_DATE_FIELD]);if(date)return date;}}
 return r706Date(stage[R846_SUPERVISOR_ISSUE_DATE_FIELD]);
}
function r817ContractorReceiveDateForSequence(stages,sequence,root){
 const current=Math.max(1,Number(sequence||1)),scope=r817EditScope(root);
 if(scope){const selector='.r742EditStageSection[data-r742-stage-type="'+R706_STAGE_CONTRACTOR+'"][data-r742-stage-count="'+current+'"]',section=scope.querySelector(selector);if(section){const input=section.querySelector('[name="'+CSS.escape("收文日期(監造)")+'"]')||section.querySelector('[name="'+CSS.escape("收文日期\n(監造)")+'"]'),date=r706Date(input&&input.value);if(date)return date;}}
 const list=Array.isArray(stages)?stages:[],stage=list.find(item=>item&&!item.deleted&&item["階段類型"]===R706_STAGE_CONTRACTOR&&Number(item["同類次數"]||0)===current);return r706Date(stage&&(stage["收文日期(監造)"]||stage["收文日期\n(監造)"]));
}
function r817ExtensionStopIssueDate(stages,startIndex,sequence,root){
 const list=Array.isArray(stages)?stages:[],current=Math.max(1,Number(sequence||1));let source=Number.isInteger(startIndex)?list[startIndex]:null;
 if(!source)source=list.find(stage=>stage&&!stage.deleted&&stage["階段類型"]===R706_STAGE_START)||list.find(stage=>stage&&!stage.deleted&&stage["階段類型"]===R706_STAGE_CONTRACTOR&&Number(stage["同類次數"]||0)===current)||null;
 const target=source&&source["階段類型"]===R706_STAGE_START?1:source&&source["階段類型"]===R706_STAGE_CONTRACTOR?current+1:0;return target?r817SupervisorIssueDateForSequence(list,target,root):"";
}
function r777ExtensionDaysForRequest(row,stages,startIndex,requestDate,sequence){requestDate=r706Date(requestDate);if(!requestDate){window.__TASUN_R777_LAST_EXTENSION_DAY_CALC__={requestDate:"",text:"",formula:"blank-extension-date=blank",sequence,at:Date.now()};return"";}const stoppedBy=r817ExtensionStopIssueDate(stages,startIndex,sequence);if(stoppedBy){const text="已回覆";window.__TASUN_R777_LAST_EXTENSION_DAY_CALC__={requestDate,stoppedBy,text,formula:"matching-supervisor-issue-date-present",sequence,at:Date.now()};return text;}const todayDate=today(),days=r815DateMinusTodayPlusOne(requestDate,todayDate),text=days===null?"":(days<0?"逾期"+Math.abs(days)+"天":days+"天");window.__TASUN_R777_LAST_EXTENSION_DAY_CALC__={requestDate,today:todayDate,days,text,formula:"extension-date-minus-today-plus-one",sequence,at:Date.now()};return text;}
function r777ApplyExtensionWorkflow(row,stages){stages=Array.isArray(stages)?stages:[];r799MigrateExtensionFields(row);const startStage=stages.find(stage=>stage&&!stage.deleted&&stage["階段類型"]===R706_STAGE_START)||null;let request=r777RequestDateValue(row,row,1,R706_STAGE_START);if(request&&!r706Text(row[R777_REQUEST_DATE_FIELD]))row[R777_REQUEST_DATE_FIELD]=request;row[R777_EXTENSION_DAYS_FIELD]=r777ExtensionDaysForRequest(row,stages,stages.indexOf(startStage),row[R777_REQUEST_DATE_FIELD],1);if(startStage){r799MigrateExtensionFields(startStage);startStage[R777_REQUEST_DATE_FIELD]=row[R777_REQUEST_DATE_FIELD]||"";startStage[R777_EXTENSION_DAYS_FIELD]=row[R777_EXTENSION_DAYS_FIELD]||"";}
 stages.forEach((stage,index)=>{if(!stage||stage.deleted)return;r799MigrateExtensionFields(stage);const type=stage["階段類型"],sequence=Math.max(1,Number(stage["同類次數"]||1));if(type===R706_STAGE_SUPERVISOR){const decision=r777AgreementForStage(stage,row,sequence);if(decision&&!r794ReviewResultValue(stage))stage[R794_REVIEW_RESULT_FIELD]=decision;R797_RETIRED_AGREEMENT_FIELDS.forEach(key=>{if(Object.prototype.hasOwnProperty.call(stage,key))delete stage[key];});}else if(type===R706_STAGE_CONTRACTOR){const stageRequest=r777RequestDateValue(stage,row,sequence,type);if(stageRequest&&!r706Text(stage[R777_REQUEST_DATE_FIELD]))stage[R777_REQUEST_DATE_FIELD]=stageRequest;stage[R777_EXTENSION_DAYS_FIELD]=r777ExtensionDaysForRequest(row,stages,index,stage[R777_REQUEST_DATE_FIELD],sequence);}});
 window.__TASUN_OFFICIAL_DOCS_R777_STAGE_EXTENSION_APPLIED__=true;return row;}
function r706UrlKeys(field){const flat=String(field||"").replace(/\n/g," "),compact=flat.replace(/\s+/g,"");return Array.from(new Set([field+"__url",field+"_url",field+"URL",flat+"__url",flat+"_url",flat+"URL",compact+"__url",compact+"_url",compact+"URL"]));}
function r706Url(obj,field){obj=obj||{};for(const k of r706UrlKeys(field)){if(r706Text(obj[k]))return r706Text(obj[k]);}return"";}
function r706SetUrl(obj,field,url){url=r706Text(url);r706UrlKeys(field).slice(0,3).forEach(k=>obj[k]=url);return obj;}
const R819_CONTRACTOR_INCOMING_FILE_FIELDS=Object.freeze({number:"文件編號\n(來文)",name:"文件名稱\n(來文)",legacyNumber:"文件編號\n(回覆)",legacyName:"文件名稱\n(回覆)"});
function r819MigrateContractorIncomingFileFields(stage){
 if(!stage||typeof stage!=="object")return stage;
 [[R819_CONTRACTOR_INCOMING_FILE_FIELDS.number,R819_CONTRACTOR_INCOMING_FILE_FIELDS.legacyNumber],[R819_CONTRACTOR_INCOMING_FILE_FIELDS.name,R819_CONTRACTOR_INCOMING_FILE_FIELDS.legacyName]].forEach(([canonical,legacy])=>{
  if(!r706Text(stage[canonical])&&r706Text(stage[legacy]))stage[canonical]=r706Text(stage[legacy]);
  if(!r706Url(stage,canonical)&&r706Url(stage,legacy))r706SetUrl(stage,canonical,r706Url(stage,legacy));
  if(Object.prototype.hasOwnProperty.call(stage,legacy))delete stage[legacy];
  r706UrlKeys(legacy).forEach(key=>{if(Object.prototype.hasOwnProperty.call(stage,key))delete stage[key];});
 });
 return stage;
}
function r706LegacyValue(row,keys){for(const k of keys){if(r706Text(row&&row[k]))return row[k];}return"";}
const R914_STAGE_HISTORY_ALIASES=Object.freeze(["documentStageHistory","stageHistory"]);
const R914_EXTENSION_HISTORY_ALIASES=Object.freeze(["extensionHistory","extensions"]);
function r914ArraySource(value){if(typeof value==="string")try{value=JSON.parse(value);}catch(_e){value=[];}return Array.isArray(value)?value:[];}
function r914CompatBlank(value){return value===undefined||value===null||r706Text(value)==="";}
function r914CompatFill(primary,fallback){
 const out={...(primary||{})},src=fallback&&typeof fallback==="object"?fallback:{};
 Object.keys(src).forEach(key=>{const value=src[key];if((!Object.prototype.hasOwnProperty.call(out,key)||r914CompatBlank(out[key]))&&!r914CompatBlank(value))out[key]=Array.isArray(value)?value.slice():value;});
 if((primary&&primary.deleted)===true)out.deleted=true;
 return out;
}
function r914CompatDocKey(value){return r706Text(value).replace(/\s+/g,"").toLocaleLowerCase("zh-Hant");}
function r914LegacyContractorDocNoAllowed(row,docNo){const key=value=>typeof r777DocKey==="function"?r777DocKey(value):r914CompatDocKey(value),candidate=key(docNo),start=key(row&&row["文號"]);return !!candidate&&(!start||candidate!==start);}
function r914StageCompatKey(record,index){
 const item=record&&typeof record==="object"?record:{},type=r706Text(item["階段類型"]||item.type),doc=r706Text(item["文號"]||item.docNo||item.documentNo),uid=r706Text(item["階段UID"]||item.uid||item.stageUid);
 if(doc)return "doc::"+type+"::"+r914CompatDocKey(doc);
 if(uid)return "uid::"+uid;
 return "seq::"+type+"::"+String(item["階段序號"]||item.seq||index+1);
}
function r914ExtensionCompatKey(record,index){
 const item=record&&typeof record==="object"?record:{},uid=r706Text(item["展延紀錄UID"]||item.uid||item.extUid||item.id);
 if(uid)return "uid::"+uid;
 const docs=["統包申請文號","監造回覆文號","統包實際再送文號"].map(key=>r914CompatDocKey(item[key])).filter(Boolean);
 return docs.length?"docs::"+docs.join("|"):"seq::"+String(item["展延次數"]||item.seq||index+1);
}
function r914MergeHistorySources(row,canonical,aliases,keyFn){
 if(!row||typeof row!=="object")return[];
 const sourceAliases=Array.isArray(aliases)?aliases:[],canonicalSource=row[canonical];
 if(Array.isArray(canonicalSource)&&!sourceAliases.some(key=>Object.prototype.hasOwnProperty.call(row,key))){
  const seen=new Set();let unique=true;
  for(let index=0;index<canonicalSource.length;index++){const record=canonicalSource[index];if(!record||typeof record!=="object")continue;const key=keyFn(record,index);if(seen.has(key)){unique=false;break;}seen.add(key);}
  if(unique)return canonicalSource;
 }
 const sources=[canonical,...sourceAliases],map=new Map(),order=[];
 sources.forEach((sourceKey,sourceRank)=>{r914ArraySource(row[sourceKey]).forEach((raw,index)=>{if(!raw||typeof raw!=="object")return;const record={...raw},key=keyFn(record,index);if(!map.has(key)){map.set(key,{record,sourceRank});order.push(key);return;}const old=map.get(key);if(sourceRank<old.sourceRank)map.set(key,{record:r914CompatFill(record,old.record),sourceRank});else old.record=r914CompatFill(old.record,record);});});
 const merged=order.map(key=>map.get(key).record);
 row[canonical]=merged;sourceAliases.forEach(key=>{if(key!==canonical&&Object.prototype.hasOwnProperty.call(row,key))delete row[key];});
 return merged;
}
function r914FuseLegacyHistorySources(row){
 if(!row||typeof row!=="object")return row;
 r914MergeHistorySources(row,R706_STAGE_HISTORY_KEY,R914_STAGE_HISTORY_ALIASES,r914StageCompatKey);
 r914MergeHistorySources(row,"展延歷程",R914_EXTENSION_HISTORY_ALIASES,r914ExtensionCompatKey);
 return row;
}
function r706CanonicalBase(row){row=row||{};r799MigrateExtensionFields(row);r914FuseLegacyHistorySources(row);const map={
 "目前處理狀況\n(文號整體最新狀況)":["目前處理狀況\n(文號整體最新狀況)","文號整體最新狀況","現行處理狀況"],
 "來/發文\n日期":["來/發文\n日期","來文/發文日期","來/發文日期"],
 "收文日期\n(監造)":["收文日期\n(監造)","收文日期 (監造)","收文日期"],
 "收文編號\n(監造)":["收文編號\n(監造)","收文編號 (監造)","收文編號"],
 "文件編號\n(來文)":["文件編號\n(來文)","文件編號 (來文)","文件編號"],
 "文件名稱\n(來文)":["文件名稱\n(來文)","文件名稱 (來文)","文件名稱"],
 "到期日期 (監造)":["到期日期 (監造)","到期日期\n(監造)","到期日期(監造)"],
 "距今日天數 (監造)":["距今日天數 (監造)","距今日天數\n(監造)","距今日天數(監造)"],
 "處理期限(日)\n(監造)":["處理期限(日)\n(監造)","處理期限(日)(監造)","處理期限(日)(監造)"]
 };Object.keys(map).forEach(k=>{if(!r706Text(row[k]))row[k]=r706LegacyValue(row,map[k]);});
 r954HydrateStartBaseAliases(row);
 R706_BASE_FIELDS.forEach(k=>{if(row[k]===undefined||row[k]===null)row[k]="";else if(typeof row[k]==="string")row[k]=normalizeText(row[k]);});
 ["文號","文件編號\n(來文)","文件名稱\n(來文)"].forEach(field=>{if(!r706Url(row,field)){const legacy=field==="文號"?r706LegacyValue(row,["文號__url","收/發文附件__url","收/發文附件_url","收/發文附件URL"]):r706LegacyValue(row,r706UrlKeys(field));if(legacy)r706SetUrl(row,field,legacy);}});
 return row;
}
function r706NormalizeStage(raw,index,parent){const s={...(raw||{})};s["階段UID"]=r706Text(s["階段UID"]||s.uid||s.stageUid)||uuid();s["階段類型"]=r706Text(s["階段類型"]||s.type)||(index===0?R706_STAGE_START:R706_STAGE_SUPERVISOR);s["階段序號"]=Number(s["階段序號"]||s.seq||index+1)||index+1;r806NormalizeStageParents(s);s.deleted=typeof s.deleted==="string"&&s.deleted.trim().toLowerCase()==="false"?false:!!s.deleted;s.updatedAt=r772TimeMs(s.updatedAt,Date.now());s.rev=Number(s.rev||s.updatedAt||Date.now());
 r799MigrateExtensionFields(s);
 if(s["階段類型"]===R706_STAGE_SUPERVISOR){r846MigrateSupervisorIssueDate(s);r794MigrateReviewResult(s);r798MigrateSupervisorDeadlineFields(s);r908NormalizeSupervisorReplies(s);}
 if(s["階段類型"]===R706_STAGE_CONTRACTOR){r819MigrateContractorIncomingFileFields(s);if(!r706Text(s[R845_CONTRACTOR_PROCESS_LIMIT_FIELD])&&parent)s[R845_CONTRACTOR_PROCESS_LIMIT_FIELD]=r706Text(parent["處理期限(日)\n(監造)"]);}
 const fields=s["階段類型"]===R706_STAGE_START?R706_BASE_FIELDS:s["階段類型"]===R706_STAGE_SUPERVISOR?R706_SUPERVISOR_FIELDS:R706_CONTRACTOR_FIELDS;fields.forEach(k=>{if(k==="版本"&&s[k]==null)return;if(s[k]===undefined||s[k]===null)s[k]="";else if(typeof s[k]==="string")s[k]=normalizeText(s[k]);});
 if(s["階段類型"]===R706_STAGE_START&&parent){s["文號"]=r706Text(parent["文號"]);s["主旨"]=r706Text(parent["主旨"]);}
 return s;
}
function r706MigrateLegacyStages(row,list){const r860HasHistoricalNonStart=(Array.isArray(list)?list:[]).some(s=>s&&r706Text(s["階段類型"]||s.type)&&r706Text(s["階段類型"]||s.type)!==R706_STAGE_START);let r860ResolutionRaw=row&&row["__tasunDuplicateResolutionV1"];if(typeof r860ResolutionRaw==="string")try{r860ResolutionRaw=JSON.parse(r860ResolutionRaw);}catch(_e){r860ResolutionRaw=[];}const r860HasDurableResolution=Array.isArray(r860ResolutionRaw)&&r860ResolutionRaw.length>0;if(r860HasHistoricalNonStart||r860HasDurableResolution)return list;let prev=r706Text(row["文號"]),seq=list.length;
 const replyNo=r706LegacyValue(row,["回覆文號\n(監造)","回覆文號 (監造)","回覆文號(監造)"]);if(replyNo){const sup=r706NormalizeStage({"階段類型":R706_STAGE_SUPERVISOR,"來源文號":prev,"文號":replyNo,"主旨":row["主旨"],[R846_SUPERVISOR_ISSUE_DATE_FIELD]:r706LegacyValue(row,["發文日期\n(監造)","發文日期 (監造)","發文日期(監造)","回覆日期\n(監造)","回覆日期 (監造)","回覆日期(監造)"]),"審查結果":r706LegacyValue(row,["處理情形"])||"已回覆","是否需要\n回覆來文":r706Yes(row["是否展延"])?"是":"否","文號__url":r706LegacyValue(row,["回覆文號\n(監造)__url","回覆文號 (監造)__url","回覆文號URL"])},seq++,row);list.push(sup);prev=replyNo;}
 let ext=row["展延歷程"];if(typeof ext==="string")try{ext=JSON.parse(ext);}catch(_e){ext=[];}if(Array.isArray(ext))ext.filter(x=>x&&!x.deleted).forEach(rec=>{const cno=r706Text(rec["統包申請文號"]||rec["統包實際再送文號"]),sno=r706Text(rec["監造回覆文號"]);if(cno&&r914LegacyContractorDocNoAllowed(row,cno)){list.push(r706NormalizeStage({"階段類型":R706_STAGE_CONTRACTOR,"來源文號":prev,"文號":cno,"主旨":row["主旨"],"回覆日期\n(統包)":rec["統包申請日期"]||rec["統包實際再送日期"]||"","收文日期(監造)":rec["監造收件日期"]||"","展延日期":rec["統包申請日期"]||rec["申請展延日期"]||"","備註":rec["備註"]||"","文號__url":rec["統包申請文號__url"]||rec["統包實際再送文號__url"]||""},seq++,row));prev=cno;}if(sno){list.push(r706NormalizeStage({"階段類型":R706_STAGE_SUPERVISOR,"來源文號":prev,"文號":sno,"主旨":row["主旨"],[R846_SUPERVISOR_ISSUE_DATE_FIELD]:rec["監造回覆日期"]||"","審查結果":r777AgreementValue(rec["核定結果"])||rec["監造審查狀態"]||"已回覆","是否需要\n回覆來文":r706Text(rec["統包實際再送文號"])?"是":"否","備註":rec["監造審查意見"]||rec["備註"]||"","文號__url":rec["監造回覆文號__url"]||""},seq++,row));prev=sno;}});return list;}
const r711StageHistoryCache=new WeakMap();
function r711StageCacheSignature(row){const raw=row&&row[R706_STAGE_HISTORY_KEY];return{raw:raw,updatedAt:r772TimeMs(row&&row.updatedAt,0),rev:Number(row&&row.rev||0),docNo:r706Text(row&&row["文號"]),subject:r706Text(row&&row["主旨"]),needReply:r706Text(row&&row["是否需回覆"])};}
function r711StageCacheMatches(a,b){return !!(a&&b&&a.raw===b.raw&&a.updatedAt===b.updatedAt&&a.rev===b.rev&&a.docNo===b.docNo&&a.subject===b.subject&&a.needReply===b.needReply);}
function r706StageHistory(row,mutate=true){
 r706CanonicalBase(row);const signature=r711StageCacheSignature(row),cached=row&&r711StageHistoryCache.get(row);if(cached&&r711StageCacheMatches(cached.signature,signature))return cached.list;
 let raw=row&&row[R706_STAGE_HISTORY_KEY];if(typeof raw==="string")try{raw=JSON.parse(raw);}catch(_e){raw=[];}if(!Array.isArray(raw))raw=[];let list=raw.map((x,i)=>r706NormalizeStage(x,i,row));if(!list.some(s=>!s.deleted&&s["階段類型"]===R706_STAGE_START))list.unshift(r706NormalizeStage({"階段類型":R706_STAGE_START,"文號":row["文號"],"主旨":row["主旨"]},0,row));list=r706MigrateLegacyStages(row,list).map((x,i)=>r706NormalizeStage(x,i,row)).sort((a,b)=>Number(a["階段序號"])-Number(b["階段序號"])||r772TimeMs(a.updatedAt,0)-r772TimeMs(b.updatedAt,0));let order=0,sup=0,con=0,previous="";list.forEach(s=>{if(s.deleted)return;s["階段序號"]=++order;if(s["階段類型"]===R706_STAGE_START){s["同類次數"]=1;r806NormalizeStageParents(s);previous=r706Text(row["文號"]);}else{r806NormalizeStageParents(s,previous);if(s["階段類型"]===R706_STAGE_SUPERVISOR)s["同類次數"]=++sup;else s["同類次數"]=++con;previous=r706Text(s["文號"])||previous;}});if(mutate&&row)row[R706_STAGE_HISTORY_KEY]=list;if(row)r711StageHistoryCache.set(row,{signature:r711StageCacheSignature(row),list:list});return list;
}
function r706ActiveStages(row){return r894LinkContractorToAllSupervisorReplies(row,r706StageHistory(row,true)).filter(s=>!s.deleted);}
function r706ClosedFromStages(row,stages){if(r706No(row["是否需回覆"]))return true;const last=stages[stages.length-1];return !!(last&&last["階段類型"]===R706_STAGE_SUPERVISOR&&r706No(last["是否需要\n回覆來文"]));}
function r706ExpectedFromStages(row,stages){const last=stages[stages.length-1],closed=!last||r706ClosedFromStages(row,stages);if(closed)return{type:"",count:0,closed:true};if(last["階段類型"]===R706_STAGE_START)return{type:R706_STAGE_SUPERVISOR,count:1,closed:false};if(last["階段類型"]===R706_STAGE_SUPERVISOR)return{type:R706_STAGE_CONTRACTOR,count:Number(last["同類次數"]||1),closed:false};return{type:R706_STAGE_SUPERVISOR,count:Number(last["同類次數"]||1)+1,closed:false};}
function r736LastDocumentStage(row,stages){
 stages=Array.isArray(stages)?stages:[];
 for(let i=stages.length-1;i>=0;i--){
  const stage=stages[i];
  if(stage&&!stage.deleted&&r706Text(stage["文號"]))return stage;
 }
 return r706Text(row&&row["文號"])?{"階段類型":R706_STAGE_START,"文號":r706Text(row["文號"]),"是否需要\n回覆來文":""}:null;
}
function r736CurrentProcessingUnit(row,stages){
 const lastDocStage=r736LastDocumentStage(row,stages);
 if(r706No(row&&row["是否需回覆"]))return"結案";
 if(!lastDocStage)return"";
 const type=r706Text(lastDocStage["階段類型"]);
 if(type===R706_STAGE_SUPERVISOR&&r706No(lastDocStage["是否需要\n回覆來文"]))return"結案";
 if(type===R706_STAGE_SUPERVISOR)return"統包商";
 if(type===R706_STAGE_START||type===R706_STAGE_CONTRACTOR)return"監造單位";
 return"";
}
function r757EffectiveDocumentStages(row,stages){
  const list=(Array.isArray(stages)?stages:[]).filter(stage=>stage&&!stage.deleted&&(stage["階段類型"]===R706_STAGE_START||r706Text(stage["文號"])));
  if(!list.length&&r706Text(row&&row["文號"]))list.push({"階段類型":R706_STAGE_START,"同類次數":1,"文號":r706Text(row["文號"])});
  return list;
}
function r757CompletedStageText(stage){
  if(!stage)return"";
  const type=r706Text(stage["階段類型"]),count=Math.max(1,Number(stage["同類次數"]||1));
  if(type===R706_STAGE_SUPERVISOR)return"監造回覆("+count+")已發文";
  if(type===R706_STAGE_CONTRACTOR)return"統包回覆("+count+")已收文";
  return"起始文件已登錄";
}
function r757ExpectedStageText(expected){
  if(!expected||expected.closed||!expected.type)return"";
  const count=Math.max(1,Number(expected.count||1));
  if(expected.type===R706_STAGE_CONTRACTOR)return"統包回覆("+count+")";
  if(expected.type===R706_STAGE_SUPERVISOR)return"監造回覆("+count+")";
  return r706Text(expected.type)+"("+count+")";
}
function r757CurrentProcessingStatus(row,stages){
  const effective=r757EffectiveDocumentStages(row,stages),expected=r706ExpectedFromStages(row,effective);
  if(expected.closed)return"結案";
  const last=effective[effective.length-1]||null;
  return r757CompletedStageText(last)+"｜待"+r757ExpectedStageText(expected);
}
function r706ApplySummaryWithStages(row,stages){
  r706CanonicalBase(row);
  stages=Array.isArray(stages)?stages:r706ActiveStages(row);
  const effective=r757EffectiveDocumentStages(row,stages),expected=r706ExpectedFromStages(row,effective),closed=expected.closed;
  const startStage=stages.find(stage=>stage&&!stage.deleted&&stage["階段類型"]===R706_STAGE_START);
  if(startStage)startStage["備註"]=r706Text(row["備註"]);
  /* R845：先完成展延欄位遷移，再依同一階段的展延日期／收文日期計算處理期限，避免後置遷移造成畫面先算舊值再跳動。 */
  r777ApplyExtensionWorkflow(row,stages);
  row["到期日期 (監造)"]=r844StartProcessDue(row);
  const firstSup=effective.find(s=>s["階段類型"]===R706_STAGE_SUPERVISOR&&r706Text(s["文號"]));
  row["距今日天數 (監造)"]=firstSup?"已回覆":r706Remaining(row["到期日期 (監造)"],r706No(row["是否需回覆"]));
  row["目前處理單位"]=r736CurrentProcessingUnit(row,effective);
  row["目前處理狀況\n(文號整體最新狀況)"]=closed?"結案":r757CurrentProcessingStatus(row,effective);
  stages.forEach((stage,i)=>{
    if(stage["階段類型"]===R706_STAGE_CONTRACTOR){
      stage[R802_CONTRACTOR_PROCESS_DUE_FIELD]=r802ContractorProcessDue(row,stage);
      const repliedOn=r817SupervisorIssueDateForSequence(stages,Number(stage["同類次數"]||1)+1);
      stage[R802_CONTRACTOR_PROCESS_DAYS_FIELD]=repliedOn?"已回覆":r706Remaining(stage[R802_CONTRACTOR_PROCESS_DUE_FIELD],false);
    }
    if(stage["階段類型"]===R706_STAGE_SUPERVISOR)r908ApplySupervisorEntryComputed(row,stage,null,stages);
  });
  /* R954：R845 現行期限計算完成後，canonical 欄位同步採用同一結果，舊 computeRow 不得形成第二權威。 */
  r954SyncStartComputedAliases(row);
  return row;
}
const r706BaseComputeRow=computeRow;
const r711PreparedRowCache=new WeakMap();
function r711PreparedSignature(row){return{updatedAt:r772TimeMs(row&&row.updatedAt,0),rev:Number(row&&row.rev||0),deleted:!!(row&&row.deleted),history:row&&row[R706_STAGE_HISTORY_KEY],docNo:r706Text(row&&row["文號"]),subject:r706Text(row&&row["主旨"]),date:r706Text(row&&row["來/發文\n日期"]),canonicalDate:r706Text(row&&row["來文/發文日期"]),receiveDate:r706Text(row&&row["收文日期\n(監造)"]),canonicalReceiveDate:r706Text(row&&row["收文日期"]),extensionDate:r706Text(row&&row[R777_REQUEST_DATE_FIELD]),limit:r706Text(row&&row["處理期限(日)\n(監造)"]),needReply:r706Text(row&&row["是否需回覆"])};}
function r711PreparedMatches(a,b){return !!(a&&b&&a.updatedAt===b.updatedAt&&a.rev===b.rev&&a.deleted===b.deleted&&a.history===b.history&&a.docNo===b.docNo&&a.subject===b.subject&&a.date===b.date&&a.canonicalDate===b.canonicalDate&&a.receiveDate===b.receiveDate&&a.canonicalReceiveDate===b.canonicalReceiveDate&&a.extensionDate===b.extensionDate&&a.limit===b.limit&&a.needReply===b.needReply);}
function r711EnsureBaseRow(row){row=normalizeRowText(row||{});r954HydrateStartBaseAliases(row);r696ExtensionHistory(row,true);const now=Date.now();if(!row.uid)row.uid=uuid();row.pk=row.uid;row.tableId=TABLE_ID;row.dbName=DB_NAME;row.resourceKey=RESOURCE_KEY;row.updatedAt=r772TimeMs(row.updatedAt,now);if(row.createdAt)row.createdAt=r772TimeMs(row.createdAt,row.updatedAt);if(!row.rev)row.rev=Number(row.updatedAt)||now;row.deleted=!!row.deleted;COLUMNS.forEach(k=>{if(row[k]===undefined||row[k]===null)row[k]="";});row=r706BaseComputeRow(row);r954HydrateStartBaseAliases(row);return row;}
ensureRow=function(row){if(row&&typeof row==="object"){const signature=r711PreparedSignature(row),cached=r711PreparedRowCache.get(row);if(cached&&r711PreparedMatches(cached.signature,signature))return row;}row=r711EnsureBaseRow(row);a29Row("r711EnsureBaseRow",row);r706CanonicalBase(row);a29Row("r706CanonicalBase",row);const stages=r706ActiveStages(row);a29Row("r706ActiveStages",row);row=r706ApplySummaryWithStages(row,stages);a29Row("r706ApplySummaryWithStages",row);r711PreparedRowCache.set(row,{signature:r711PreparedSignature(row)});window.__TASUN_R711_SINGLE_PASS_ROW_PREPARATION__=true;return row;};
computeRow=function(row){row=r706BaseComputeRow(row||{});r706CanonicalBase(row);return r706ApplySummaryWithStages(row,r706ActiveStages(row));};
function r777StageType(stage){const text=r706Text(stage&&stage["階段類型"]||stage&&stage.type||"");if(text===R706_STAGE_START||/起始/.test(text))return R706_STAGE_START;if(text===R706_STAGE_SUPERVISOR||/監造.*回覆/.test(text))return R706_STAGE_SUPERVISOR;if(text===R706_STAGE_CONTRACTOR||/統包.*(回覆|來文)/.test(text))return R706_STAGE_CONTRACTOR;return text;}
function r777MutableStageHistory(row){let raw=row&&row[R706_STAGE_HISTORY_KEY];if(typeof raw==="string")try{raw=JSON.parse(raw);}catch(_e){raw=[];}if(!Array.isArray(raw))raw=[];row[R706_STAGE_HISTORY_KEY]=raw;return raw;}
function r777MutableExtensionHistory(row){let raw=row&&row["展延歷程"];if(typeof raw==="string")try{raw=JSON.parse(raw);}catch(_e){raw=[];}if(!Array.isArray(raw))raw=[];row["展延歷程"]=raw;return raw;}
function r777DocKey(value){return r706Text(value).replace(/[\s\u00A0\u3000\-—_./／\\()（）:：]+/g,"").toLowerCase();}
const R859_DUPLICATE_RESOLUTION_FIELD="__tasunDuplicateResolutionV1";
const R859_DUPLICATE_JOURNAL_KEY="tasun_duplicate_resolution_journal_v1";
const R859_DUPLICATE_JOURNAL_MAX=1024,R859_DUPLICATE_ROW_MAX=128;
function r859ResolutionIndex(loc){return loc&&loc.index!==undefined&&loc.index!==null?String(loc.index):"";}
function r859ResolutionKeyParts(rowUid,rowKey,docKey,loc){loc=loc||{};return [r706Text(rowUid||rowKey||""),r706Text(docKey||""),String(loc.kind||""),r706Text(loc.stageUid||""),r859ResolutionIndex(loc),r706Text(loc.field||"")].join("|");}
function r859NormalizeResolutionEntry(raw){if(!raw||typeof raw!=="object")return null;const loc=raw.locator&&typeof raw.locator==="object"?raw.locator:{kind:raw.kind,stageUid:raw.stageUid,index:raw.index,field:raw.field,dateField:raw.dateField};const entry={key:r706Text(raw.key),rowUid:r706Text(raw.rowUid),rowKey:r706Text(raw.rowKey),docNo:r706Text(raw.docNo),docKey:r706Text(raw.docKey||r777DocKey(raw.docNo)),stageLabel:r706Text(raw.stageLabel),sourcePath:r706Text(raw.sourcePath),locator:{kind:String(loc.kind||""),stageUid:r706Text(loc.stageUid||""),index:r859ResolutionIndex(loc),field:r706Text(loc.field||""),dateField:r706Text(loc.dateField||"")},resolvedAt:Number(raw.resolvedAt||raw.at||0)||0,resolvedBy:r706Text(raw.resolvedBy),source:r706Text(raw.source||"r859")};if(!entry.key)entry.key=r859ResolutionKeyParts(entry.rowUid,entry.rowKey,entry.docKey,entry.locator);return entry.key&&entry.docKey?entry:null;}
function r859ReadResolutionJournal(){const all=[];for(const store of [localStorage,sessionStorage]){try{const raw=store.getItem(R859_DUPLICATE_JOURNAL_KEY);if(!raw)continue;const parsed=JSON.parse(raw);if(Array.isArray(parsed))all.push(...parsed);}catch(_e){}}const map=new Map();all.map(r859NormalizeResolutionEntry).filter(Boolean).forEach(e=>{const old=map.get(e.key);if(!old||Number(e.resolvedAt||0)>=Number(old.resolvedAt||0))map.set(e.key,e);});return Array.from(map.values()).sort((a,b)=>Number(b.resolvedAt||0)-Number(a.resolvedAt||0)).slice(0,R859_DUPLICATE_JOURNAL_MAX);}
function r859WriteResolutionJournal(entries){const map=new Map();r859ReadResolutionJournal().concat(Array.isArray(entries)?entries:[]).map(r859NormalizeResolutionEntry).filter(Boolean).forEach(e=>{const old=map.get(e.key);if(!old||Number(e.resolvedAt||0)>=Number(old.resolvedAt||0))map.set(e.key,e);});const list=Array.from(map.values()).sort((a,b)=>Number(b.resolvedAt||0)-Number(a.resolvedAt||0)).slice(0,R859_DUPLICATE_JOURNAL_MAX),raw=JSON.stringify(list);for(const store of [localStorage,sessionStorage])try{store.setItem(R859_DUPLICATE_JOURNAL_KEY,raw);}catch(_e){}window.__TASUN_R859_DUPLICATE_RESOLUTION_JOURNAL__={count:list.length,at:Date.now()};return list;}
function r859RowResolutionEntries(row){let raw=row&&row[R859_DUPLICATE_RESOLUTION_FIELD];if(typeof raw==="string")try{raw=JSON.parse(raw);}catch(_e){raw=[];}return (Array.isArray(raw)?raw:[]).map(r859NormalizeResolutionEntry).filter(Boolean);}
function r859CollectResolutionEntries(list){const all=r859ReadResolutionJournal();(Array.isArray(list)?list:[]).forEach(row=>all.push(...r859RowResolutionEntries(row)));const map=new Map();all.forEach(e=>{const old=map.get(e.key);if(!old||Number(e.resolvedAt||0)>=Number(old.resolvedAt||0))map.set(e.key,e);});const out=Array.from(map.values());if(out.length)r859WriteResolutionJournal(out);return out;}
function r859EntryMatchesRow(entry,row){const uid=r706Text(row&&row.uid||row&&row.pk),key=logicalKey(row);return !!entry&&(!!entry.rowUid&&entry.rowUid===uid||!!entry.rowKey&&entry.rowKey===key);}
function r859AttachRowResolution(row,entry){const existing=r859RowResolutionEntries(row),map=new Map(existing.map(e=>[e.key,e])),old=map.get(entry.key);if(old&&Number(old.resolvedAt||0)>=Number(entry.resolvedAt||0))return false;map.set(entry.key,entry);const retained=Array.from(map.values()).sort((a,b)=>Number(a.resolvedAt||0)-Number(b.resolvedAt||0)||(a.key<b.key?-1:a.key>b.key?1:0)).slice(-R859_DUPLICATE_ROW_MAX);if(!retained.some(e=>e.key===entry.key))return false;row[R859_DUPLICATE_RESOLUTION_FIELD]=retained;return true;}
function r860PurgeResolvedMirrorSources(row,entry,stampBase){entry=r859NormalizeResolutionEntry(entry);if(!row||!entry||!entry.docKey)return false;const loc=entry.locator||{},docKey=entry.docKey;if(loc.kind==="rowStart")return false;let changed=false;if(r777DocKey(row["回覆文號\n(監造)"])===docKey){r777ClearField(row,"回覆文號\n(監造)");r777ClearUrl(row,"回覆文號\n(監造)");changed=true;}if(r777DocKey(row["回覆文號 (監造)"])===docKey){r777ClearField(row,"回覆文號 (監造)");r777ClearUrl(row,"回覆文號 (監造)");changed=true;}if(r777DocKey(row["展延實際提送文號"])===docKey){r777ClearField(row,"展延實際提送文號");r777ClearUrl(row,"展延實際提送文號");changed=true;}const ext=r777MutableExtensionHistory(row);ext.forEach(rec=>{if(!rec||r774Boolean(rec.deleted))return;let recChanged=false;["統包申請文號","監造回覆文號","統包實際再送文號"].forEach(fieldName=>{const value=r706Text(rec[fieldName]);if(value&&r777DocKey(value)===docKey){r777ClearField(rec,fieldName);r777ClearUrl(rec,fieldName);recChanged=true;}});if(recChanged){rec.updatedAt=Math.max(Number(rec.updatedAt||0)+1,Number(stampBase||Date.now()));rec.rev=Math.max(Number(rec.rev||0)+1,Number(rec.updatedAt||Date.now()));changed=true;}});return changed;}
function r862ResolutionMutationStamp(row,entry){const resolved=Math.max(1,Number(entry&&entry.resolvedAt||0)||1),current=Math.max(0,r772TimeMs(row&&row.updatedAt,0),Number(row&&row.rev||0)||0);return Math.max(resolved,current+1);}
function r859ApplyResolutionEntryToRow(row,entry,bump=true){entry=r859NormalizeResolutionEntry(entry);if(!row||!entry||!r859EntryMatchesRow(entry,row))return false;const loc=entry.locator||{},stampBase=r862ResolutionMutationStamp(row,entry),docKey=entry.docKey;let changed=r859AttachRowResolution(row,entry),target=null;if(loc.kind==="rowStart"){if(!r774Boolean(row.deleted)){row.deleted=true;changed=true;}r777MutableStageHistory(row).forEach(s=>{if(s&&!r774Boolean(s.deleted)){s.deleted=true;s.updatedAt=stampBase;s.rev=Math.max(Number(s.rev||0)+1,stampBase);changed=true;}});r777MutableExtensionHistory(row).forEach(r=>{if(r&&!r774Boolean(r.deleted)){r.deleted=true;r.updatedAt=stampBase;r.rev=Math.max(Number(r.rev||0)+1,stampBase);changed=true;}});}else if(loc.kind==="stage"){const h=r777MutableStageHistory(row),idx=Number(loc.index);target=h.find(s=>r706Text(s&&s["階段UID"]||s&&s.uid||s&&s.stageUid)===r706Text(loc.stageUid));if(!target&&Number.isInteger(idx)&&idx>=0&&h[idx]&&(!docKey||r777DocKey(h[idx]["文號"])===docKey))target=h[idx];if(!target)target=h.find(s=>s&&r777DocKey(s["文號"])===docKey);if(target&&!r774Boolean(target.deleted)){target.deleted=true;target.updatedAt=stampBase;target.rev=Math.max(Number(target.rev||0)+1,stampBase);changed=true;r777RechainStages(row);}}else if(loc.kind==="extension"){const h=r777MutableExtensionHistory(row),idx=Number(loc.index);target=Number.isInteger(idx)&&idx>=0?h[idx]:null;if(!target&&docKey)target=h.find(r=>r&&r777DocKey(r[loc.field])===docKey);if(target&&!r774Boolean(target.deleted)){target.deleted=true;target.updatedAt=stampBase;target.rev=Math.max(Number(target.rev||0)+1,stampBase);changed=true;}}else if(loc.kind==="legacy"){const before=r706Text(row[loc.field]);if(before&&(!docKey||r777DocKey(before)===docKey)){r777ClearField(row,loc.field);if(loc.dateField)r777ClearField(row,loc.dateField);r777ClearUrl(row,loc.field);changed=true;}}if(r860PurgeResolvedMirrorSources(row,entry,stampBase))changed=true;if(changed&&bump){row.updatedAt=stampBase;row.rev=Math.max(Number(row.rev||0)+1,stampBase);row.pk=row.uid;if(loc.kind!=="rowStart"&&!r774Boolean(row.deleted))row.deleted=false;}return changed;}
function rOfficialDuplicateReplayAttachmentSafe(before,after){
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

 try{assertOfficialOrdinaryAttachmentUnchanged(before,after);return true;}catch(_e){return false;}
}
function rOfficialTryDuplicateReplay(row,entry,apply){
 try{
  const candidate=JSON.parse(JSON.stringify(row));
  if(!apply(candidate,entry,true))return "unchanged";
  if(!rOfficialDuplicateReplayAttachmentSafe(row,candidate))return "deferred";
  for(const key of Object.keys(row))if(!Object.hasOwn(candidate,key))delete row[key];
  Object.assign(row,candidate);return "changed";
 }catch(_e){return "deferred";}
}
let rOfficialDuplicateReplayBlockedRun=0;
function r859ApplyDuplicateResolutionJournal(list,reason,ledgerSources){const source=Array.isArray(list)?list:[],sources=source.concat(Array.isArray(ledgerSources)?ledgerSources:[]),entries=r859CollectResolutionEntries(sources),base=dedupe(source);let changed=0,deferred=0;base.forEach(row=>entries.forEach(entry=>{if(!r859EntryMatchesRow(entry,row))return;const outcome=rOfficialTryDuplicateReplay(row,entry,r859ApplyResolutionEntryToRow);if(outcome==="changed")changed++;else if(outcome==="deferred"){deferred++;if(r792ActiveSyncRunId>0)rOfficialDuplicateReplayBlockedRun=r792ActiveSyncRunId;}}));const out=dedupe(base);window.__TASUN_R859_DETAIL_RESOLUTION_APPLY__={reason:String(reason||""),entries:entries.length,changed,deferred,rows:out.length,at:Date.now()};return out;}
function r777ClearField(obj,key){if(!obj)return;const flat=String(key||"").replace(/\n/g," "),compact=flat.replace(/\s+/g,"");Object.keys(obj).forEach(name=>{const candidate=String(name).replace(/\n/g," "),candidateCompact=candidate.replace(/\s+/g,"");if(candidate===flat||candidateCompact===compact)obj[name]="";});if(!Object.prototype.hasOwnProperty.call(obj,key))obj[key]="";}
function r777ClearUrl(obj,field){if(!obj)return;r706UrlKeys(field).forEach(key=>{if(Object.prototype.hasOwnProperty.call(obj,key))obj[key]="";});}
function r777RechainStages(row){const history=r777MutableStageHistory(row),active=history.filter(stage=>stage&&!r774Boolean(stage.deleted)).sort((a,b)=>Number(a["階段序號"]||0)-Number(b["階段序號"]||0));let previous=r706Text(row["文號"]),order=0,sup=0,con=0;active.forEach(stage=>{stage["階段序號"]=++order;const type=r777StageType(stage);if(type===R706_STAGE_START){stage["同類次數"]=1;r806NormalizeStageParents(stage);previous=r706Text(row["文號"])||previous;}else{r806NormalizeStageParents(stage,previous);if(type===R706_STAGE_SUPERVISOR)stage["同類次數"]=++sup;else stage["同類次數"]=++con;previous=r706Text(stage["文號"])||previous;}});return history;}
const R766_SKIP_TEXT_KEY_RE=/(?:__url|_url|url|超連結|href|token|bearer|uid|pk|resourcekey|dbname|tableid|updatedat|deletedat|rev)$/i;
function r766NormalizeKnownTextFields(target,fields){
  if(!target||typeof target!=="object")return false;
  let changed=false;
  (fields||[]).forEach(field=>{
    if(!field||R766_SKIP_TEXT_KEY_RE.test(String(field)))return;
    const value=target[field];
    if(typeof value!=="string")return;
    const clean=normalizeText(value);
    if(clean!==value){target[field]=clean;changed=true;}
  });
  return changed;
}
function r766NormalizeLooseVisibleObject(target){
  if(!target||typeof target!=="object")return false;
  let changed=false;
  const stack=[target],seen=new Set();
  while(stack.length){
    const current=stack.pop();
    if(!current||typeof current!=="object"||seen.has(current))continue;
    seen.add(current);
    Object.keys(current).forEach(key=>{
      if(R766_SKIP_TEXT_KEY_RE.test(String(key)))return;
      const value=current[key];
      if(typeof value==="string"){
        const clean=normalizeText(value);
        if(clean!==value){current[key]=clean;changed=true;}
      }else if(value&&typeof value==="object"){
        stack.push(value);
      }
    });
  }
  stack.length=0;seen.clear();
  return changed;
}
function r766NormalizeLoadedRowWhitespace(row,touchMeta=true){
  if(!row||typeof row!=="object")return false;
  let changed=false;
  changed=r766NormalizeKnownTextFields(row,Array.from(new Set([...(Array.isArray(COLUMNS)?COLUMNS:[]),...R706_BASE_FIELDS])))||changed;
  let history=row[R706_STAGE_HISTORY_KEY],historyWasString=typeof history==="string";
  if(historyWasString){try{history=JSON.parse(history);}catch(_e){history=[];}}
  if(Array.isArray(history)){
    history.forEach(stage=>{
      if(!stage||typeof stage!=="object")return;
      const type=r706Text(stage["階段類型"]||stage.type||"");
      const fields=type===R706_STAGE_START?R706_BASE_FIELDS:type===R706_STAGE_SUPERVISOR?R706_SUPERVISOR_FIELDS:R706_CONTRACTOR_FIELDS;
      const stageChanged=r766NormalizeKnownTextFields(stage,fields)||r766NormalizeKnownTextFields(stage,["階段類型","來源文號","主旨","文號"])||r766NormalizeLooseVisibleObject(stage);
      if(stageChanged){changed=true;if(touchMeta){const now=Date.now();stage.updatedAt=now;stage.rev=Math.max(Number(stage.rev||0)+1,now);}}
    });
    if(historyWasString||row[R706_STAGE_HISTORY_KEY]!==history)row[R706_STAGE_HISTORY_KEY]=history;
  }
  let extensions=row["展延歷程"],extensionsWasString=typeof extensions==="string";
  if(extensionsWasString){try{extensions=JSON.parse(extensions);}catch(_e){extensions=[];}}
  if(Array.isArray(extensions)){
    extensions.forEach(record=>{if(r766NormalizeLooseVisibleObject(record)){changed=true;if(touchMeta){const now=Date.now();record.updatedAt=now;record.rev=Math.max(Number(record.rev||0)+1,now);}}});
    if(extensionsWasString||row["展延歷程"]!==extensions)row["展延歷程"]=extensions;
  }
  if(changed&&touchMeta){const now=Date.now();row.updatedAt=now;row.rev=Math.max(Number(row.rev||0)+1,now);}
  return changed;
}
function r822PositiveDeadlineDays(value){const text=r706Text(value),match=text.match(/-?\d+/),days=match?Math.trunc(Number(match[0])):NaN;return Number.isFinite(days)&&days>=1?days:null;}
function r822SupervisorDeadlineDays(row,legacyDeadlineDays){const canonical=r822PositiveDeadlineDays(row&&[row["處理期限(日)\n(監造)"],row["處理期限(日)(監造)"],row["處理期限(日) (監造)"]].find(r706Text));if(canonical!==null)return{days:canonical,source:"start-supervisor-process-limit"};const legacy=r822PositiveDeadlineDays(legacyDeadlineDays);return{days:legacy,source:legacy!==null?"legacy-reply-days-fallback":"missing"};}
function r822SupervisorDuePolicy(currentValue,processDate,deadlineDays,needReply,row){const deadline=r822SupervisorDeadlineDays(row,deadlineDays),days=deadline.days;if(r706No(needReply))return{value:"結案",days,readOnly:true,source:"no-reply-closed",daysSource:deadline.source};const automatic=days!==null&&!!r706Date(processDate),current=r706Text(currentValue),staleClosed=/^(?:結案|已結案)$/.test(current);return{value:automatic?r706Due(processDate,days):(staleClosed?"":current),days,readOnly:automatic,source:automatic?"supervisor-issue-date-plus-start-process-days-inclusive":"manual",daysSource:deadline.source};}

const a29Clone=x=>JSON.parse(JSON.stringify(x));
const a29Phases=new Map(),a29RowPhases=new Map();let a29InEnsure=false;
const a29Batch=(n,rows)=>{if(a29Phases.has(n))throw Error("TRACE_DUP");a29Phases.set(n,a29Clone(rows));};
const a29Row=(n,row)=>{if(!a29InEnsure)return;const a=a29RowPhases.get(n)||[];a.push(a29Clone(row));a29RowPhases.set(n,a);};
function a29Profile(left,right){
 const obj=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
 const fields=[...COLUMNS,...R706_BASE_FIELDS,...R706_SUPERVISOR_FIELDS,...R706_CONTRACTOR_FIELDS,...Object.keys(LEGACY_FIELD_MAP),...Object.values(LEGACY_FIELD_MAP),"uid","pk","rev","updatedAt","createdAt","deleted","resourceKey","tableId","dbName","文件處理歷程","展延歷程","監造回覆明細清單","階段UID","階段類型","階段序號","同類次數","stageUid","replyUid","回覆明細UID","展延紀錄UID","來源文號","上階文號","上階文號清單","現行處理文號__manual","現行處理文號__manual_url","是否展延__manual","展延實際提送文號","展延實際提送日","展延提送狀態","統包申請文號","統包實際再送文號","監造回覆文號","是否逾期","監造審查天數","__tasunDuplicateResolutionV1"];
 const known=new Set(fields.flatMap(k=>[k,k+"__url",k+"_url",k+"URL"]));
 const unknown="[unlisted-field]",missing=Symbol("missing");
 const type=x=>x===missing?"missing":x===null?"null":Array.isArray(x)?"array":x===""?"empty-string":typeof x;
 const identity=new Set(["uid","pk","rev","updatedAt","createdAt","deleted","resourceKey","tableId","dbName","項次","階段UID","回覆明細UID","展延紀錄UID"]);
 function category(path){const last=path.at(-1),p=path.slice(0,-1).join("/"),f=last?.replace(/\\n/g,"").replace(/[\s　]/g,"");
  if(path.includes(unknown))return "unknown";
  if(identity.has(last))return "protected-identity-version";
  if(/(?:__url|_url|URL|附件|連結)$/.test(last||""))return "protected-attachment-or-link";
  if((p===""&&["距今日天數(監造)","距今日數(展延)","展延距今日天數","展延距今天數"].includes(f))||(p==="文件處理歷程/*"&&["展延距今日天數","展延距今天數","統包需回覆距今天數","處理期限距今天數(監造)"].includes(f))||(p==="文件處理歷程/*/監造回覆明細清單/*"&&f==="統包需回覆距今天數")||(p==="展延歷程/*"&&["是否逾期","監造審查天數"].includes(f)))return "existing-comparator-derived";
  return "requires-semantic-review";
 }
 let nodes=0,changedRows=0,unmatchedRows=0,differences=0,unlistedDifferences=0;const groups=new Map();
 function walk(a,b,path,depth){if(++nodes>100000||depth>18)throw Error("PROFILE_LIMIT");if(a===b)return false;
  if(obj(a)&&obj(b)){let ch=false;for(const k of new Set([...Object.keys(a),...Object.keys(b)])){const parent=path.join("/");const allowed=!path.includes(unknown)&&(parent===""||parent==="文件處理歷程/*"||parent==="文件處理歷程/*/監造回覆明細清單/*"||parent==="展延歷程/*")&&known.has(k);if(walk(Object.hasOwn(a,k)?a[k]:missing,Object.hasOwn(b,k)?b[k]:missing,path.concat(allowed?k:unknown),depth+1))ch=true;}return ch;}
  if(Array.isArray(a)&&Array.isArray(b)){let ch=false;for(let i=0;i<Math.max(a.length,b.length);i++)if(walk(i<a.length?a[i]:missing,i<b.length?b[i]:missing,path.concat("*"),depth+1))ch=true;return ch;}
  const f={fieldPath:path,beforeType:type(a),afterType:type(b),category:category(path),count:0},key=JSON.stringify([f.fieldPath,f.beforeType,f.afterType]),g=groups.get(key)||f;g.count++;groups.set(key,g);differences++;if(path.includes(unknown))unlistedDifferences++;return true;
 }
 function map(rows){const m=new Map();for(const r of rows){if(!obj(r)||typeof r.uid!=="string"||!r.uid||m.has(r.uid))throw Error("TRACE_IDENTITY");m.set(r.uid,r);}return m;}
 const a=map(left),b=map(right);for(const [uid,row] of a){if(!b.has(uid)){unmatchedRows++;continue;}if(walk(row,b.get(uid),[],0))changedRows++;b.delete(uid);}unmatchedRows+=b.size;
 if(groups.size>240)throw Error("PROFILE_LIMIT");
 return {rowsBefore:left.length,rowsAfter:right.length,changedRows,unmatchedRows,differences,unlistedDifferences,fields:[...groups.values()].sort((a,b)=>JSON.stringify(a.fieldPath).localeCompare(JSON.stringify(b.fieldPath))||a.beforeType.localeCompare(b.beforeType)||a.afterType.localeCompare(b.afterType))};
}
function a29Report(p){
 const get=n=>{const a=a29Phases.get(n)||a29RowPhases.get(n);if(!a||a.length!==8)throw Error("TRACE_INCOMPLETE");return a;};
 const points=["prepare-input","r711EnsureBaseRow","r706CanonicalBase","r706ActiveStages","r706ApplySummaryWithStages","ensureRow","r766NormalizeLoadedRowWhitespace","r829AuditBlankPrimaryRows","dedupe","r859ApplyDuplicateResolutionJournal","prepare-return"];
 const checkpoints=points.slice(1).map((n,i)=>({function:n,...a29Profile(get(points[i]),get(n))}));
 const phases=["raw","remote","prepared","unique","candidate"];
 const stages=phases.slice(1).map((n,i)=>({stage:n,...a29Profile(p[phases[i]],p[n])}));
 stages.push({stage:"raw-to-final-candidate",...a29Profile(p.raw,p.candidate)});
 if(rOfficialRecoveryStable(get("prepare-input"))!==rOfficialRecoveryStable(p.remote)||rOfficialRecoveryStable(get("prepare-return"))!==rOfficialRecoveryStable(p.prepared))throw Error("TRACE_DIVERGED");
 const knownRejection=new Set(["none","plan-not-projection-only","local-mutation-or-journal","raw-coverage","raw-generation-mismatch","candidate-mismatch","empty-local-unproven","local-intent-mismatch","invalid-or-ambiguous-input"]);
 if(!knownRejection.has(p.rejection))throw Error("REJECTION");
 return {sourceSha,sourceBlob,offlineOnly:true,authorizesSync:false,projectionCount:p.projectionCount,plannedMergeCount:p.plannedMergeCount,strictCandidateEqual:p.strictCandidateEqual,proof:p.proof,rejection:p.rejection,checkpoints,stages};
}

const a197Result=(()=>{const a197Copy=x=>JSON.parse(JSON.stringify(x));
const a197Raw=rOfficialExactDeltaRows(a197Copy(input)),a197Remote=r865PureWorkerRows(a197Copy(a197Raw),"r865-initial-remote"),a197Expected=a197Copy(a197Remote),a197RemoteStage=a197Copy(a197Remote);
const a197Prepared=r792PrepareSyncRows(a197Expected,"r865-before-delta-merge-stable-v4-1",RESOURCE_KEY),a197PreparedStage=a197Copy(a197Prepared);
const a197Unique=r793EnsureUidLogicalKeyUniqueness(a197Remote,a197Prepared,"r865-protocol-stable-v4-attempt-1"),a197UniqueStage=a197Copy(a197Unique);
const a197Candidate=r859ApplyDuplicateResolutionJournal(a197Unique,"r865-roundtrip-candidate-stable-v4-1",a197Expected),a197CandidateStage=a197Copy(a197Candidate),a197Plan=r837BuildMergePlan(a197Candidate,a197Remote,"stable-v4-1");
const a197Proof=rOfficialReadOnlyProjectionAuthority(a197Plan,a197Candidate,[],a197Remote,a197Raw,true),a197Last=(window.__TASUN_OFFICIAL_DOCS_R792_SYNC_DIAGNOSTICS__||[]).filter(x=>x.stage==="r865-read-only-projection-rejected").at(-1);
return {raw:a197Raw,remote:a197RemoteStage,prepared:a197PreparedStage,unique:a197UniqueStage,candidate:a197CandidateStage,projectionCount:a197Plan.reasons.projection,plannedMergeCount:a197Plan.mergeCount,strictCandidateEqual:rOfficialSyncComputedProjectionEqual(a197Candidate,a197Raw,false),proof:!!a197Proof,rejection:a197Last?.reason||"none"};})();const a197Stats=a197Env.stats();if(a197Stats.generated||a197Stats.unsupported)throw Error("NONDETERMINISTIC_PROJECTION");return a29Report(a197Result);
}

export function analyze(input){
 const obj=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
 const exact=(x,keys)=>obj(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
 const validVersion=x=>Number.isSafeInteger(x)&&x>0;
 const norm=x=>String(x||"").trim();
 if(!exact(input,["epoch","rows"])||!Number.isSafeInteger(input.epoch)||input.epoch<1577836800000||input.epoch>4102444800000||!Array.isArray(input.rows)||input.rows.length!==8)throw Error("INPUT_SCOPE");
 let bytes=0;const ids=new Set(),logical=new Set();
 const rows=input.rows.map(r=>{
  if(!exact(r,["resourceKey","uid","data","updatedAt","rev","deleted"])||r.resourceKey!=="official-documents"||typeof r.uid!=="string"||!r.uid||r.uid!==r.uid.trim()||ids.has(r.uid)||!validVersion(r.rev)||!validVersion(r.updatedAt)||r.deleted!==0||typeof r.data!=="string")throw Error("INPUT_SCOPE");
  ids.add(r.uid);bytes+=r.data.length;if(bytes>1048576)throw Error("INPUT_LIMIT");
  const data=JSON.parse(r.data);
  if(!obj(data)||["uid","pk","resourceKey"].some(k=>Object.hasOwn(data,k)&&data[k]!==(k==="resourceKey"?r.resourceKey:r.uid))||["rev","updatedAt"].some(k=>Object.hasOwn(data,k)&&data[k]!==r[k])||(Object.hasOwn(data,"deleted")&&data.deleted!==false&&data.deleted!==0))throw Error("INPUT_IDENTITY");
  const h={resourceKey:String(r.resourceKey),uid:String(r.uid),...data,updatedAt:Number(r.updatedAt),rev:Number(r.rev),deleted:!!r.deleted};
  const rk=norm(h.resourceKey),table=norm(h.tableId||h.table_id||h.dbName||h.db_name||""),source=norm(h.sourceId||h.source_id||h.buttonId||h.button_id||h.key||"");
  const key=[rk,table,source?"source":"uid",source?source.toLowerCase():norm(h.uid||h.pk||h.uuid||"")].join("::");
  if(logical.has(key))throw Error("INPUT_LOGICAL_COLLISION");logical.add(key);return h;
 }).sort((a,b)=>Number(b.updatedAt||0)-Number(a.updatedAt||0));
 return replay(rows,input.epoch);
}


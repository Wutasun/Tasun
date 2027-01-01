// A19-23: independent client. Import is inert. Live use requires separate operator approval.
import {request as httpsRequest} from 'node:https';
import {mkdirSync,openSync,closeSync} from 'node:fs';
import {join,isAbsolute} from 'node:path';
import {pathToFileURL} from 'node:url';
export const HOST='tasun-worker-staging.wutasun.workers.dev';
export const PATH='/api/tasun/official-documents/projection-readonly-a197';
export const ORIGIN='https://tasun-auth-roster-preview.tasun-g3-pr104-preview.pages.dev';
export const BASELINE='ad15b17c-a04b-4c01-8cea-06c89f669c37';
const ROLLBACK='e13c044a-6113-4579-b156-8f23a00dee0e';
export const SOURCE_SHA='945bdab52ccc1615e0852ebcf5134eda25c875b0',SOURCE_BLOB='e0a2cfcca93e2aae66effb27038d39fac1fa1e01';
export const MARKER='A19-23-candidate-mismatch-attempted';
const stageNames=['remote','prepared','unique','candidate','raw-to-final-candidate'];
const schema=['uid','pk','rev','updatedAt','createdAt','deleted','resourceKey','dbName','tableId','項次','主旨','文號','備註','文件處理歷程','展延歷程','監造回覆明細清單','階段UID','階段類型','階段序號','stageUid','展延次數','展延紀錄UID','回覆明細UID','是否展延','是否展延__manual','現行處理文號','現行處理文號__manual','現行處理文號__manual_url','距今日天數(監造)','距今日天數 (監造)','距今日數(展延)','展延距今日天數','展延距今天數','統包需回覆距今天數','處理期限距今天數(監造)','是否逾期','監造審查天數','附件','附件連結','文件連結','到期日期(監造)','處理期限(日)(監造)','來/發文日期','收文日期(監造)','文件編號 (來文)','文件名稱 (來文)','__tasunDuplicateResolutionV1'];
const segments=new Set([...schema.flatMap(k=>[k,k+'URL',k+'_url',k+'__url']),'[unlisted-field]','*','[row]']);
const types=new Set(['missing','null','array','empty-string','string','number','boolean','object']);
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const exact=(v,keys)=>obj(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const count=(x,max=100000)=>Number.isSafeInteger(x)&&x>=0&&x<=max;
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const errors=new Set(['BAD_INPUT','DIAGNOSTIC_DISABLED','DIAGNOSTIC_UNAVAILABLE','AUTHORITY_UNCONFIRMED','AUTHORITY_CHANGED','SNAPSHOT_CHANGED','FORBIDDEN','METHOD','PROJECTOR_UNAVAILABLE','HYDRATION_IDENTITY']);
const codes=new Set(['INPUT','SESSION','WINDOW','SETTINGS_EVIDENCE','ALREADY_ATTEMPTED','MARKER_UNAVAILABLE','TRANSPORT','HTTP_STATUS','NO_STORE','REPORT','INPUT_LIMIT',...errors]);
const failure=code=>Object.assign(new Error('STOP'),{safeCode:code});
const check=(v,c)=>{if(!v)throw failure(c)};
const time=x=>typeof x==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(Date.parse(x)).toISOString()===x.replace('Z','.000Z')?Date.parse(x):NaN;
export function confirmation(v){return 'SEPARATELY APPROVED A197 STAGING 100% FOUR FLAGS D1 ACCESS IDLE '+v.version+' '+v.start+' '+v.end;}
export function verifyInput(v,now){
 check(exact(v,['token','expires','version','start','end','confirmation']),'INPUT');
 check(typeof v.token==='string'&&v.token.length<=8192&&/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(v.token),'SESSION');
 check(uuid(v.version)&&v.version!==BASELINE&&v.version!==ROLLBACK&&v.confirmation===confirmation(v),'SETTINGS_EVIDENCE');
 const start=time(v.start),end=time(v.end),expires=time(v.expires);
 check(Number.isFinite(now)&&Number.isFinite(start)&&Number.isFinite(end)&&end>start&&end-start<=1800000&&now>=start&&now<end-600000&&expires>=end+120000,'WINDOW');
}
function safeField(s){
 if(typeof s!=='string'||s.length>2048||!s.length)return false;
 // One approved schema key itself contains a slash; use token matching, not raw split.
 const memo=new Map();
 function match(i,d){
  if(i===s.length)return true;
  if(d>20)return false;
  const key=i+':'+d;if(memo.has(key))return memo.get(key);
  for(const k of segments)if(s.startsWith(k,i)){
   const j=i+k.length;if(j===s.length||s[j]==='/'&&j+1<s.length&&match(j+1,d+1)){memo.set(key,true);return true;}
  }
  memo.set(key,false);return false;
 }
 return match(0,0);
}
export function validateReport(v){
 check(exact(v,['ok','readOnly','scope','snapshotsEqual','sourceSha','sourceBlob','projectionCount','plannedMergeCount','strictCandidateEqual','rejection','stages'])&&v.ok===true&&v.readOnly===true&&v.snapshotsEqual===true&&v.scope==='A197_OFFICIAL_DOCUMENTS_ONLY'&&v.sourceSha===SOURCE_SHA&&v.sourceBlob===SOURCE_BLOB&&v.projectionCount===4&&v.plannedMergeCount===0&&v.strictCandidateEqual===false&&v.rejection==='candidate-mismatch'&&Array.isArray(v.stages)&&v.stages.length===5,'REPORT');
 const stages=v.stages.map((s,i)=>{
  check(exact(s,['stage','rowsBefore','rowsAfter','changedRows','unmatchedRows','differences','unlistedDifferences','fields'])&&s.stage===stageNames[i]&&s.rowsBefore===8&&s.rowsAfter===8&&count(s.changedRows,8)&&count(s.unmatchedRows,16)&&count(s.differences)&&count(s.unlistedDifferences,s.differences)&&Array.isArray(s.fields)&&s.fields.length<=120,'REPORT');
  const keys=new Set();let total=0,unlisted=0;
  const fields=s.fields.map(f=>{
   check(exact(f,['field','beforeType','afterType','count'])&&safeField(f.field)&&types.has(f.beforeType)&&types.has(f.afterType)&&count(f.count)&&f.count>0,'REPORT');
   const k=JSON.stringify([f.field,f.beforeType,f.afterType]);check(!keys.has(k),'REPORT');keys.add(k);total+=f.count;if(f.field.includes('[unlisted-field]'))unlisted+=f.count;
   return {field:f.field,beforeType:f.beforeType,afterType:f.afterType,count:f.count};
  });
  check(total===s.differences&&unlisted===s.unlistedDifferences&&(s.differences===0)===(s.changedRows===0),'REPORT');
  return {stage:stageNames[i],rowsBefore:8,rowsAfter:8,changedRows:s.changedRows,unmatchedRows:s.unmatchedRows,differences:total,unlistedDifferences:unlisted,fields};
 });
 return {ok:true,readOnly:true,scope:'A197_OFFICIAL_DOCUMENTS_ONLY',snapshotsEqual:true,sourceSha:SOURCE_SHA,sourceBlob:SOURCE_BLOB,projectionCount:4,plannedMergeCount:0,strictCandidateEqual:false,rejection:'candidate-mismatch',stages};
}
export function makeTransport(requestFn=httpsRequest){
 return token=>new Promise((resolve,reject)=>{
  let req,timer,settled=false;const finish=(err,v)=>{if(settled)return;settled=true;clearTimeout(timer);if(err)reject(failure('TRANSPORT'));else resolve(v);};
  try{
   req=requestFn({hostname:HOST,port:443,path:PATH,method:'POST',agent:false,rejectUnauthorized:true,headers:{Origin:ORIGIN,Authorization:'Bearer '+token,Accept:'application/json','Accept-Encoding':'identity'}},res=>{
    const chunks=[];let n=0;
    res.on('data',c=>{n+=c.length;if(n>1048576){finish(true);res.destroy();req.destroy();return;}chunks.push(c);});
    res.on('error',()=>finish(true));res.on('aborted',()=>finish(true));
    res.on('end',()=>{if(!res.complete)return finish(true);finish(false,{status:res.statusCode,cache:res.headers['cache-control'],body:Buffer.concat(chunks).toString('utf8')});});
   });
   req.on('error',()=>finish(true));timer=setTimeout(()=>{finish(true);req.destroy()},30000);req.end();
  }catch{finish(true);}
 });
}
export async function runOnce(v,{now=Date.now,mark,transport}){
 let attempted=false,status=null;
 try{
  verifyInput(v,now());
  // Atomic persistent local mark BEFORE transport. Failure consumes the attempt.
  await mark();attempted=true;
  verifyInput(v,now());
  const q=await transport(v.token);
  status=Number.isInteger(q?.status)&&q.status>=100&&q.status<=599?q.status:null;
  check(typeof q?.cache==='string'&&q.cache.split(',').some(x=>x.trim().toLowerCase()==='no-store'),'NO_STORE');
  check(typeof q.body==='string'&&q.body.length<=1048576,'REPORT');
  let body;try{body=JSON.parse(q.body)}catch{throw failure('REPORT')}
  if(status!==200){if(exact(body,['ok','error'])&&body.ok===false&&errors.has(body.error))throw failure(body.error);throw failure('HTTP_STATUS');}
  return {attempted,status,result:validateReport(body)};
 }catch(e){return {attempted,status,error:codes.has(e?.safeCode)?e.safeCode:'TRANSPORT',disableNow:true};}
}
function markLocal(){
 const root=process.env.LOCALAPPDATA;check(typeof root==='string'&&isAbsolute(root),'MARKER_UNAVAILABLE');
 try{const dir=join(root,'Tasun','A197');mkdirSync(dir,{recursive:true});closeSync(openSync(join(dir,MARKER),'wx',0o600));}
 catch(e){throw failure(e?.code==='EEXIST'?'ALREADY_ATTEMPTED':'MARKER_UNAVAILABLE')}
}
async function cli(){
 if(process.argv.length!==3||process.argv[2]!=='--run')return {attempted:false,status:null,error:'INPUT',disableNow:true};
 let n=0,parts=[];
 for await(const c of process.stdin){n+=c.length;if(n>16384)return {attempted:false,status:null,error:'INPUT_LIMIT',disableNow:true};parts.push(c);}
 let input;try{input=JSON.parse(Buffer.concat(parts).toString('utf8').replace(/^\uFEFF/,''))}catch{return {attempted:false,status:null,error:'INPUT',disableNow:true}}
 return runOnce(input,{mark:markLocal,transport:makeTransport()});
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)cli().then(v=>{console.log(JSON.stringify(v));if(!v.result)process.exitCode=1;}).catch(()=>{console.log('{"attempted":false,"status":null,"error":"INPUT","disableNow":true}');process.exitCode=1;});

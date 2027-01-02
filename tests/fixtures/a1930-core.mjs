// A19-30 one-shot candidate. Import is inert. No automatic cloud execution.
import {analyze} from './a1929-static.mjs';
export const DB='ca30bb1d-314a-44e3-b889-08b30a0eba27';
export const PROD_DB='ecb1ff1d-eb3d-4fe8-ba2c-8b7cc884bd84';
export const PAGES='457d0249-1dfd-414d-9d2e-a7c7964e8357',WORKER='88f87d1d-3692-4aea-8fc4-e37b62a78b8f';
export const SOURCE='945bdab52ccc1615e0852ebcf5134eda25c875b0',ANALYZER='a415f2f1978a2e97e89bd77ccfe6164a3c7d0f61';
export const MARKER='A19-30-staging-d1-read-attempted';
export const SQL='SELECT resourceKey, uid, data, updatedAt, rev, deleted FROM tasun_rows WHERE resourceKey=? ORDER BY updatedAt DESC, uid ASC LIMIT 9';
export const REQUEST_BODY=JSON.stringify({sql:SQL,params:['official-documents']});
export const MAX_BYTES=2097152;
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const exact=(x,k)=>object(x)&&Object.keys(x).length===k.length&&k.every(y=>Object.hasOwn(x,y));
const stop=()=>{throw Error('STOP');};
const accountOK=x=>typeof x==='string'&&/^[a-f0-9]{32}$/.test(x);
const tokenOK=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,512}$/.test(x);
const keys=['account','verifiedAccount','database','productionDatabase','pagesDeployment','workerVersion','sourceSha','analyzerSha','verifiedAt','expiresAt','permission','scope','accountRiskApproved','isolationConfirmed','idleConfirmed','diagnosticOffConfirmed','qaFlagConfirmed','testDataConfirmed','oneComputerConfirmed','approval'];
export function validatePlan(plan,now){
 if(!exact(plan,keys)||!accountOK(plan.account)||plan.verifiedAccount!==plan.account||plan.database!==DB||plan.productionDatabase!==PROD_DB||plan.database===plan.productionDatabase||plan.pagesDeployment!==PAGES||plan.workerVersion!==WORKER||plan.sourceSha!==SOURCE||plan.analyzerSha!==ANALYZER||!Number.isSafeInteger(now)||!Number.isSafeInteger(plan.verifiedAt)||!Number.isSafeInteger(plan.expiresAt)||plan.verifiedAt>now||now-plan.verifiedAt>600000||plan.expiresAt<=now+60000||plan.expiresAt-plan.verifiedAt>3600000||plan.permission!=='D1 Read only'||!['database','account'].includes(plan.scope)||plan.accountRiskApproved!==(plan.scope==='account')||['isolationConfirmed','idleConfirmed','diagnosticOffConfirmed','qaFlagConfirmed','testDataConfirmed','oneComputerConfirmed'].some(k=>plan[k]!==true)||plan.approval!=='SEPARATELY_APPROVED_A1930_SINGLE_STAGING_READ')stop();
 return true;
}
export function parsePacket(packet){
 if(!object(packet)||packet.success!==true||!Array.isArray(packet.errors)||packet.errors.length!==0||!Array.isArray(packet.result)||packet.result.length!==1)stop();
 const r=packet.result[0];
 if(!object(r)||r.success!==true||!object(r.meta)||r.meta.rows_written!==0||r.meta.changes!==0||r.meta.changed_db!==false||r.meta.served_by_primary!==true||!Array.isArray(r.results)||r.results.length!==8)stop();
 return r.results;
}
export async function execute({plan,tokenProvider,consume,transport,now=Date.now}={}){
 let markerConsumed=false,requests=0,token='',step='PRECHECK';
 const result=(status,more={})=>({status,markerConsumed,requests,authorizesSync:false,...more});
 try{
  validatePlan(plan,now());
  if(typeof tokenProvider!=='function'||typeof consume!=='function'||typeof transport!=='function')stop();
  step='GUARD';consume();markerConsumed=true;
  step='TOKEN';token=await tokenProvider();if(!tokenOK(token))stop();
  step='PRECHECK';const epoch=now();validatePlan(plan,epoch);
  const url='https://api.cloudflare.com/client/v4/accounts/'+plan.account+'/d1/database/'+DB+'/query';
  step='TRANSPORT';requests++;
  const packet=await transport(url,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json','Cache-Control':'no-store','Accept-Encoding':'identity'},body:REQUEST_BODY});
  token='';step='RESPONSE';const rows=parsePacket(packet);
  step='OFFLINE';const report=analyze({epoch,rows});
  if(report.authorizesSync!==false||report.offlineOnly!==true||report.sourceSha!==SOURCE)stop();
  return result('OBSERVATION_ONLY',{rowsWritten:0,historicalGenerationProven:false,report});
 }catch{return result('A1930_'+step+'_STOP');}finally{token='';}
}

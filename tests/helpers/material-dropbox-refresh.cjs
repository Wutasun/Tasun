'use strict';
// Offline prototype only. No runtime import, live credentials, database or deployment.
function createRefreshService({vault,exchange,authorize,now=Date.now}){
 const pending=new Map();
 async function refresh(session){
  const principal=await authorize(session);
  if(!principal||!principal.id||!['admin','write'].includes(principal.role))throw Error('forbidden');
  const key=principal.id;
  if(pending.has(key)){await pending.get(key).catch(()=>{});return refresh(session);}
  const task=(async()=>{
   const record=await vault.read(key);
   if(!record||!record.refreshToken)throw Error('reauthorize');
   const result=await exchange(record.refreshToken);
   if(!result||typeof result.access_token!=='string'||!result.access_token||!Number.isFinite(result.expires_in)||result.expires_in<=0)throw Error('invalid exchange');
   const current=await authorize(session);
   if(!current||current.id!==key||!['admin','write'].includes(current.role))throw Error('forbidden');
   if(result.refresh_token&&result.refresh_token!==record.refreshToken){
    if(!await vault.replaceIfVersion(key,record.version,result.refresh_token))throw Error('authorization changed');
   }else if(!await vault.isVersion(key,record.version))throw Error('authorization changed');
   return {accessToken:result.access_token,expiresAt:now()+result.expires_in*1000};
  })();
  pending.set(key,task);
  try{return await task;}finally{if(pending.get(key)===task)pending.delete(key);}
 }
 return Object.freeze({refresh});
}
module.exports={createRefreshService};

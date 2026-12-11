// D2: request-scoped OAuth for the isolated C QA Worker only.
// Never persist access tokens in browser storage, D1, logs, or module-global state.
const endpoint='https://api.dropboxapi.com/oauth2/token';
const workerFetch=(input,init)=>globalThis.fetch(input,init);
const fail=error=>({ok:false,error});
const secret=v=>typeof v==='string'&&v.length>0&&v.length<=16384&&v===v.trim()&&!/[\x00-\x1f\x7f]/.test(v);
export function createStagingDropboxTokenProvider(env,{fetchImpl=workerFetch,now=Date.now}={}){
 let cached=null,pending=null;
 async function exchange(){
  if(String(env?.TASUN_D2_OAUTH_ENABLED||'0')!=='1')return fail('DROPBOX_OAUTH_DISABLED');
  const key=env.TASUN_STAGING_DROPBOX_APP_KEY,appSecret=env.TASUN_STAGING_DROPBOX_APP_SECRET,refresh=env.TASUN_STAGING_DROPBOX_REFRESH_TOKEN;
  if(![key,appSecret,refresh].every(secret))return fail('DROPBOX_OAUTH_UNCONFIGURED');
  const body=new URLSearchParams({grant_type:'refresh_token',refresh_token:refresh,client_id:key,client_secret:appSecret});
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),10000);
  try{
   const r=await fetchImpl(endpoint,{method:'POST',redirect:'manual',headers:{'Content-Type':'application/x-www-form-urlencoded','Accept':'application/json'},body:body.toString(),signal:controller.signal});
   if(r.status>=300&&r.status<400)return fail('DROPBOX_OAUTH_REDIRECT_DENIED');
   if(!r.ok){
    if(r.status===429)return fail('DROPBOX_OAUTH_RATE_LIMITED');
    if(r.status>=500)return fail('DROPBOX_OAUTH_SERVICE_UNAVAILABLE');
    let p;try{p=await r.json();}catch{}
    if(p?.error==='invalid_grant')return fail('DROPBOX_OAUTH_REAUTH_REQUIRED');
    if(p?.error==='invalid_client'||r.status===401)return fail('DROPBOX_OAUTH_CLIENT_REJECTED');
    if(p?.error==='invalid_scope')return fail('DROPBOX_OAUTH_SCOPE_REJECTED');
    return fail('DROPBOX_OAUTH_REJECTED');
   }
   let p;try{p=await r.json();}catch{return fail('DROPBOX_OAUTH_RESPONSE_INVALID');}
   if(!secret(p?.access_token)||String(p?.token_type||'').toLowerCase()!=='bearer'||typeof p?.expires_in!=='number'||!Number.isFinite(p.expires_in)||p.expires_in<=60||p.expires_in>86400)return fail('DROPBOX_OAUTH_RESPONSE_INVALID');
   cached={token:p.access_token,expiresAt:now()+p.expires_in*1000};
   return {ok:true,token:cached.token};
  }catch{return fail(controller.signal.aborted?'DROPBOX_OAUTH_TIMEOUT':'DROPBOX_OAUTH_TRANSPORT_FAILED');}
  finally{clearTimeout(timer);}
 }
 return async function getToken(){
  if(cached&&cached.expiresAt-now()>60000)return {ok:true,token:cached.token};
  if(!pending)pending=exchange().finally(()=>{pending=null;});
  return pending;
 };
}

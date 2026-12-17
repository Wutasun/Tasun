// Request-scoped OAuth exchange. Caller must supply reviewed server-only credentials.
// Never persist access tokens in browser storage, D1, logs, or module-global state.
const endpoint='https://api.dropboxapi.com/oauth2/token';
const workerFetch=(input,init)=>globalThis.fetch(input,init);
const fail=error=>({ok:false,error});
// Only these fixed, non-secret categories may cross the provider boundary.
const diagnosticCodes=new Set([
 'DROPBOX_OAUTH_DISABLED','DROPBOX_OAUTH_UNCONFIGURED','DROPBOX_OAUTH_REDIRECT_DENIED',
 'DROPBOX_OAUTH_RATE_LIMITED','DROPBOX_OAUTH_SERVICE_UNAVAILABLE','DROPBOX_OAUTH_REAUTH_REQUIRED',
 'DROPBOX_OAUTH_CLIENT_REJECTED','DROPBOX_OAUTH_SCOPE_REJECTED','DROPBOX_OAUTH_REQUEST_REJECTED',
 'DROPBOX_OAUTH_CLIENT_UNAUTHORIZED','DROPBOX_OAUTH_REJECTED','DROPBOX_OAUTH_RESPONSE_INVALID',
 'DROPBOX_OAUTH_TIMEOUT','DROPBOX_OAUTH_TRANSPORT_FAILED'
]);
export function safeMaterialOAuthError(error){
 return typeof error==='string'&&diagnosticCodes.has(error)?error:'DROPBOX_OAUTH_UNAVAILABLE';
}
const secret=v=>typeof v==='string'&&v.length>0&&v.length<=16384&&v===v.trim()&&!/[\x00-\x1f\x7f]/.test(v);
export function createMaterialDropboxTokenProvider({enabled=false,key,appSecret,refresh}={},{fetchImpl=workerFetch,now=Date.now}={}){
 let cached=null,pending=null;
 async function exchange(){
  if(enabled!==true)return fail('DROPBOX_OAUTH_DISABLED');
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
    let p;try{p=await r.json();}catch{if(controller.signal.aborted)return fail('DROPBOX_OAUTH_TIMEOUT');}
    if(p?.error==='invalid_grant')return fail('DROPBOX_OAUTH_REAUTH_REQUIRED');
    if(p?.error==='invalid_client'||r.status===401)return fail('DROPBOX_OAUTH_CLIENT_REJECTED');
    if(p?.error==='invalid_scope')return fail('DROPBOX_OAUTH_SCOPE_REJECTED');
    if(p?.error==='invalid_request'||p?.error==='unsupported_grant_type')return fail('DROPBOX_OAUTH_REQUEST_REJECTED');
    if(p?.error==='unauthorized_client'||p?.error==='access_denied')return fail('DROPBOX_OAUTH_CLIENT_UNAUTHORIZED');
    if(p?.error==='server_error'||p?.error==='temporarily_unavailable')return fail('DROPBOX_OAUTH_SERVICE_UNAVAILABLE');
    return fail('DROPBOX_OAUTH_REJECTED');
   }
   let p;try{p=await r.json();}catch{return fail(controller.signal.aborted?'DROPBOX_OAUTH_TIMEOUT':'DROPBOX_OAUTH_RESPONSE_INVALID');}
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

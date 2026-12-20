// Staging-only entry; never imported by the production Worker or PR #222.
import worker from './worker_tasun.js';
const officialPrefix='/api/tasun/official-documents/attachment/';
const stagingHost='tasun-worker-staging.wutasun.workers.dev';
const expectedOrigin='https://tasun-official-documents-pr222-preview.tasun-g3-pr104-preview.pages.dev';
export function officialStagingEnvironment(request,env){
 const url=new URL(request.url);
 if(!url.pathname.startsWith(officialPrefix))return env;
 if(url.protocol!=='https:'||url.host!==stagingHost||env?.TASUN_PR222_STAGING_ADAPTER!=='1'||env?.TASUN_OFFICIAL_ATTACHMENT_ORIGIN!==expectedOrigin)return null;
 // Only the official-document endpoint receives the Staging credential names.
 // No fallback to production-named credentials, logging, or Secret mutation.
 return {...env,
  TASUN_MATERIAL_DROPBOX_APP_KEY:env.TASUN_STAGING_DROPBOX_APP_KEY,
  TASUN_MATERIAL_DROPBOX_APP_SECRET:env.TASUN_STAGING_DROPBOX_APP_SECRET,
  TASUN_MATERIAL_DROPBOX_REFRESH_TOKEN:env.TASUN_STAGING_DROPBOX_REFRESH_TOKEN
 };
}
export default {
 async fetch(request,env,ctx){
  const mapped=officialStagingEnvironment(request,env);
  if(mapped===null)return new Response(JSON.stringify({ok:false,error:'STAGING_ADAPTER_DISABLED'}),{status:503,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
  return worker.fetch(request,mapped,ctx);
 }
};

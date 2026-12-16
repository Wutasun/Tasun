// Dormant construction attachment adapter. Call only from the dedicated
// Worker route with fresh signed-session verification and server bindings.
// Do not wire into the public router until guarded construction merge and
// independent readback are complete. No live Dropbox or D1 config is added.
import {handleMaterialAttachmentCandidate} from './material-attachment-route-candidate.mjs';
import {createInspectionAttachmentBindings,inspectionAttachmentEnvironment} from './material-attachment-bindings-candidate.mjs';
const prefix='/api/tasun/inspection/attachment/';
const ops=new Set(['capability','folders','create-folder','status','delete-folder-check','upload','verify']);
const fail=(status,error)=>({status,body:{ok:false,error}});
export async function handleInspectionAttachmentCandidate({request,path,env,requireFreshSession}={}){
 if(typeof path!=='string'||!path.startsWith(prefix)||!ops.has(path.slice(prefix.length)))return fail(404,'NOT_FOUND');
 if(env?.TASUN_INSPECTION_ATTACHMENT_WRITE_HOLD==='1')return fail(503,'INSPECTION_WRITE_HOLD');
 if(typeof requireFreshSession!=='function')return fail(503,'ATTACHMENT_DISABLED');
 const scoped=inspectionAttachmentEnvironment(env);
 const bindings=createInspectionAttachmentBindings({request,env,requireFreshSession});
 return handleMaterialAttachmentCandidate({
  request,path:'/api/tasun/material/attachment/'+path.slice(prefix.length),
  env:scoped,requireSession:requireFreshSession,...(bindings||{})
 });
}

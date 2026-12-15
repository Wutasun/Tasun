// Candidate adapter. Production configuration remains deliberately absent.
// A role is necessary, never sufficient; a server-side material-page grant is required.
const operations = Object.freeze({
 '/api/tasun/material/attachment/capability':'capability',
 '/api/tasun/material/attachment/folders':'listFolders',
 '/api/tasun/material/attachment/create-folder':'createFolder',
 '/api/tasun/material/attachment/status':'inspectDirectoryFile',
 '/api/tasun/material/attachment/delete-folder-check':'checkFolderDeletion',
 '/api/tasun/material/attachment/upload':'uploadDirectoryFile',
 '/api/tasun/material/attachment/verify':'verifyDirectoryLink'
});
const fail=(status,error)=>({status,body:{ok:false,error}});
export async function handleMaterialAttachmentCandidate({request,path,env,requireSession,authorizeMaterial,authorizeRow,createService,maxRequestBytes,maxBinaryBytes}){
 if(!Object.hasOwn(operations,path))return fail(404,'NOT_FOUND');
 if(request.method!=='POST')return fail(405,'METHOD');
 // No fallback to existing generic write access or browser-provided identity.
 if(env?.TASUN_MATERIAL_ATTACHMENT_ENABLED!=='1'||typeof authorizeMaterial!=='function'||typeof createService!=='function'||!Number.isSafeInteger(maxRequestBytes)||maxRequestBytes<1)return fail(503,'ATTACHMENT_DISABLED');
 const origin=request.headers.get('Origin');
 if(!origin||origin!==env.TASUN_MATERIAL_ATTACHMENT_ORIGIN)return fail(403,'FORBIDDEN');
 try{
  const session=await requireSession();
  const me=session?.me;
  if(session?.ok!==true||!me||!me.u)return fail(401,'UNAUTH');
  if(!['admin','write'].includes(me.r)||!Number.isFinite(me.exp)||me.exp<=Date.now()||!(me.source===undefined||me.source==='cookie'))return fail(403,'FORBIDDEN');
  if(await authorizeMaterial(me)!==true)return fail(403,'FORBIDDEN');
  // Both signed editors may create. Only Admin can request deletion preflight.
  if(operations[path]==='checkFolderDeletion'&&me.r!=='admin')return fail(403,'FOLDER_DELETE_ADMIN_REQUIRED');
  if(!request.body)return fail(400,'BAD_INPUT');
  const rowAllowed=async uid=>typeof authorizeRow==='function'&&typeof uid==='string'&&!!uid&&uid.length<=256&&await authorizeRow(me,uid)===true;
  if(path==='/api/tasun/material/attachment/upload'&&request.headers.get('Content-Type')==='application/octet-stream'){
   if(!Number.isSafeInteger(maxBinaryBytes)||maxBinaryBytes<1||maxBinaryBytes>50*1024*1024)return fail(503,'ATTACHMENT_DISABLED');
   const encoded=request.headers.get('x-tasun-attachment-meta');
   if(!encoded||encoded.length>16384)return fail(400,'BAD_INPUT');
   let meta;try{meta=JSON.parse(decodeURIComponent(encoded));}catch{return fail(400,'BAD_INPUT');}
   if(!meta||typeof meta!=='object'||Array.isArray(meta)||typeof meta.folder!=='string'||typeof meta.name!=='string'||!Number.isSafeInteger(meta.size)||meta.size<1)return fail(400,'BAD_INPUT');
   if(!await rowAllowed(meta.uid))return fail(403,'ATTACHMENT_FORBIDDEN');
   if(meta.size>maxBinaryBytes)return fail(413,'ATTACHMENT_TOO_LARGE');
   const length=request.headers.get('Content-Length');
   if(length!==null&&(!/^\d+$/.test(length)||Number(length)!==meta.size))return fail(400,'UPLOAD_LENGTH_UNVERIFIED');
   const service=await createService(me);
   const result=await service.uploadDirectoryFile({role:me.r,folder:meta.folder,name:meta.name,size:meta.size,stream:request.body});
   if(!result||typeof result.ok!=='boolean')return fail(502,'ATTACHMENT_RESPONSE_INVALID');
   return {status:result.ok?200:400,body:result};
  }
  const requestLimit=path==='/api/tasun/material/attachment/upload'?maxRequestBytes:Math.min(maxRequestBytes,100000);
  const reader=request.body.getReader(), chunks=[];let count=0;
  try{
   while(true){
    const {done,value}=await reader.read();if(done)break;
    count+=value.byteLength;
    if(count>requestLimit){await reader.cancel();return fail(413,'ATTACHMENT_TOO_LARGE');}
    chunks.push(value);
   }
  }finally{reader.releaseLock();}
  const bytes=new Uint8Array(count);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
  let body;try{body=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{return fail(400,'BAD_INPUT');}
  if(!body||typeof body!=='object'||Array.isArray(body))return fail(400,'BAD_INPUT');
  const op=operations[path];
  if(!await rowAllowed(body.uid))return fail(403,'ATTACHMENT_FORBIDDEN');
  if(op==='capability'){
   return {status:200,body:{ok:true,enabled:true,user:me.u,uid:body.uid,canCreateFolder:true,canCheckFolderDeletion:me.r==='admin'}};
  }
  const service=await createService(me);
  const args=op==='listFolders'?{role:me.r,path:body.path}:op==='createFolder'?{role:me.r,path:body.path,name:body.name}:op==='checkFolderDeletion'?{role:me.r,path:body.path}:op==='inspectDirectoryFile'?{role:me.r,folder:body.folder,name:body.name}:op==='verifyDirectoryLink'?{role:me.r,url:body.url,name:body.name,folder:body.folder}:{role:me.r,folder:body.folder,name:body.name,base64:body.base64};
  const result=await service[op](args);
  if(!result||typeof result.ok!=='boolean')return fail(502,'ATTACHMENT_RESPONSE_INVALID');
  return {status:result.ok?200:400,body:result};
 }catch{return fail(500,'ATTACHMENT_REQUEST_FAILED');}
}

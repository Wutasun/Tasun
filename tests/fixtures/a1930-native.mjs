// Native HTTPS transport; never import a production reader. No network on import.
import https from 'node:https';
import {DB,REQUEST_BODY,MAX_BYTES} from './a1930-core.mjs';
const stop=()=>Error('TRANSPORT_STOP');
export function nativeOnce(url,opt,requestImpl=https.request){
 if(typeof url!=='string'||!new RegExp('^https://api\\.cloudflare\\.com/client/v4/accounts/[a-f0-9]{32}/d1/database/'+DB+'/query$').test(url)||opt.method!=='POST'||opt.body!==REQUEST_BODY||!/^Bearer [A-Za-z0-9_-]{1,512}$/.test(opt.headers?.Authorization||''))return Promise.reject(stop());
 return new Promise((resolve,reject)=>{
  let done=false,req,res,timer,size=0;const chunks=[];
  const end=(ok,val)=>{if(done)return;done=true;clearTimeout(timer);for(const b of chunks)b.fill(0);if(!ok){try{res?.destroy();req?.destroy();}catch{}reject(stop());}else resolve(val);};
  try{
   timer=setTimeout(()=>end(false),30000);
   req=requestImpl(url,{method:'POST',headers:{...opt.headers,'Content-Length':Buffer.byteLength(opt.body)},agent:false,rejectUnauthorized:true},r=>{
    res=r;if(r.statusCode!==200||!/^application\/json(?:\s*;|$)/i.test(String(r.headers?.['content-type']||''))||!['','identity'].includes(String(r.headers?.['content-encoding']||''))||Number(r.headers?.['content-length']||0)>MAX_BYTES){end(false);return;}
    r.on('data',c=>{if(done)return;const b=Buffer.from(c);size+=b.length;if(size>MAX_BYTES){b.fill(0);end(false);return;}chunks.push(b);});
    r.once('error',()=>end(false));r.once('aborted',()=>end(false));r.once('end',()=>{if(done)return;let b;try{b=Buffer.concat(chunks);const packet=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(b));end(true,packet);}catch{end(false);}finally{b?.fill(0);}});
   });req.once('error',()=>end(false));req.end(opt.body);
  }catch{end(false);}
 });
}

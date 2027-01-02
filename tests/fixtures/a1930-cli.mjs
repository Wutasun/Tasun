// Windows local-only candidate. --check never sends HTTP or consumes the marker.
import fs from 'node:fs';
import path from 'node:path';
import {execute,validatePlan,MARKER} from './a1930-core.mjs';
import {nativeOnce} from './a1930-native.mjs';
function stop(){throw Error('STOP');}
function input(){const chunks=[];let size=0;try{for(;;){const b=Buffer.alloc(4096),n=fs.readSync(0,b,0,b.length,null);if(!n)break;size+=n;if(size>32768){b.fill(0);stop();}chunks.push(b.subarray(0,n));}const b=Buffer.concat(chunks);try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(b));}finally{b.fill(0);}}finally{for(const b of chunks)b.fill(0);}}
function marker(){const root=process.env.LOCALAPPDATA;if(process.platform!=='win32'||typeof root!=='string'||!path.isAbsolute(root)||root.startsWith('\\\\'))stop();return path.join(root,'Tasun','A1930',MARKER);}
function assertNoRedirect(p){const root=path.parse(p).root;for(let d=path.dirname(p);d!==root;d=path.dirname(d)){if(fs.existsSync(d)&&fs.lstatSync(d).isSymbolicLink())stop();}}
function consume(p){assertNoRedirect(p);fs.mkdirSync(path.dirname(p),{recursive:true,mode:0o700});assertNoRedirect(p);const fd=fs.openSync(p,'wx',0o600);try{fs.writeFileSync(fd,'CONSUMED\n');fs.fsyncSync(fd);}finally{fs.closeSync(fd);}}
try{
 if(process.argv.length!==3||!['--check','--run'].includes(process.argv[2])||process.env.NODE_OPTIONS||process.env.NODE_TLS_REJECT_UNAUTHORIZED||process.env.NODE_EXTRA_CA_CERTS||process.env.NODE_USE_ENV_PROXY||process.env.NODE_DEBUG||process.env.SSLKEYLOGFILE)stop();
 const p=marker();assertNoRedirect(p);if(fs.existsSync(p))stop();
 const q=input();
 if(process.argv[2]==='--check'){validatePlan(q,Date.now());process.stdout.write('A1930_PREFLIGHT_PASS_NO_HTTP\n');}
 else{
  if(!q||Object.keys(q).length!==2||!Object.hasOwn(q,'plan')||!Object.hasOwn(q,'token'))stop();
  const out=await execute({plan:q.plan,tokenProvider:async()=>{const s=q.token;q.token='';return s;},consume:()=>consume(p),transport:nativeOnce});q.token='';
  process.stdout.write(JSON.stringify(out)+'\n');if(out.status!=='OBSERVATION_ONLY')process.exitCode=1;
 }
}catch{process.stdout.write('A1930_ENTRY_STOP_NO_RETRY\n');process.exitCode=1;}

// Offline only. No credentials, transport, database, browser or persistent journal.
import {readSync} from 'node:fs';
import {analyze} from './a1929-static.mjs';
try{
 if(process.argv.length!==3||process.argv[2]!=='--stdin')throw Error('USAGE');
 const chunks=[];let length=0;for(;;){const b=Buffer.alloc(16384),n=readSync(0,b,0,b.length,null);if(!n)break;length+=n;if(length>2097152)throw Error('LIMIT');chunks.push(b.subarray(0,n));}
 const input=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)));
 process.stdout.write(JSON.stringify(analyze(input))+'\n');
}catch{process.stdout.write('A1929_STOP: INVALID_OR_UNSUPPORTED_INPUT\n');process.exitCode=1;}

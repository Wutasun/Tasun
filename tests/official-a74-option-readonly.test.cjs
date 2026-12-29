'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.resolve(__dirname,'..','汐東收發文明細表.html'),'utf8');

function fixture(source, input){
  const cut=(a,b)=>{const i=source.indexOf(a),j=source.indexOf(b,i);if(i<0||j<=i)throw Error('source anchor');return source.slice(i,j);};
  const actual=cut('function r715MergeStores(','\nconst R880_OPTION_REQUEST')+'\n'+cut('let r715OptionSyncPromise=null;','\nfunction r715Deleted');
  const execute=new Function('input', 'let calls=[],saved=null,payloads=[]; const R715_OPTION_SCHEMA="test",R715_OPTION_RESOURCE_KEY="option",R715_OPTION_DB_NAME="test",R715_OPTION_TABLE_ID="test",R715_OPTION_UID="fixture";const session={user:"fictional",role:"write"},PAGE_KEY="fixture",PAGE_FILE="fixture",getBearer=()=>"",canWrite=()=>input.writable;let rOfficialColdReadOnlyHold=input.cold;const clone=x=>JSON.parse(JSON.stringify(x)),r715ReadStore=()=>clone(input.local),r715WriteStore=value=>{saved=clone(value)},window={};async function r880OptionPlainPost(endpoint,payload){calls.push(endpoint);payloads.push(clone(payload));return {rows:endpoint.endsWith("read")?clone(input.remote):[]};} '+actual+';return r715SyncOptionStore().then(ok=>({ok,calls,saved,payloads}));');
  return execute(input);
}
const record=(value,rev,deleted=false)=>({value,updatedAt:rev,rev,deleted});
const store=fields=>({fields});
const cloud=fields=>[{uid:'fixture',fields,rev:99,updatedAt:99}];
const cases=[
 {name:'cold verified writer, empty options: no merge',input:{cold:true,writable:true,local:store({}),remote:[]},merge:0},
 {name:'cold verified writer, equal options despite metadata/key order: no merge',input:{cold:true,writable:true,local:{fields:{b:{two:record('two',2)},a:{one:record('one',1)}},rev:7},remote:cloud({a:{one:{deleted:false,rev:1,updatedAt:1,value:'one'}},b:{two:record('two',2)}})},merge:0},
 {name:'cold verified writer, remote-only options retained locally without merge',input:{cold:true,writable:true,local:store({}),remote:cloud({a:{one:record('one',4)}})},merge:0,expected:['a','one',record('one',4)]},
 {name:'cold verified writer, remote newer tombstone wins without merge',input:{cold:true,writable:true,local:store({a:{one:record('one',1)}}),remote:cloud({a:{one:record('one',4,true)}})},merge:0,expected:['a','one',record('one',4,true)]},
 {name:'cold verified writer, legitimate local add still merges',input:{cold:true,writable:true,local:store({a:{one:record('one',4)}}),remote:[]},merge:1,expected:['a','one',record('one',4)]},
 {name:'cold verified writer, legitimate local tombstone still merges',input:{cold:true,writable:true,local:store({a:{one:record('one',5,true)}}),remote:cloud({a:{one:record('one',4)}})},merge:1,expected:['a','one',record('one',5,true)]},
 {name:'read role cannot merge local delta',input:{cold:true,writable:false,local:store({a:{one:record('one',4)}}),remote:[]},merge:0},
 {name:'non-cold existing synchronization unchanged',input:{cold:false,writable:true,local:store({}),remote:[]},merge:1}
];

for(const item of cases)test(item.name,async()=>{const v=await fixture(source,item.input);assert.equal(v.ok,true);assert.equal(v.calls.filter(x=>x.endsWith('merge')).length,item.merge);if(item.expected)assert.deepEqual(v.saved.fields[item.expected[0]][item.expected[1]],item.expected[2]);});
test('preview and unverified cold hold transport veto unchanged',()=>{assert.ok(source.includes('if(endpoint.includes("merge")&&(window.__TASUN_A5_PREVIEW_ACTIVE__===true||(rOfficialColdReadOnlyHold&&!rOfficialMutationSnapshot()&&window.__TASUN_R774_DATASET_ROUNDTRIP_STATE__?.verified!==true)))throw Error("A5_READ_ONLY_PREVIEW");'));});

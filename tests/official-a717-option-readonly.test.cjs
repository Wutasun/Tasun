'use strict';
// A7-17 isolated adaptation of A7-4 on main: actual storage, controller wrapper
// and transport functions; only synthetic state, Map storage and HTTP response.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.resolve(__dirname,'..','汐東收發文明細表.html'),'utf8');
const record=(value,rev,deleted=false)=>({value,updatedAt:rev,rev,deleted});
const store=fields=>({fields}),cloud=fields=>[{uid:"fixture",fields,rev:99,updatedAt:99}];
const cases=[
{name:"empty verified",local:store({}),remote:[],merges:0},
{name:"equal despite order/stamps",local:{fields:{b:{two:record("two",2)},a:{one:record("one",1)}},rev:7},remote:cloud({a:{one:{deleted:false,rev:1,updatedAt:1,value:"one"}},b:{two:record("two",2)}}),merges:0},
{name:"remote-only",local:store({}),remote:cloud({a:{one:record("one",4)}}),merges:0,expected:record("one",4)},
{name:"remote tombstone",local:store({a:{one:record("one",1)}}),remote:cloud({a:{one:record("one",4,true)}}),merges:0,expected:record("one",4,true)},
{name:"local add",local:store({a:{one:record("one",4)}}),remote:[],merges:1,expected:record("one",4)},
{name:"local tombstone",local:store({a:{one:record("one",5,true)}}),remote:cloud({a:{one:record("one",4)}}),merges:1,expected:record("one",5,true)},
{name:"read role",writable:false,local:store({a:{one:record("one",4)}}),remote:[],merges:0,expected:record("one",4)},
{name:"unverified empty",verified:false,local:store({}),remote:[],merges:0},
{name:"unverified local",verified:false,local:store({a:{one:record("one",4)}}),remote:[],merges:0,expected:record("one",4),deferred:true},
{name:"pending state",pending:true,local:store({a:{one:record("one",4)}}),remote:[],merges:0,expected:record("one",4),deferred:true},
{name:"unknown marker",marker:"fictional-ambiguous",local:store({a:{one:record("one",4)}}),remote:[],merges:0,expected:record("one",4),deferred:true},
{name:"legacy local option",legacy:{a:["one"]},local:store({}),remote:[],merges:1,expected:record("one",1)},
{name:"unverified remote tombstone",verified:false,local:store({a:{one:record("one",1)}}),remote:cloud({a:{one:record("one",4,true)}}),merges:0,expected:record("one",4,true)}
];
async function fixture(input,direct=false){
 const cut=(a,b)=>{const i=source.indexOf(a),j=source.indexOf(b,i);if(i<0||j<=i)throw Error("source anchor "+a);return source.slice(i,j)};
 const wrapper="const r715BaseAuthoritySync=authoritySync;authoritySync=function(reason){const result=r715BaseAuthoritySync(reason);Promise.resolve(result).finally(()=>{r715SyncOptionStore();});return result;};";
 assert.equal(source.split(wrapper).length,2);
 const actual=cut("function r715FieldKey(","function r715OptionRecord(")+cut("function r715MergeStores(","\nfunction r715Deleted");
 const pre=[
 'return (async()=>{',
 'const clone=x=>JSON.parse(JSON.stringify(x)),calls=[],storage=(entries={})=>{const m=new Map(Object.entries(entries));return {getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}};',
 'const R715_OPTION_SCHEMA="test",R715_OPTION_RESOURCE_KEY="option",R715_OPTION_DB_NAME="test",R715_OPTION_TABLE_ID="test",R715_OPTION_UID="fixture",R715_OPTION_STORE_KEY="options",R706_OPTION_KEY="legacy",R1092_LOCAL_MUTATION_KEY="marker";',
 'const localStorage=storage({options:JSON.stringify(input.local),legacy:JSON.stringify(input.legacy||{}),...(input.marker?{marker:input.marker}:{})}),sessionStorage=storage(input.marker?{marker:input.marker}:{});',
 'const window={__TASUN_R774_DATASET_ROUNDTRIP_STATE__:{verified:input.verified!==false,pending:!!input.pending},dispatchEvent:()=>{}},CustomEvent=function(){},r706Text=v=>String(v??"").trim(),session={user:"fictional",role:input.writable===false?"read":"write"},PAGE_KEY="fixture",PAGE_FILE="fixture",getBearer=()=>"",canWrite=()=>input.writable!==false,getApiBase=()=>"",r834ValidCloudResponse=()=>true,parseCloudRows=d=>d.rows;',
 'async function r837FetchResponseJson(url,request){calls.push(url);return {res:{ok:true,status:200},data:{ok:true,rows:url.endsWith("/read")?clone(input.remote):[]}};}',
 'let authoritySync=async()=>input.verified!==false&&!input.pending;'
 ].join("\n");
 const post=[
 'if(direct){let refused=false;try{await r880OptionPlainPost("/api/tasun/merge",{});}catch(e){refused=e.message==="R715_OPTION_WRITE_UNVERIFIED";}return {refused,calls};}',
 'await authoritySync("fictional");const ok=await r715OptionSyncPromise;',
 'return {ok,calls,saved:JSON.parse(localStorage.getItem("options")),marker:[localStorage.getItem("marker"),sessionStorage.getItem("marker")],settled:r715OptionSyncPromise===null,diagnostic:window.__TASUN_R880_OPTION_SYNC_DIAGNOSTIC__};',
 '})()'
 ].join("\n");
 return new Function("input","direct",pre+"\n"+actual+"\n"+wrapper+"\n"+post)(input,direct);
}
for(const c of cases)test("A717 "+c.name,async()=>{const v=await fixture(c);assert.equal(v.calls.filter(x=>x.endsWith("/read")).length,1);assert.equal(v.calls.filter(x=>x.endsWith("/merge")).length,c.merges);assert.equal(v.settled,true);if(c.expected)assert.deepEqual(v.saved.fields.a.one,c.expected);if(c.marker)assert.deepEqual(v.marker,[c.marker,c.marker]);if(c.deferred){assert.equal(v.ok,false);assert.equal(v.diagnostic.deferred,true);}else assert.equal(v.ok,true);});
test("A717 actual transport veto",async()=>{for(const state of [{verified:false},{pending:true},{marker:"fictional-ambiguous"}]){const v=await fixture({...state,local:store({}),remote:[]},true);assert.deepEqual(v,{refused:true,calls:[]});}});

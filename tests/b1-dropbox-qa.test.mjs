import test from 'node:test';
import assert from 'node:assert/strict';
import { restrictQaLink } from '../tasun-api/b1-dropbox-qa.mjs';
const name='Tasun-B1-QA-20261209.txt';
const url='https://www.dropbox.com/scl/fi/testid/'+name+'?rlkey=fixture&dl=0';
const meta=(audience='no_one',id='id:qa')=>({'.tag':'file',id,url,link_permissions:{effective_audience:{'.tag':audience}}});
function fixture({missing=false, wrong=false, denied=false, final='no_one', initial='public'}={}){
  const calls=[];
  const fetchImpl=async (target,init)=>{
    const route=target.split('/2/')[1]; calls.push(route);
    assert.equal(init.redirect,'error');
    assert.equal(init.headers.Authorization,'Bearer fixture');
    const body=JSON.parse(init.body);
    let result;
    switch(route){
      case 'files/get_metadata': assert.equal(body.path,'/'+name);result={'.tag':'file',name,id:'id:qa'};break;
      case 'sharing/list_shared_links': assert.equal(body.direct_only,true);result={has_more:false,links:missing?[]:[meta(initial,wrong?'id:other':'id:qa')]};break;
      case 'sharing/modify_shared_link_settings': assert.equal(body.settings.audience['.tag'],'no_one'); if(denied)return {ok:false};result=meta();break;
      case 'sharing/get_shared_link_metadata': result=meta(final);break;
      default:throw Error('unexpected route');
    }
    return {ok:true,json:async()=>result};
  };
  return {calls,fetchImpl};
}
test('restrict and reverify a direct QA link',async()=>{
  const f=fixture();
  assert.equal((await restrictQaLink({token:'fixture',name,url,fetchImpl:f.fetchImpl})).ok,true);
  assert.deepEqual(f.calls,['files/get_metadata','sharing/list_shared_links','sharing/modify_shared_link_settings','sharing/get_shared_link_metadata']);
});
test('already restricted link is not modified',async()=>{
  const f=fixture({initial:'no_one'});
  assert.equal((await restrictQaLink({token:'fixture',name,url,fetchImpl:f.fetchImpl})).ok,true);
  assert.equal(f.calls.includes('sharing/modify_shared_link_settings'),false);
});
for(const opts of [{missing:true},{wrong:true},{denied:true},{final:'public'}]){
  test('fails closed '+JSON.stringify(opts),async()=>{
    const f=fixture(opts);
    assert.equal((await restrictQaLink({token:'fixture',name,url,fetchImpl:f.fetchImpl})).ok,false);
    if(opts.missing||opts.wrong)assert.equal(f.calls.includes('sharing/modify_shared_link_settings'),false);
  });
}
test('missing token, non-QA filename and unsafe URL rejected before API',async()=>{
  const f=fixture();
  for(const input of [{token:''},{name:'../real.txt'},{url:'https://example.com/scl/fi/x/y'}]){
    assert.equal((await restrictQaLink({token:'fixture',name,url,fetchImpl:f.fetchImpl,...input})).ok,false);
  }
  assert.deepEqual(f.calls,[]);
});

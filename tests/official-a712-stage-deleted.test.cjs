'use strict';
// A-7-12: actual stage normalizer, unrelated migration dependencies stubbed.
// No network, storage or real data. Full controller is tested separately.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'..','汐東收發文明細表.html'),'utf8');
const start=src.indexOf('function r706NormalizeStage('),end=src.indexOf('\nfunction ',start+1);
assert.ok(start>=0&&end>start);
const fn=new Function('const r706Text=v=>String(v??"").trim(),uuid=()=>"unused",r806NormalizeStageParents=()=>{},r772TimeMs=v=>v,r799MigrateExtensionFields=()=>{},r846MigrateSupervisorIssueDate=()=>{},r794MigrateReviewResult=()=>{},r798MigrateSupervisorDeadlineFields=()=>{},r908NormalizeSupervisorReplies=()=>{},r819MigrateContractorIncomingFileFields=()=>{},normalizeText=r706Text,R706_STAGE_START="起始文件",R706_STAGE_SUPERVISOR="監造回覆",R706_STAGE_CONTRACTOR="統包回覆來文",R706_BASE_FIELDS=[],R706_SUPERVISOR_FIELDS=[],R706_CONTRACTOR_FIELDS=[];\n'+src.slice(start,end)+'\nreturn r706NormalizeStage')();
const cases=[
 ['boolean_false',false,false],['literal_false','false',false],['case_false','FALSE',false],
 ['padded_false',' false ',false],['boolean_true',true,true],['string_true','true',true],
 ['string_one','1',true],['number_one',1,true],['unknown_string','unknown',true],
 ['unknown_object',{},true],['string_zero_unchanged','0',true],['number_zero',0,false],
 ['null',null,false],['missing',undefined,false],['empty','',false]
];
for(const [name,value,expected] of cases)test('A712 '+name,()=>{
 const raw={階段UID:'fictional-stage',階段類型:'起始文件',階段序號:1,updatedAt:1000,rev:1000,...(value===undefined?{}:{deleted:value})};
 const before=structuredClone(raw),result=fn(raw,0,null);
 assert.equal(result.deleted,expected);
 assert.deepEqual(raw,before);
 assert.equal(result.rev,1000);assert.equal(result.updatedAt,1000);
});

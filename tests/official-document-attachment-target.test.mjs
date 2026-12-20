import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveOfficialDocumentAttachment as resolve,validateOfficialDocumentAttachmentBase as validate,resolveOfficialDocumentDirection as direction} from '../tasun-api/official-document-attachment-target-candidate.mjs';
const row=()=>({uid:'row-1',rev:7,updatedAt:9,deleted:false,文號:'START',文號__url:'old-start',文件處理歷程:[{階段UID:'s1',階段類型:'起始文件',文號:'START'},{階段UID:'s2',階段類型:'監造回覆',文號:'SAME',監造回覆明細清單:[{回覆明細UID:'r1',文號:'SAME',文號__url:'old-1'},{回覆明細UID:'r2',文號:'SAME',文號__url:'old-2'}]},{階段UID:'s3',階段類型:'統包回覆來文',文號:'RETURN',文號__url:'old-return'}]});
const target=(stageUid='s2',stageType='監造回覆',docNo='SAME',replyUid='r2')=>({rowUid:'row-1',stageUid,stageType,docNo,replyUid,field:'文號'});
test('exact stage and reply identity selects the individual document even when numbers match',()=>{
 const r=row();
 assert.equal(resolve(r,target()).previousAttachment,'old-2');
 assert.equal(resolve(r,target('s2','監造回覆','SAME','r1')).previousAttachment,'old-1');
 assert.equal(resolve(r,target('s1','起始文件','START','')).previousAttachment,'old-start');
 assert.equal(resolve(r,target('s3','統包回覆來文','RETURN','')).previousAttachment,'old-return');
});
test('reject missing identity, wrong resource row, wrong stage, wrong document, ambiguous/deleted reply or alias',()=>{
 for(const patch of [{rowUid:'another'},{stageUid:'missing'},{stageType:'起始文件'},{docNo:'different'},{replyUid:''},{field:'附件'}])assert.throws(()=>resolve(row(),{...target(),...patch}));
 const r=row();r.文件處理歷程[1].監造回覆明細清單.push({...r.文件處理歷程[1].監造回覆明細清單[1]});assert.throws(()=>resolve(r,target()));
 const d=row();d.文件處理歷程[1].監造回覆明細清單[1].deleted=true;assert.throws(()=>resolve(d,target()));
 const a=row();a.文件處理歷程[1].監造回覆明細清單[1].文號URL='conflict';assert.throws(()=>resolve(a,target()));
});
test('require exact server version and previous attachment; leave source untouched',()=>{
 const r=row(),before=JSON.stringify(r),base={target:target(),rev:7,updatedAt:9,previousAttachment:'old-2'};
 assert.equal(validate(r,base).previousAttachment,'old-2');
 for(const patch of [{rev:6},{updatedAt:8},{previousAttachment:'old-1'}])assert.throws(()=>validate(r,{...base,...patch}));
 assert.equal(JSON.stringify(r),before);
});

test('explicit direction follows each persisted stage even when opposite its usual stage type',()=>{
 const r=row();r['收/發文']='收文';r.文件處理歷程[0]['收/發文']='收文';
 r.文件處理歷程[1]['收/發文']='收文';r.文件處理歷程[2]['收/發文']='發文';
 assert.equal(direction(r,target('s1','起始文件','START','')),'收文');
 assert.equal(direction(r,target()),'收文');
 assert.equal(direction(r,target('s3','統包回覆來文','RETURN','')),'發文');
 assert.throws(()=>direction(r,{...target(),direction:'發文'}),/OFFICIAL_ATTACHMENT_DIRECTION_CONFLICT/);
 delete r.文件處理歷程[1]['收/發文'];assert.throws(()=>direction(r,target()),/OFFICIAL_ATTACHMENT_DIRECTION_REQUIRED/);
 r.文件處理歷程[1]['收/發文']='收文';r.文件處理歷程[1].監造回覆明細清單[1]['收/發文']='發文';assert.throws(()=>direction(r,target()),/OFFICIAL_ATTACHMENT_DIRECTION_CONFLICT/);
});

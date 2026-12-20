import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,copyFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
for(const path of ['汐東收發文明細表.html','汐東收發文登錄表.html']){
 test(path+' mounts shared wizard only in the R715 document-number dialog',()=>{
  const s=read(path);
  assert.match(s,/id="btnR715DocNoDrive" type="button">文件上傳<\/button>/);
  assert.match(s,/id="rOfficialDocumentAttachmentHost"/);
  assert.match(s,/r715ShowModal\("r715DocNoModal"\);rOfficialDocumentAttachmentOpen\(input\)/);
  assert.match(s,/if\(id==="r715DocNoModal"\)rOfficialDocumentAttachmentClose\(\)/);
  assert.match(s,/getElementById\("btnR715DocNoDrive"\)\.addEventListener\("click",rOfficialDocumentAttachmentStart\)/);
  assert.match(s,/getElementById\("btnR715FileDrive"\)\.addEventListener\("click",r715OpenDrive\)/);
  assert.match(s,/if\(!rOfficialDocumentAttachmentCanApply\(url\)\)return/);
  assert.match(s,/verifyProjection\(x\)/);
  assert.match(s,/if\(!form\|\|!\["editForm","r706StageForm"\]\.includes\(form\.id\)\)return null/);
 });
}
test('wizard uses explicit ordered actions and cannot acknowledge until projection succeeds',()=>{
 const s=read('official-document-attachment-wizard.mjs');
 for(const label of ['開啟本端檔案 1','開啟 Dropbox 2','新增子目錄 2-2','重新整理 2-3','上傳附件 3','確認附件 4','儲存 5'])assert.ok(s.includes(label));
 assert.match(s,/if\(await project\(result\)!==true\)throw/);
 assert.ok(s.indexOf('await flow.acknowledgeProjection(result)')>s.indexOf('await project(result)'));
});
test('modal controller requires exact persisted target and never starts upload for an unsaved document',()=>{
 const s=read('official-document-attachment-modal.mjs');
 assert.match(s,/if\(!locator\)\{notify\(/);
 assert.match(s,/if\(matches\.length!==1\)throw/);
 assert.match(s,/resolveOfficialDocumentAttachment\(row,target\)/);
 assert.match(s,/data\.officialDocumentAttachmentEnabled!==true/);
 assert.match(s,/resolveOfficialDocumentAttachment\(candidate,target\)\.previousAttachment===proof\.attachment/);
});

test('saved registration entry reuses exact cloud row and original saved seed',()=>{
 const s=read('汐東收發文登錄表.html');
 assert.match(s,/id="btnOfficialSavedDocumentUpload" type="button">文件上傳/);
 assert.match(s,/r950ShowRegisterSaveComplete\(resolved,savedSeed\)/);
 const fn=s.slice(s.indexOf('async function rOfficialSavedDocumentUpload('),s.indexOf('function r950BindRegisterSaveComplete('));
 assert.match(fn,/remote\[0\]\.rev!==local\[0\]\.rev/);
 assert.match(fn,/resolveOfficialDocumentAttachment\(row,target\)/);
 assert.match(fn,/controls\.length!==1/);
 assert.match(fn,/r715OpenDocNoModal\(controls\[0\]\)/);
 assert.doesNotMatch(fn,/saveRegister\(|cloudMerge\(/);
});

// Both Pages build workflows exclude tasun-api from the public site.
test('public attachment module graph does not depend on excluded Worker source',()=>{
 const paths=['official-document-attachment-target.mjs','official-document-attachment-modal.mjs','official-document-attachment-wizard.mjs','official-document-attachment-flow.mjs'];
 for(const path of paths){const source=read(path);assert.doesNotMatch(source,/['"]\.\/tasun-api\//);}
 const register=read('汐東收發文登錄表.html');assert.ok(register.includes('import("./official-document-attachment-target.mjs")'));
 assert.match(read('tasun-api/official-document-attachment-target-candidate.mjs'),/from '\.\.\/official-document-attachment-target\.mjs'/);
});

test('published-file fixture can load the actual controller module without Worker directory',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'official-doc-pages-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 for(const name of ['official-document-attachment-target.mjs','official-document-attachment-flow.mjs','official-document-attachment-wizard.mjs','official-document-attachment-modal.mjs'])copyFileSync(new URL('../'+name,import.meta.url),join(dir,name));
 const mod=await import(pathToFileURL(join(dir,'official-document-attachment-modal.mjs')).href);
 assert.equal(typeof mod.createOfficialDocumentModalController,'function');
});

test('register start direction edit synchronizes only the active start mirror',()=>{
 const s=read('汐東收發文登錄表.html');
 const begin=s.indexOf('function rOfficialSyncStartDirection('),end=s.indexOf('async function saveEdit(',begin);
 assert.ok(begin>=0&&end>begin);
 const sync=Function(s.slice(begin,end)+'\nreturn rOfficialSyncStartDirection;')();
 const start={階段類型:'起始文件',階段UID:'s1','收/發文':'收文',rev:7,updatedAt:9,文號__url:'old-link'};
 const follow={階段類型:'監造回覆',階段UID:'s2','收/發文':'收文',rev:8,updatedAt:10};
 const deleted={...start,階段UID:'old',deleted:true};
 const row={'收/發文':'發文'};
 const next=sync(row,[start,follow,deleted],20);
 assert.deepEqual(next[0],{...start,'收/發文':'發文',rev:20,updatedAt:20});
 assert.equal(next[1],follow);assert.equal(next[2],deleted);
 assert.equal(start['收/發文'],'收文');
 assert.equal(sync(row,[start,{...start,階段UID:'duplicate'}],20),null);
 const save=s.slice(end,s.indexOf('function r706FindParentByDocNo(',end));
 assert.match(save,/rOfficialSyncStartDirection\(row,r706StageHistory\(row,false\),now\)/);
 assert.ok(save.indexOf('row[R706_STAGE_HISTORY_KEY]=history')<save.indexOf('r706ApplySummary(row)'));
});

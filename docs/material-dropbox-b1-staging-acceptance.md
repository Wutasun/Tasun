# B1 材料附件 Staging 驗收

- PR #200；已通過回歸基準 `b35a6a6af497dba89bdcc1fd97fe9fa2e672a9fa`。
- [CI](https://github.com/Wutasun/Tasun/actions/runs/48021110132/job/147322138082)：322 pass、0 fail，含七項附件專項測試。
- 此提交僅新增驗收說明，用於已允許的隔離 Preview 分支重新觸發部署，不改執行程式。
- 真實 OAuth 尚未驗收；先確認 Preview URL、回呼 URI、Staging Worker/D1 路由及 Dropbox 隔離測試目錄，未確認不得登入或寫入。
- 僅使用虛構附件，確認授權、目錄選擇、上傳、受限分享連結回填、Token 重用及 Read 禁止上傳。不得公開分享或覆寫既有檔案。
- 不修改正式 Worker、D1、密鑰、登入權限或資料；PR 維持 Draft，B2 另行隔離驗證。

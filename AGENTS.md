# Tasun repository development instructions

Before making any addition, modification, debugging, test or release, read [Tasun 全站新增與修改規範](docs/TASUN_SITE_CHANGE_RULES.md) at the latest main, then the target source, API and relevant tests. This applies repository-wide.

Follow the canonical document, particularly its attachment workflow, server authorization, concurrency, synchronization, item numbering, credential handling and release safeguards. Keep changes minimal and preserve current UI, data and login authority. Record the baseline SHA, applicable rules, checks and rollback in the PR. Do not bypass safeguards or introduce unapproved production Worker/D1/secret/permission changes. Never treat a passing CI or Staging test as production live-write evidence. Use the existing release workflow and sole tasun-version.json authority; do not invent a version. If instructions conflict, stop and identify the impact before expanding scope.

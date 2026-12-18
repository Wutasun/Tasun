"""Prepare the PR215 UI in a disposable Staging preview directory. No deployment."""
from pathlib import Path
import hashlib, re, sys
if len(sys.argv)!=2:
    raise SystemExit("usage: prepare-inspection-ui-preview.py DIST")
dist=Path(sys.argv[1]).resolve()
repo=Path(__file__).resolve().parent.parent
source=repo/"tasun-api"/"inspection-ui-candidate"/"inspection-page.snapshot"
raw=source.read_bytes()
assert hashlib.sha1(b"blob "+str(len(raw)).encode()+b"\0"+raw).hexdigest()=="1c13cf308c475bdb35ca87f66a5375bd66a2c3c8"
assert dist!=repo and dist not in repo.parents and dist.is_dir() and (dist/"index.html").is_file()
page=raw.decode("utf-8")
page,n=re.subn(r"    var SEED_ROWS = \[[\s\S]*?\n[ \t]*\];", "    var SEED_ROWS = [];", page, count=1)
if n!=1:
    raise SystemExit("STOP: candidate seed block not found")
# No legacy Dropbox folder or dynamic Worker override from the synthetic preview.
page,n=re.subn(r'^    var ATTACH_DRIVE_URL = .*;$', '    var ATTACH_DRIVE_URL = "";', page, count=1, flags=re.M)
if n!=1:
    raise SystemExit("STOP: legacy Dropbox route not found")
page,n=re.subn(r'^    var API_BASE = .*;$', '    var API_BASE = "https://tasun-worker-staging.wutasun.workers.dev";', page, count=1, flags=re.M)
if n!=1:
    raise SystemExit("STOP: candidate Worker base not found")
dest=dist/"捷運汐止東湖線-施工查驗管控表.html"
dest.write_text(page,encoding="utf-8")
for path in dist.rglob("*"):
    if path.is_symlink(): raise SystemExit("STOP: symlink in preview")
    if not path.is_file(): continue
    try: text=path.read_text(encoding="utf-8")
    except UnicodeDecodeError: continue
    updated=text.replace("tasun-worker.wutasun.workers.dev","tasun-worker-staging.wutasun.workers.dev")
    if updated!=text: path.write_text(updated,encoding="utf-8")
    assert "tasun-worker.wutasun.workers.dev" not in updated
print("Prepared exact PR215 snapshot with preview-only empty seed, fixed Staging host and no legacy folder; no deployment.")

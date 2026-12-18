"""Prepare the exact PR215 page in a disposable preview directory; no deployment."""
from pathlib import Path
import hashlib, re, sys
if len(sys.argv)!=2:
    raise SystemExit("usage: prepare-inspection-ui-preview.py DIST")
dist=Path(sys.argv[1]).resolve()
source=Path(__file__).parent/"inspection-ui-candidate"/"inspection-page.snapshot"
raw=source.read_bytes()
assert hashlib.sha1(("blob %d\\0" % len(raw)).encode().replace(b"\\0", b"\x00")+raw).hexdigest()=="1c13cf308c475bdb35ca87f66a5375bd66a2c3c8"
assert dist.is_dir() and (dist/"index.html").is_file()
page=raw.decode("utf-8")
page,n=re.subn(r"    var SEED_ROWS = \[[\s\S]*?\n[ \t]*\];", "    var SEED_ROWS = [];", page, count=1)
if n!=1:
    raise SystemExit("STOP: candidate seed block not found")
# No legacy Dropbox folder can be opened from this synthetic-only preview.
page,n=re.subn(r'^    var ATTACH_DRIVE_URL = .*; The exact candidate blob stays intact.
dest=dist/"捷運汐止東湖線-施工查驗管控表.html"
dest.write_text(page,encoding="utf-8")
for path in dist.rglob("*"):
    if not path.is_file(): continue
    try: text=path.read_text(encoding="utf-8")
    except UnicodeDecodeError: continue
    updated=text.replace("tasun-worker.wutasun.workers.dev","tasun-worker-staging.wutasun.workers.dev")
    if updated!=text: path.write_text(updated,encoding="utf-8")
assert "tasun-worker.wutasun.workers.dev" not in dest.read_text(encoding="utf-8")
print("Prepared exact PR215 UI with empty preview-only seed and Staging host; no deployment.")
, '    var ATTACH_DRIVE_URL = "";', page, count=1, flags=re.M)
if n!=1:
    raise SystemExit("STOP: legacy Dropbox route not found")
# Scope only the disposable Pages copy. The exact candidate blob stays intact.
dest=dist/"捷運汐止東湖線-施工查驗管控表.html"
dest.write_text(page,encoding="utf-8")
for path in dist.rglob("*"):
    if not path.is_file(): continue
    try: text=path.read_text(encoding="utf-8")
    except UnicodeDecodeError: continue
    updated=text.replace("tasun-worker.wutasun.workers.dev","tasun-worker-staging.wutasun.workers.dev")
    if updated!=text: path.write_text(updated,encoding="utf-8")
assert "tasun-worker.wutasun.workers.dev" not in dest.read_text(encoding="utf-8")
print("Prepared exact PR215 UI with empty preview-only seed and Staging host; no deployment.")

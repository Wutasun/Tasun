"""Read-only recovery audit of the exact Worker uploaded by run #61.
No deployments, secret reads/updates, D1 queries, or attachment writes.
Only allowlisted binding presence/equality and sanitized probe outcomes are logged.
"""
import json, os, re, time, tomllib, urllib.request, urllib.error, uuid
from pathlib import Path
TARGET="tasun-worker-staging"
VERSION="4413096c-9382-4a0b-baf3-1db07aa9aaee"
ORIGIN="https://tasun-inspection-ui-qa.tasun-g3-pr104-preview.pages.dev"
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):
        return None
opener=urllib.request.build_opener(NoRedirect())
account=os.environ["CF_ACCOUNT"]
if not re.fullmatch(r"[0-9a-fA-F]{32}",account):
    raise SystemExit("STOP: account identifier invalid")
base="https://api.cloudflare.com/client/v4/accounts/"+account+"/workers/scripts/"+TARGET
def get(path):
    try:
        with opener.open(urllib.request.Request(base+path,headers={"Authorization":"Bearer "+os.environ["CF_TOKEN"]}),timeout=20) as r:
            result=json.load(r)
    except urllib.error.HTTPError as e:
        raise SystemExit("STOP: Cloudflare read HTTP "+str(e.code)) from None
    if result.get("success") is not True:
        raise SystemExit("STOP: Cloudflare read unconfirmed")
    return result["result"]
def report(s):
    print(s,flush=True)
    with open(os.environ["GITHUB_STEP_SUMMARY"],"a") as f:
        f.write(s+"\n")
deployments=get("/deployments")["deployments"]
active=deployments[0]["versions"]
if len(active)!=1 or active[0]["percentage"]!=100:
    raise SystemExit("STOP: active deployment not a single 100% version")
vid=str(uuid.UUID(active[0]["version_id"]))
report("Active Staging version: "+vid)
if vid!=VERSION:
    raise SystemExit("STOP: active version changed after run #61; no operation performed")
if len(deployments)>1:
    prior=deployments[1]["versions"]
    if len(prior)==1 and prior[0]["percentage"]==100:
        report("Previous 100% version (rollback reference): "+str(uuid.UUID(prior[0]["version_id"])))
bindings=get("/versions/"+vid)["resources"]["bindings"]
config=tomllib.loads(Path("tasun-api/wrangler.staging.toml").read_text())
assert config["name"]==TARGET
expected=dict(config["vars"])
expected.update({
    "TASUN_INSPECTION_ATTACHMENT_ENABLED":"0",
    "TASUN_INSPECTION_OAUTH_DIAGNOSTIC_ENABLED":"0",
    "TASUN_INSPECTION_ATTACHMENT_POLICY":"explicit-page-grant-v1",
    "TASUN_INSPECTION_ATTACHMENT_ADMIN_ROOT":"/Tasun-C-QA/施工",
    "TASUN_INSPECTION_ATTACHMENT_WRITE_ROOT":"/Tasun-C-QA/施工",
    "TASUN_INSPECTION_ATTACHMENT_ORIGIN":"https://tasun-material-login-qa.tasun-g3-pr104-preview.pages.dev"
})
ok=True
for name,value in sorted(expected.items()):
    matches=[x for x in bindings if x.get("name")==name]
    result=("MISSING" if not matches else "MATCH" if len(matches)==1 and matches[0].get("type")=="plain_text" and matches[0].get("text")==value else "MISMATCH")
    report(name+": "+result)
    ok=ok and result=="MATCH"
db=[x for x in bindings if x.get("type")=="d1"]
db_ok=len(db)==1 and db[0].get("name")=="DB" and (db[0].get("id") or db[0].get("database_id"))==config["d1_databases"][0]["database_id"]
report("Staging D1 binding: "+("MATCH" if db_ok else "UNCONFIRMED"))
ok=ok and db_ok
# Unauthenticated, empty capability probe: cannot upload or modify data.
def probe():
    url="https://"+TARGET+".wutasun.workers.dev/api/tasun/inspection/attachment/capability"
    req=urllib.request.Request(url,data=b"{}",headers={"Origin":ORIGIN,"Content-Type":"application/json"},method="POST")
    try:
        res=opener.open(req,timeout=15)
    except urllib.error.HTTPError as e:
        res=e
    with res:
        status=res.code
        marker=res.headers.get("X-Tasun-Inspection-UI-QA")=="plan-b-20261218"
        cors=res.headers.get("Access-Control-Allow-Origin")==ORIGIN
        try:
            body=json.loads(res.read(16384))
            code=body.get("error","") if isinstance(body,dict) else ""
        except (ValueError,UnicodeError):
            code=""
        if not isinstance(code,str) or not re.fullmatch(r"[A-Z][A-Z0-9_]{0,63}",code):
            code="NON_JSON_OR_UNRECOGNIZED"
    report("Disabled probe: HTTP "+str(status)+"; marker="+str(marker)+"; CORS="+str(cors)+"; code="+code)
    return status==503 and marker and cors and code=="INSPECTION_QA_DISABLED"
passed=False
for attempt in range(3):
    try:
        passed=probe()
    except (OSError,urllib.error.URLError):
        report("Disabled probe: transport failure")
    if passed: break
    if attempt<2: time.sleep(3)
if get("/deployments")["deployments"][0]["versions"]!=active:
    raise SystemExit("STOP: deployment changed during audit")
if not(ok and passed):
    raise SystemExit("STOP: current deployment not verified; no writes or redeploy performed")
report("PLAN_B_DEPLOYED_AUDIT: PASS (read-only; construction disabled)")

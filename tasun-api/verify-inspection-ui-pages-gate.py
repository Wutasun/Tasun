"""Plan B Pages-only release gate. No Worker deployment or configuration writes.

Combines explicit operator evidence with fresh Cloudflare management-plane GETs.
The previous runner HTTP 403 remains a failure, never reclassified as PASS.
No data-plane access workaround, credential change, or security policy change.
"""
import json
import os
import re
import subprocess
import tomllib
import urllib.error
import urllib.request
from pathlib import Path

ROOT=Path(__file__).resolve().parent.parent
TARGET="tasun-worker-staging"
VERSION="4413096c-9382-4a0b-baf3-1db07aa9aaee"
DEPLOYED_SHA="a8e9a54abb02b07454c5e4a11e7125688d3fa944"
ORIGIN="https://tasun-inspection-ui-qa.tasun-g3-pr104-preview.pages.dev"
BRANCH="refs/heads/fix/inspection-ui-qa-staging-20261218"
EVIDENCE=ROOT/"tasun-api/inspection-ui-pages-evidence.json"
ALLOWED_DIFF={
    ".github/workflows/deploy-tasun-worker-staging.yml",  # prior recovery audit only
    ".github/workflows/deploy-tasun-pages-staging.yml",
    ".github/workflows/inspection-ui-qa-staging-checks.yml",
    "tasun-api/audit-inspection-ui-deployed.py",  # prior recovery audit only
    "tasun-api/inspection-ui-pages-evidence.json",
    "tasun-api/verify-inspection-ui-pages-gate.py",
    "tests/test_inspection_ui_pages_gate.py",
}
class GateError(Exception):
    pass

def require(condition, message):
    if not condition:
        raise GateError(message)

def validate_evidence(e):
    require(e.get("schema")==1 and e.get("date")=="2026-12-18","evidence schema/date")
    require(e.get("handoff")=="https://github.com/Wutasun/Tasun/pull/215#issuecomment-7842541190","evidence reference")
    require(e.get("workerVersion")==VERSION and e.get("deployedCommit")==DEPLOYED_SHA,"evidence version")
    require(e.get("deploymentRun")==50305793246 and e.get("auditRun")==50307737553 and e.get("runnerAudit")=="FAIL_HTTP_403","historical runner status")
    require(e.get("local")=={
        "method":"POST","path":"/api/tasun/inspection/attachment/capability",
        "origin":ORIGIN,"http":503,"contentType":"application/json",
        "marker":"plan-b-20261218","error":"INSPECTION_QA_DISABLED",
        "cfRay":"a6beadd509d39e59-SJC","credentials":False
    },"local evidence mismatch")

def validate_config(config):
    require(config.get("name")==TARGET and config.get("main")=="worker-h-staging.mjs" and config.get("preview_urls") is False,"Staging config identity")
    dbs=config.get("d1_databases",[])
    require(len(dbs)==1 and dbs[0].get("binding")=="DB" and dbs[0].get("database_id")=="ca30bb1d-314a-44e3-b889-08b30a0eba27","Staging D1 config")
    require(len(config.get("vars",{}))==11,"Staging vars count")
    require(config["vars"].get("TASUN_MATERIAL_ATTACHMENT_ENABLED")=="1" and config["vars"].get("TASUN_ALLOW_BROWSER_SESSION_BRIDGE")=="0","existing material/session config")

def expected_vars(config):
    validate_config(config)
    return {**config["vars"],
        "TASUN_INSPECTION_ATTACHMENT_ENABLED":"0",
        "TASUN_INSPECTION_OAUTH_DIAGNOSTIC_ENABLED":"0",
        "TASUN_INSPECTION_ATTACHMENT_POLICY":"explicit-page-grant-v1",
        "TASUN_INSPECTION_ATTACHMENT_ADMIN_ROOT":"/Tasun-C-QA/施工",
        "TASUN_INSPECTION_ATTACHMENT_WRITE_ROOT":"/Tasun-C-QA/施工",
        "TASUN_INSPECTION_ATTACHMENT_ORIGIN":"https://tasun-material-login-qa.tasun-g3-pr104-preview.pages.dev",
    }

def active_version(payload):
    deployments=payload.get("deployments",[])
    require(bool(deployments),"active deployment missing")
    versions=deployments[0].get("versions",[])
    require(len(versions)==1 and versions[0].get("percentage")==100 and versions[0].get("version_id")==VERSION,"active Worker differs from verified version or not 100%")
    return versions

def validate_bindings(config, bindings):
    expected=expected_vars(config)
    for name,value in sorted(expected.items()):
        matches=[x for x in bindings if x.get("name")==name]
        require(len(matches)==1 and matches[0].get("type")=="plain_text" and matches[0].get("text")==value,"binding mismatch: "+name)
    db=[x for x in bindings if x.get("type")=="d1"]
    require(len(db)==1 and db[0].get("name")=="DB" and (db[0].get("id") or db[0].get("database_id"))==config["d1_databases"][0]["database_id"],"live Staging D1 binding mismatch")
    return len(expected)

def verify_live(get, config):
    before=active_version(get("/deployments"))
    count=validate_bindings(config,get("/versions/"+VERSION)["resources"]["bindings"])
    require(active_version(get("/deployments"))==before,"deployment changed during gate")
    return count

def verify_source():
    require(os.environ.get("GITHUB_REF")==BRANCH and os.environ.get("GITHUB_EVENT_NAME")=="workflow_dispatch","not approved Staging dispatch")
    require(os.environ.get("PAGES_PROJECT")=="tasun-g3-pr104-preview" and os.environ.get("PREVIEW_BRANCH")=="tasun-inspection-ui-qa","not isolated Pages preview")
    def git(*args):
        return subprocess.check_output(["git",*args],cwd=ROOT)
    require(git("rev-parse","HEAD").decode().strip()==os.environ.get("GITHUB_SHA"),"checkout SHA mismatch")
    require(git("hash-object","tasun-api/wrangler.staging.toml").decode().strip()=="68b01663db65e504e959c3c12e079795c25ead1c","Staging config changed")
    paths={x.decode() for x in git("diff","--name-only","-z",DEPLOYED_SHA,"HEAD").split(b"\0") if x}
    require(paths<=ALLOWED_DIFF,"runtime or non-gate source differs from deployed commit")

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):
        return None

def main():
    verify_source()
    validate_evidence(json.loads(EVIDENCE.read_text(encoding="utf-8")))
    config=tomllib.loads((ROOT/"tasun-api/wrangler.staging.toml").read_text())
    account=os.environ.get("CF_ACCOUNT","")
    token=os.environ.get("CF_TOKEN","")
    require(bool(re.fullmatch(r"[0-9a-fA-F]{32}",account)) and bool(token),"existing Cloudflare read credentials unavailable")
    base="https://api.cloudflare.com/client/v4/accounts/"+account+"/workers/scripts/"+TARGET
    opener=urllib.request.build_opener(NoRedirect())
    def get(path):
        require(path in {"/deployments","/versions/"+VERSION},"unexpected endpoint")
        req=urllib.request.Request(base+path,method="GET",headers={"Authorization":"Bearer "+token})
        try:
            with opener.open(req,timeout=20) as res:
                result=json.load(res)
        except urllib.error.HTTPError as exc:
            raise GateError("Cloudflare management GET HTTP "+str(exc.code)) from None
        require(result.get("success") is True,"Cloudflare management GET unconfirmed")
        return result["result"]
    count=verify_live(get,config)
    summary=[
        "Plan B Pages controlled gate: PASS",
        "Operator local disabled response: HTTP 503 / marker / CORS / JSON (recorded screenshot; not a fresh runner probe)",
        "Historical GitHub runner audit #62: FAIL_HTTP_403 (unchanged)",
        "Active Worker: "+VERSION+" (100%)",
        "Live allowlisted vars: "+str(count)+"/17 MATCH; Staging D1 binding MATCH",
        "Construction attachment and OAuth diagnostic disabled; material enabled.",
        "Pages preview only. No Worker deployment, security setting or data write."
    ]
    print("\n".join(summary))
    with open(os.environ["GITHUB_STEP_SUMMARY"],"a",encoding="utf-8") as f:
        f.write("\n".join(summary)+"\n")

if __name__=="__main__":
    try:
        main()
    except (GateError,KeyError,TypeError,ValueError,OSError,subprocess.SubprocessError) as exc:
        # Never dump API payloads or secret values to Actions logs.
        raise SystemExit("STOP: "+(str(exc) if isinstance(exc,GateError) else type(exc).__name__)) from None

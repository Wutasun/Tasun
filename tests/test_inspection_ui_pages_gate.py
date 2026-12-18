import copy
import importlib.util
import json
import tomllib
import unittest
from pathlib import Path

ROOT=Path(__file__).resolve().parent.parent
spec=importlib.util.spec_from_file_location("pages_gate",ROOT/"tasun-api/verify-inspection-ui-pages-gate.py")
g=importlib.util.module_from_spec(spec)
spec.loader.exec_module(g)

class GateTests(unittest.TestCase):
    def setUp(self):
        self.cfg=tomllib.loads((ROOT/"tasun-api/wrangler.staging.toml").read_text())
        self.ev=json.loads(g.EVIDENCE.read_text())
        self.bindings=[dict(name=k,type="plain_text",text=v) for k,v in g.expected_vars(self.cfg).items()]
        self.bindings.append(dict(name="DB",type="d1",id=self.cfg["d1_databases"][0]["database_id"]))
        self.active=dict(deployments=[dict(versions=[dict(version_id=g.VERSION,percentage=100)])])
    def get(self,path):
        if path=="/deployments":
            return self.active
        if path=="/versions/"+g.VERSION:
            return {"resources":{"bindings":self.bindings}}
        self.fail("unexpected endpoint")
    def test_positive(self):
        g.validate_evidence(self.ev)
        self.assertEqual(g.verify_live(self.get,self.cfg),17)
    def test_evidence_wrong_version(self):
        self.ev["workerVersion"]="other"
        with self.assertRaises(g.GateError):g.validate_evidence(self.ev)
    def test_evidence_wrong_runtime(self):
        self.ev["local"]["http"]=403
        with self.assertRaises(g.GateError):g.validate_evidence(self.ev)
    def test_runner_failure_not_relabelled(self):
        self.ev["runnerAudit"]="PASS"
        with self.assertRaises(g.GateError):g.validate_evidence(self.ev)
    def test_new_version(self):
        self.active["deployments"][0]["versions"][0]["version_id"]="other"
        with self.assertRaises(g.GateError):g.verify_live(self.get,self.cfg)
    def test_split_traffic(self):
        self.active["deployments"][0]["versions"][0]["percentage"]=99
        with self.assertRaises(g.GateError):g.verify_live(self.get,self.cfg)
    def test_enabled(self):
        next(x for x in self.bindings if x["name"]=="TASUN_INSPECTION_ATTACHMENT_ENABLED")["text"]="1"
        with self.assertRaises(g.GateError):g.verify_live(self.get,self.cfg)
    def test_diagnostic_enabled(self):
        next(x for x in self.bindings if x["name"]=="TASUN_INSPECTION_OAUTH_DIAGNOSTIC_ENABLED")["text"]="1"
        with self.assertRaises(g.GateError):g.verify_live(self.get,self.cfg)
    def test_material_changed(self):
        next(x for x in self.bindings if x["name"]=="TASUN_MATERIAL_ATTACHMENT_ENABLED")["text"]="0"
        with self.assertRaises(g.GateError):g.verify_live(self.get,self.cfg)
    def test_missing(self):
        self.bindings.pop(0)
        with self.assertRaises(g.GateError):g.verify_live(self.get,self.cfg)
    def test_duplicate(self):
        self.bindings.append(copy.deepcopy(self.bindings[0]))
        with self.assertRaises(g.GateError):g.verify_live(self.get,self.cfg)
    def test_wrong_d1(self):
        self.bindings[-1]["id"]="other"
        with self.assertRaises(g.GateError):g.verify_live(self.get,self.cfg)
    def test_active_change(self):
        calls=[]
        def get(path):
            calls.append(path)
            if len(calls)==3:
                self.active["deployments"][0]["versions"][0]["version_id"]="other"
            return self.get(path)
        with self.assertRaises(g.GateError):g.verify_live(get,self.cfg)
    def test_wrong_preview_config(self):
        self.cfg["preview_urls"]=True
        with self.assertRaises(g.GateError):g.verify_live(self.get,self.cfg)

if __name__=="__main__":
    unittest.main()

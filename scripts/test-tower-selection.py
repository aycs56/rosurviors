"""First-job selection, persistence and entry boundaries on owned QA accounts."""
import copy
import json
import os
from pathlib import Path
import runpy
import secrets
import subprocess
import sys
import unittest
from psycopg.types.json import Jsonb

ROOT=Path(__file__).resolve().parents[1]
sys.path[:0]=[str(ROOT),str(ROOT/'scripts')]
Fixture=runpy.run_path(str(ROOT/'scripts/test-admin-integration.py'))['IntegrationFixture']

class SelectionTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        os.environ['QA_DATABASE_URL']=(ROOT/'var/qa-postgres/dsn').read_text().strip()
        cls.fx=Fixture();cls.fx.start();cls.addClassCleanup(cls.fx.close)
        cls.docs=json.loads((ROOT/'var/tower-selection-repro/docs.json').read_text('utf8'))
    def setUp(self):
        self.aid=self.fx.ids[0];self.doc=copy.deepcopy(self.docs['acolyte_fixed']);self.cid='selection-acolyte'
        self.seed(self.doc)
    def seed(self,doc):
        with self.fx.connect() as con:
            for table in ('tower_runs','writes','services'):con.execute(f'DELETE FROM localro.{table} WHERE account=%s',(self.aid,))
            con.execute('UPDATE localro.accounts SET doc=%s,rev=1 WHERE id=%s',(Jsonb(doc),self.aid))
    def api(self,path,body):
        return self.fx.backend.dispatch('PUT' if path=='save' else 'POST',path,body,self.fx.tokens[0])
    def select(self,skills):
        return self.api('endless/skills',{'char':self.cid,'skills':skills,'wid':secrets.token_hex(12)})
    def test_first_job_selection_is_idempotent_and_survives_normal_save(self):
        body={'char':self.cid,'skills':['heal','decrease_agi'],'wid':secrets.token_hex(12)}
        selected=self.api('endless/skills',body)
        self.assertEqual(selected['progress']['skills'],body['skills']);self.assertEqual(selected['rev'],2)
        self.assertEqual(self.api('endless/skills',body),selected)
        doc=copy.deepcopy(selected['doc']);chars=json.loads(doc['characters.v1']);chars[0]['name']='Selection Saved';doc['characters.v1']=json.dumps(chars)
        self.api('save',{'doc':doc,'rev':selected['rev'],'wid':secrets.token_hex(12)})
        reloaded=self.api('endless',{'char':self.cid})
        self.assertEqual(reloaded['progress']['skills'],body['skills']);self.assertFalse(reloaded['eligible'])
        self.assertEqual(self.select([])['progress']['skills'],[])
    def test_invalid_selection_never_changes_stored_revision(self):
        for skills in (['holy_smite'],['heal']*2,['asura_strike'],['heal','holy_light','ruwach','decrease_agi']):
            with self.subTest(skills=skills),self.assertRaises(self.fx.backend.Reject):self.select(skills)
        self.assertEqual(self.api('endless',{'char':self.cid})['rev'],1)
    def test_funded_first_job_still_cannot_upgrade_or_reset(self):
        chars=json.loads(self.doc['characters.v1']);chars[0]['endless']['earned']=100
        account=json.loads(self.doc['account.v1']);account['kafra']=10000
        self.doc['characters.v1']=json.dumps(chars);self.doc['account.v1']=json.dumps(account);self.seed(self.doc)
        for path,extra in [('endless/upgrade',{'id':'hp'}),('op',{'op':'towerReset'}),('endless/floors/reset',{})]:
            with self.subTest(path=path),self.assertRaises(self.fx.backend.Reject):
                self.api(path,{'char':self.cid,'wid':secrets.token_hex(12),**extra})
        self.assertEqual(self.api('endless',{'char':self.cid})['rev'],1)
    def test_selected_first_job_cannot_start_real_tower_worker(self):
        doc=self.select(['heal'])['doc']
        result=subprocess.run(['node',str(ROOT/'scripts/native-tower.mjs')],cwd=ROOT,input=json.dumps({'op':'start','doc':doc,'char':self.cid,'seed':1,'wave':1})+'\n',capture_output=True,text=True,encoding='utf8',timeout=20)
        self.assertEqual(result.returncode,0,result.stderr[-500:]);self.assertEqual(json.loads(result.stdout),{'ok':False,'error':'locked'})
    def test_second_job_requires_learned_skills(self):
        self.seed(self.docs['sage:1']);self.cid='selection-sage'
        self.assertEqual(self.select(['earth_spike'])['progress']['skills'],['earth_spike'])
        with self.assertRaises(self.fx.backend.Reject):self.select(['volcano'])

if __name__=='__main__':unittest.main(verbosity=2)

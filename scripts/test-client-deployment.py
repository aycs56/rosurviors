"""Run client preparation in a disposable checkout and execute the host predicate."""
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]


class ClientDeploymentTests(unittest.TestCase):
    def setUp(self):
        self.build_env={k:v for k,v in os.environ.items() if k!='COFFEE_BUILD_ROOT'}
        self.temp = tempfile.TemporaryDirectory(prefix='coffee-client-qa-')
        self.root = Path(self.temp.name)
        for path in ['reference','scripts','client']: (self.root/path).mkdir()
        for name in ['main.js','index.html','talents.js','talents.html','shared.js']: shutil.copy2(ROOT/'reference'/name,self.root/'reference'/name)
        for name in ['prepare-client.py','second-jobs.js','loot-recovery.js','native-api.js','native-simulation-api.js','talent-tier.js','asset-loading.js','mail-rules.js','prepare-probability-client.py','probability-rules.js','prepare-mail-client.py','mail-affixes.js','prepare-progression-client.py']:
            shutil.copy2(ROOT/'scripts'/name,self.root/'scripts'/name)
        shutil.copy2(ROOT/'probability-defaults.json',self.root/'probability-defaults.json')
        shutil.copy2(ROOT/'extended-gear-drops.json',self.root/'extended-gear-drops.json')
        shutil.copy2(ROOT/'client/rules.json',self.root/'client/rules.json')
        for name in ('prepare-party-client.py','party-loot-client.js','prepare-extended-jobs.py','prepare-second-affixes.py','prepare-tower-client.py','reconnect-client.js','pet-accessory-client.js','prepare-options-logout.py','options-logout-client.js'):
            shutil.copy2(ROOT/'scripts'/name,self.root/'scripts'/name)

    def tearDown(self): self.temp.cleanup()

    def test_explicit_domain_works_and_unrelated_domain_is_rejected(self):
        result = subprocess.run([sys.executable,str(self.root/'scripts/prepare-client.py')],env={**self.build_env,'COFFEE_PUBLIC_ORIGIN':'https://games.example.test'},capture_output=True,text=True)
        self.assertEqual(result.returncode,0,result.stderr)
        source=(self.root/'client/build/main-BhDiOjbR.js').read_text('utf8')
        self.assertLess(source.index('let localOptionsLogoutSession'), source.rindex('$V().catch('))
        predicate=re.search(r'function Yc\(\)\{[^}]+\}',source).group()
        code='const o_=[],i_=x=>x;let ly=null,location={hostname:process.argv[1]};'+predicate+';console.log(Yc())'
        for host,expected in [('games.example.test','true'),('127.0.0.1','true'),('localhost','true'),('evil.test','false')]:
            actual=subprocess.check_output(['node','-e',code,host],text=True).strip()
            self.assertEqual(actual,expected,host)
        html=(self.root/'client/index.html').read_text('utf8')
        self.assertRegex(html,r'<meta name="robots" content="[^"]*noindex')
        self.assertNotRegex(html,r'<link[^>]+rel="canonical"')

    def test_invalid_public_origin_fails_before_writing_client(self):
        result=subprocess.run([sys.executable,str(self.root/'scripts/prepare-client.py')],env={**self.build_env,'COFFEE_PUBLIC_ORIGIN':'https://evil.test/path'},capture_output=True)
        self.assertNotEqual(result.returncode,0)
        self.assertFalse((self.root/'client/build/main-BhDiOjbR.js').exists())

    def test_second_job_docs_and_simulator_keep_real_unlock_rules(self):
        result=subprocess.run([sys.executable,str(self.root/'scripts/prepare-client.py')],env=self.build_env,capture_output=True,text=True)
        self.assertEqual(result.returncode,0,result.stderr)
        source=(self.root/'client/build/main-BhDiOjbR.js').read_text('utf8')
        self.assertIn('P=o===Pu&&ao(t.job).length<2',source)
        self.assertTrue('wk-dev-tag' not in source, 'Wiki development tag remains')
        self.assertTrue('Nf=()=>`<span class="wk-dev">' not in source, 'Wiki badge remains')
        self.assertTrue('2nd jobs are still in development: their skills may change.' not in source, 'Current Wiki development copy remains')
        page=self.root/'client/build/talents-DiDeCrXP.js'
        self.assertTrue(page.exists(), 'Private deployment must prepare the talent simulator too')
        planner=page.read_text('utf8')
        self.assertNotIn('<span class="tag dev">',planner)
        self.assertIn('contextmenu',planner)
        self.assertIn('data-reset',planner)
        self.assertIn('cs(s,s.job,z,a,K(s.job,a))',planner)
        html=(self.root/'client/talents.html').read_text('utf8')
        self.assertIn('name="robots"',html)
        self.assertNotIn('rel="canonical"',html)


if __name__=='__main__':unittest.main(verbosity=2)

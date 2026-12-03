"""Real dispatch, run validation and PG receipts; QA database/account only."""
import json
import os
from pathlib import Path
import runpy
import secrets
import subprocess
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
Base = runpy.run_path(str(ROOT / 'scripts/test-run-settlement.py'))['SettlementTests']


class GearTests(Base):
    @classmethod
    def setUpClass(cls):
        engine = Path(os.environ['COFFEE_ENGINE_PATH']).resolve()
        assert engine.is_relative_to(ROOT / 'var/qa-extended-gear-build')
        super().setUpClass()
        cls.data = json.loads((ROOT / 'var/extended-gear-test/fixtures.json').read_text('utf8'))
        cls.fixture = {'before': cls.data['docs']['gunslinger'], 'char': 'gear-gunslinger'}
        cls.ledger = ROOT / 'var/extended-gear-test/ledger.mjs'
        cls.ledger.write_text('import ' + json.dumps((ROOT / 'scripts/native-host.mjs').as_uri()) + ';\n'
            + 'import {nativeTransaction} from ' + json.dumps(engine.as_uri()) + ';\n'
            + 'let raw="";for await(const chunk of process.stdin)raw+=chunk;const {doc,body,run}=JSON.parse(raw);'
            + 'Math.random=()=>Number(process.env.QA_GEAR_ROLL);'
            + 'try{const output=JSON.stringify(nativeTransaction(doc,body,run));await new Promise(resolve=>process.stdout.write(output,resolve));process.exit(0)}catch{process.stderr.write("bad");process.exit(1)}', 'utf8')

    def reset_doc(self, doc):
        from psycopg.types.json import Jsonb
        with self.connect() as con:
            con.execute('UPDATE localro.accounts SET doc=%s,rev=rev+1 WHERE id=%s', (Jsonb(doc), self.account))

    def test_all_real_sources_persist_retry_and_reload(self):
        original = self.backend.native
        for case in self.data['cases']:
            with self.subTest(stage=case['stage'], mob=case['mob'], item=case['id']):
                job = case['need'][0]
                self.reset_doc(self.data['docs'][job])
                key = secrets.token_hex(10)
                run = self.api('run', {'stage': case['stage'], 'char': 'gear-'+job, 'key': key, 'sl': True})
                seconds = self.backend.RULES['stages'][case['stage']]['runLength'] + 120
                with self.connect() as con:
                    con.execute("UPDATE localro.runs SET started=now()-(%s * interval '1 second') WHERE id=%s AND account=%s", (seconds, run['run'], self.account))
                def controlled(doc, body, state=None):
                    if body.get('op') != 'loot':
                        return original(doc, body, state)
                    result = subprocess.run([str(ROOT/'var/runtime/node-v24.19.0-win-x64/node.exe'), str(self.ledger)],
                        input=json.dumps({'doc': doc, 'body': body, 'run': state}, default=str), capture_output=True,
                        text=True, encoding='utf8', env={**os.environ, 'QA_GEAR_ROLL': str(case['roll'])}, timeout=20)
                    if result.returncode:
                        raise AssertionError('Controlled QA ledger failed')
                    return json.loads(result.stdout)
                body = {'op': 'loot', 'key': key, 'kills': {case['mob']: 1}, 'secs': seconds, 'dr': {case['mob']: [1, 0]}}
                with patch.object(self.backend, 'native', controlled):
                    first = self.api('op', body)
                self.assertEqual([g['itemId'] for g in first['granted']['gear']], [case['id']])
                again = self.api('op', body)
                self.assertTrue(again['again'])
                self.assertEqual(first['granted'], again['granted'])
                saved = self.api('save')
                inventory = json.loads(saved['doc']['account.v1'])['inventory']
                before_ids = {g['uid'] for g in json.loads(self.data['docs'][job]['account.v1'])['inventory']}
                self.assertEqual(len(inventory), len(before_ids) + 1)
                self.assertEqual([g for g in inventory if g['uid'] not in before_ids], first['granted']['gear'])
                self.save(saved['doc'])
                self.assertEqual(json.loads(self.api('save')['doc']['account.v1'])['inventory'], inventory)
                self.assertIn('run', self.api('run', {'stage': 'prontera', 'char': 'gear-'+job, 'key': secrets.token_hex(10)}))

    def test_three_story_rewards_remain_one_time(self):
        for case in self.data['stories']:
            with self.subTest(job=case['job']):
                self.reset_doc(case['before'])
                run = self.api('run', {'stage': 'sunken_story', 'char': case['char'], 'key': secrets.token_hex(10)})
                self.save(case['next'], run['run'])
                saved = self.api('save')
                inventory = json.loads(saved['doc']['account.v1'])['inventory']
                before_ids = {g['uid'] for g in json.loads(case['before']['account.v1'])['inventory']}
                self.assertEqual(len(inventory), len(before_ids) + 1)
                self.assertEqual([g['itemId'] for g in inventory if g['uid'] not in before_ids], [case['reward']])
                self.save(saved['doc'], run['run'])
                self.assertEqual(json.loads(self.api('save')['doc']['account.v1'])['inventory'], inventory)
                self.assertIn('run', self.api('run', {'stage': 'prontera', 'char': case['char'], 'key': secrets.token_hex(10)}))


if __name__ == '__main__':
    suite = unittest.TestSuite(GearTests(name) for name in (
        'test_all_real_sources_persist_retry_and_reload', 'test_three_story_rewards_remain_one_time'))
    result = unittest.TextTestRunner(verbosity=2).run(suite)
    raise SystemExit(not result.wasSuccessful())

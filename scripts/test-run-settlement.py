"""Actual dispatch/PG settlement against the guarded QA database, never production."""
import copy
import hashlib
import json
import os
from pathlib import Path
import secrets
import sys
import unittest

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))

class SettlementTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        import psycopg
        from psycopg.rows import dict_row
        dsn=os.environ.get('QA_DATABASE_URL') or (ROOT/'var/qa-postgres/dsn').read_text().strip()
        cls.connect=staticmethod(lambda:psycopg.connect(dsn,row_factory=dict_row,connect_timeout=3))
        with cls.connect() as con:
            assert con.execute('SELECT current_database() AS db,inet_server_port() AS port').fetchone()=={'db':'coffee_access_qa','port':55432}
        os.environ['DATABASE_URL']=dsn
        os.environ['PATH']=str(ROOT/'var/runtime/node-v24.19.0-win-x64')+os.pathsep+os.environ['PATH']
        import standalone
        cls.backend=standalone
        cls.fixture=json.loads((ROOT/'var/run-settlement-test/story-fixture.json').read_text())

    def setUp(self):
        from psycopg.types.json import Jsonb
        self.token=secrets.token_urlsafe(32)
        with self.connect() as con:
            self.account=con.execute('INSERT INTO localro.accounts(name,password_hash,doc) VALUES(%s,%s,%s) RETURNING id',
                ('qaloot_'+secrets.token_hex(4),self.backend.password_hash('OnlyQaLoot88'),Jsonb(self.fixture['before']))).fetchone()['id']
            con.execute('INSERT INTO localro.sessions(token,account) VALUES(%s,%s)',(hashlib.sha256(self.token.encode()).hexdigest(),self.account))
        self.addCleanup(self.cleanup)

    def cleanup(self):
        with self.connect() as con:
            for table in ('sessions','writes','migrations','services','runs'):
                con.execute(f'DELETE FROM localro.{table} WHERE account=%s',(self.account,))
            con.execute('DELETE FROM localro.accounts WHERE id=%s',(self.account,))

    def api(self,action,body=None):
        return self.backend.dispatch('GET' if body is None else 'PUT' if action=='save' else 'POST',action,body or {},self.token)

    def story_run(self):
        return self.api('run',{'stage':'sunken_story','char':self.fixture['char'],'key':secrets.token_hex(8)})['run']

    def save(self,doc,run=None,wid=None):
        current=self.api('save')
        return self.api('save',{'rev':current['rev'],'wid':wid or secrets.token_hex(12),'doc':doc,**({'run':run} if run else {})})

    def test_story_reward_saves_and_can_start_next_run(self):
        run=self.story_run();reply=self.save(self.fixture['next'],run)
        saved=self.api('save');account=json.loads(saved['doc']['account.v1'])
        self.assertEqual(len(account['inventory']),1)
        reward=account['inventory'][0]
        self.assertEqual(reward['itemId'],self.fixture['reward'])
        self.assertFalse(reward.get('unid'))
        self.assertTrue(reward['affixes'])
        self.assertEqual(reply['doc'],saved['doc'],'browser receives identified authoritative reward')
        self.save(saved['doc'])
        self.assertIn('run',self.api('run',{'stage':'sunken','char':self.fixture['char'],'key':secrets.token_hex(8)}))

    def test_story_reward_cannot_be_added_without_its_run(self):
        with self.assertRaises(self.backend.Reject):self.save(self.fixture['next'])
        wrong=self.api('run',{'stage':'prontera','char':self.fixture['char'],'key':secrets.token_hex(8)})['run']
        with self.assertRaises(self.backend.Reject):self.save(self.fixture['next'],wrong)

    def test_story_receipt_survives_later_loot_request(self):
        run=self.story_run();self.save(self.fixture['next'],run)
        with self.connect() as con:
            key=con.execute('SELECT key FROM localro.runs WHERE id=%s',(run,)).fetchone()['key']
        self.api('op',{'op':'loot','key':key,'kills':{},'secs':0,'dr':{}})
        with self.connect() as con:
            receipt=con.execute('SELECT result FROM localro.runs WHERE id=%s',(run,)).fetchone()['result']
        self.assertIn('storyReward',receipt);self.assertIn('granted',receipt)

    def test_story_reward_receipt_prevents_reclaim_after_character_recreation(self):
        run=self.story_run();self.save(self.fixture['next'],run)
        saved=self.api('save')['doc']
        removed={**saved,'characters.v1':'[]'};self.save(removed)
        # A recreated client character with the same id cannot reset the
        # server's per-character reward receipt, even under a fresh run key.
        restored={**saved,'characters.v1':self.fixture['before']['characters.v1']};self.save(restored)
        for proof in (run,self.story_run()):
            doc={**self.fixture['next']};account=json.loads(saved['account.v1'])
            item=json.loads(self.fixture['next']['account.v1'])['inventory'][0];item['uid']=secrets.token_hex(8)
            account['inventory'].append(item);doc['account.v1']=json.dumps(account)
            with self.assertRaises(self.backend.Reject):self.save(doc,proof)

    def test_story_reward_rejects_extra_or_modified_items(self):
        run=self.story_run()
        for field,value in [('itemId',1101),('quality',5),('refine',10),('cards',[4001])]:
            doc=copy.deepcopy(self.fixture['next']);account=json.loads(doc['account.v1'])
            account['inventory'][0][field]=value;doc['account.v1']=json.dumps(account)
            with self.subTest(field=field),self.assertRaises(self.backend.Reject):self.save(doc,run)
        doc=copy.deepcopy(self.fixture['next']);account=json.loads(doc['account.v1'])
        extra=copy.deepcopy(account['inventory'][0]);extra['uid']='duplicate';account['inventory'].append(extra);doc['account.v1']=json.dumps(account)
        with self.assertRaises(self.backend.Reject):self.save(doc,run)

    def test_loot_retry_keeps_grant_once(self):
        run=self.api('run',{'stage':'prontera','char':self.fixture['char'],'key':'qa-normal-drop','sl':True})
        body={'op':'loot','key':'qa-normal-drop','kills':{'poring':1},'secs':0,'dr':{'poring':[1,0]}}
        first=self.api('op',body);again=self.api('op',body)
        self.assertEqual(len(first['granted']['gear']),1)
        self.assertEqual(first['granted'],again['granted']);self.assertTrue(again['again'])
        self.assertEqual(len(json.loads(self.api('save')['doc']['account.v1'])['inventory']),1)

    def test_legitimate_summon_kills_do_not_discard_all_loot(self):
        self.api('run',{'stage':'prontera','char':self.fixture['char'],'key':'qa-summon-drop','sl':True})
        result=self.api('op',{'op':'loot','key':'qa-summon-drop','kills':{'poring':1,'dragon_fly':1,'chonchon':1},'secs':0,'dr':{'poring':[1,0]}})
        self.assertEqual(len(result['granted']['gear']),1)

    def test_all_summons_are_stage_scoped(self):
        for stage,mobs in self.backend.RUN_SUMMONS.items():
            key=secrets.token_hex(8)
            self.api('run',{'stage':stage,'char':self.fixture['char'],'key':key,'sl':True})
            result=self.api('op',{'op':'loot','key':key,'kills':dict.fromkeys(mobs,1),'secs':0,'dr':{}})
            self.assertIn('granted',result)
        self.api('run',{'stage':'sewer','char':self.fixture['char'],'key':'qa-cross-stage','sl':True})
        with self.assertRaises(self.backend.Reject):
            self.api('op',{'op':'loot','key':'qa-cross-stage','kills':{'chonchon':1},'secs':0,'dr':{}})

    def test_unrelated_monster_still_rejected(self):
        self.api('run',{'stage':'prontera','char':self.fixture['char'],'key':'qa-invalid-drop','sl':True})
        with self.assertRaises(self.backend.Reject):
            self.api('op',{'op':'loot','key':'qa-invalid-drop','kills':{'drake':1},'secs':0,'dr':{}})

if __name__=='__main__':unittest.main(verbosity=2)

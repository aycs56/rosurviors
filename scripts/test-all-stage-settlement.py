"""All stage settlement via the real dispatcher, guarded QA accounts only."""
import datetime
import json
from pathlib import Path
import runpy
import secrets
import unittest
from unittest.mock import patch

ROOT=Path(__file__).resolve().parents[1]
Base=runpy.run_path(str(ROOT/'scripts/test-run-settlement.py'))['SettlementTests']

class AllStageTests(Base):
    def age_run(self,key,seconds):
        with self.connect() as con:
            con.execute("UPDATE localro.runs SET started=now()-(%s * interval '1 second') WHERE account=%s AND key=%s",(seconds,self.account,key))

    def test_every_stage_settles_after_timer_and_retries_once(self):
        fixtures=json.loads((ROOT/'var/run-settlement-test/all-stage-fixture.json').read_text())
        self.assertEqual(len(fixtures['stages']),12)
        for stage,case in fixtures['stages'].items():
            with self.subTest(stage=stage):
                key=secrets.token_hex(8)
                run=self.api('run',{'stage':stage,'char':self.fixture['char'],'key':key,'sl':True})
                seconds=self.backend.RULES['stages'][stage]['runLength']+121
                self.age_run(key,seconds)
                kills=dict.fromkeys(set(case['mobs'])|self.backend.RUN_SUMMONS.get(stage,set()),1)
                counts={};normal=0;groups=set()
                if not case['story']:
                    for mob in case['gear']:
                        monster=self.backend.RULES['monsters'][mob]
                        if monster.get('boss'):
                            group=monster.get('group',mob)
                            if group in groups:continue
                            groups.add(group);n=run['cap']['boss'][group]
                        else:
                            if normal>=run['cap']['mob']:continue
                            normal+=1;n=1
                        counts[mob]=[n,0]
                    for mob in case['cards'][:run['cap']['card']]:counts.setdefault(mob,[0,0])[1]=1
                body={'op':'loot','key':key,'kills':kills,'secs':seconds,'dr':counts}
                first=self.api('op',body);again=self.api('op',body)
                self.assertEqual(len(first['granted']['gear']),sum(v[0] for v in counts.values()))
                self.assertEqual(len(first['granted']['cards']),sum(v[1] for v in counts.values()))
                self.assertEqual(first['granted'],again['granted']);self.assertTrue(again['again'])
                saved=json.loads(self.api('save')['doc']['account.v1'])
                self.assertTrue({g['uid'] for g in first['granted']['gear']}<={g['uid'] for g in saved['inventory']})
                if stage=='louyang':self.assertEqual(sorted(first['granted']['balls']),[0,0,0,0,0,1])

    def test_both_story_rewards_for_each_supported_job(self):
        fixtures=json.loads((ROOT/'var/run-settlement-test/all-stage-fixture.json').read_text())
        for fixture in fixtures['stories']:
            with self.subTest(stage=fixture['stage'],job=fixture['job']):
                # An independent owned character/account document per scenario.
                from psycopg.types.json import Jsonb
                with self.connect() as con:con.execute('UPDATE localro.accounts SET doc=%s,rev=rev+1 WHERE id=%s',(Jsonb(fixture['before']),self.account))
                key=secrets.token_hex(8)
                run=self.api('run',{'stage':fixture['stage'],'char':fixture['char'],'key':key})
                reply=self.save(fixture['next'],run['run'])
                saved=self.api('save')
                gear=json.loads(saved['doc']['account.v1'])['inventory']
                self.assertEqual(len(gear),1);self.assertEqual(gear[0]['itemId'],fixture['reward']);self.assertFalse(gear[0].get('unid'))
                self.assertEqual(reply['doc'],saved['doc'])
                self.save(saved['doc'])
                self.assertIn('run',self.api('run',{'stage':'prontera','char':fixture['char'],'key':secrets.token_hex(8)}))

    def test_clock_still_limits_each_speed_and_bad_seconds(self):
        for speed in (1,2,3):
            run={'stage':'geffen','request':{'speed':speed},'started':datetime.datetime.now(datetime.timezone.utc)-datetime.timedelta(seconds=300)}
            self.backend.validate_run(run,{'secs':300*speed,'kills':{}})
            for seconds in (300*speed+11,-1,float('nan'),float('inf'),True):
                with self.subTest(speed=speed,seconds=seconds),self.assertRaises(self.backend.Reject):self.backend.validate_run(run,{'secs':seconds,'kills':{}})

    def test_louyang_rare_decision_and_rewards_are_stable(self):
        key=secrets.token_hex(8)
        run=self.api('run',{'stage':'louyang','char':self.fixture['char'],'key':key,'sl':True})
        body={'op':'loot','key':key,'kills':{'dark_snake_lord':1,'ink_snake':2,'ink_serpent':1},'secs':0,'dr':{'dark_snake_lord':[1,1]}}
        with self.assertRaises(self.backend.Reject):self.api('op',body)
        with patch.object(self.backend.secrets,'randbelow',return_value=0):self.assertEqual(self.api('rare',{'run':run['run']}),{'rare':True})
        with patch.object(self.backend.secrets,'randbelow',side_effect=AssertionError('reroll')):self.assertEqual(self.api('rare',{'run':run['run']}),{'rare':True})
        first=self.api('op',body);again=self.api('op',body)
        self.assertEqual(first['granted'],again['granted']);self.assertEqual(first['granted']['balls'],[2]);self.assertEqual(len(first['granted']['gear']),1)
        with self.assertRaises(self.backend.Reject):self.api('rare',{'run':'not-owned'})
        for roll in (199999,200000):
            run=self.api('run',{'stage':'louyang','char':self.fixture['char'],'key':secrets.token_hex(8)})
            with patch.object(self.backend.secrets,'randbelow',return_value=roll):self.assertEqual(self.api('rare',{'run':run['run']})['rare'],roll<200000)

if __name__=='__main__':unittest.main(verbosity=2)

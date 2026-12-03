"""Replay/snapshot regression against the real tower worker, isolated QA fixture."""
import asyncio
import copy
import json
import os
from pathlib import Path
import sys
import unittest

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from tower import Worker
from probability_settings import original_snapshot

@unittest.skipUnless(os.environ.get('QA_DATABASE_URL'),'isolated QA fixture required')
class TowerProbabilityTests(unittest.IsolatedAsyncioTestCase):
    async def test_worker_restart_replay_preserves_snapshot_and_deduplicates(self):
        import psycopg
        with psycopg.connect(os.environ['QA_DATABASE_URL']) as con:
            self.assertEqual(con.execute('SELECT current_database(),inet_server_port()').fetchone(),('coffee_access_qa',55432))
            doc=copy.deepcopy(con.execute("SELECT doc FROM localro.accounts WHERE name='qa_play2026'").fetchone()[0])
        char=json.loads(doc['characters.v1'])[0]
        char.update(promotion='knight',level=99,jobLevel=50,mvpsDefeated=list(json.loads((ROOT/'client/rules.json').read_text('utf8'))['monsters']))
        doc['characters.v1']=json.dumps([char])
        rates=original_snapshot();rates['version']=27
        packet={'op':'in','at':0,'runs':[0,0,30],'from':0,'checks':[],'picks':[]}
        start={'op':'start','doc':doc,'char':char['id'],'seed':45678,'wave':1,'probabilities':rates}
        first=await Worker.start()
        try:
            await first.call(start)
            await first.call(packet)
            await first.call(packet)
            state=await first.call({'op':'state'})
            replay=await first.call({'op':'restore'})
            self.assertEqual(state['probabilities'],rates)
            self.assertEqual(replay['runs'],[0,0,30]);self.assertEqual(replay['picks'],[])
        finally:await first.close()
        second=await Worker.start()
        try:
            await second.call(start)
            await second.call(packet)
            self.assertEqual(await second.call({'op':'state'}),state)
        finally:await second.close()
        changed=copy.deepcopy(rates);changed['version']=28
        for key in changed['values']:
            if key.startswith('drop.'):changed['values'][key]=100
        third=await Worker.start()
        try:
            await third.call(start|{'probabilities':changed})
            await third.call(packet)
            other=await third.call({'op':'state'})
            self.assertEqual(other['probabilities'],changed)
            self.assertEqual(other['claim'],state['claim'],'Tower retains its score/fixed-reward rules')
            self.assertEqual(other['ticks'],state['ticks'])
        finally:await third.close()

if __name__=='__main__':unittest.main(verbosity=2)

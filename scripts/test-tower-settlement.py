"""Real WebSocket + worker + guarded QA database, with owned fixture cleanup."""
import asyncio
import copy
import json
from pathlib import Path
import runpy
import secrets
import unittest
from unittest.mock import patch
from aiohttp import web
from aiohttp.test_utils import TestClient,TestServer
from psycopg.types.json import Jsonb

ROOT=Path(__file__).resolve().parents[1]
Base=runpy.run_path(str(ROOT/'scripts/test-run-settlement.py'))['SettlementTests']

class TowerTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        Base.setUpClass.__func__(cls)
        with cls.connect() as con:con.execute((ROOT/'standalone-schema.sql').read_text('utf8'))
    setUp=Base.setUp
    api=Base.api
    def cleanup(self):
        with self.connect() as con:
            con.execute('DELETE FROM localro.tower_runs WHERE account=%s',(self.account,))
            if getattr(self,'entry',None):con.execute('DELETE FROM local_access.accounts WHERE name=%s',(self.entry,))
        Base.cleanup(self)

    def seed(self):
        doc=copy.deepcopy(self.fixture['before']);char=json.loads(doc['characters.v1'])[0]
        char.update(job='swordsman',promotion='knight',level=99,jobLevel=50,mvpsDefeated=list(self.backend.RULES['monsters']))
        doc['characters.v1']=json.dumps([char])
        with self.connect() as con:con.execute('UPDATE localro.accounts SET doc=%s WHERE id=%s',(Jsonb(doc),self.account))
        return doc

    def test_save_restore_finish_and_repeated_receipt(self):asyncio.run(self.journey())
    def test_new_run_settles_disconnected_previous_run(self):asyncio.run(self.journey(replace=True))
    def test_reconnect_invalidates_old_socket_without_losing_checkpoint(self):asyncio.run(self.journey(stale=True))
    def test_expired_save_is_settled_once(self):asyncio.run(self.journey(expire=True))
    def test_second_suspend_settles_instead_of_reopening(self):asyncio.run(self.journey(resuspend=True))
    def test_cleared_floor_rolls_back_and_grants_points_once(self):asyncio.run(self.journey(positive=True))
    def test_long_checkpoints_fit_existing_input_limits(self):
        import tower
        runs=[0,0,120000]
        for n in range(11000):runs.extend([n%2,1,1])
        checks=['12345678']*10001;picks=[0,0,1000,1]
        packets=tower.checkpoint_packets({'runs':runs,'picks':picks},checks)
        self.assertEqual(packets[0]['picks'],picks)
        self.assertEqual(sum(sum(p['runs'][2::3]) for p in packets),131000)
        self.assertEqual([v for p in packets for v in p['checks']],checks)
        moves=0;verified=0
        for packet in packets:
            self.assertEqual(packet['at'],moves);self.assertEqual(packet['from'],verified)
            self.assertLessEqual(len(packet['runs']),30000);self.assertLessEqual(len(packet['checks']),10000)
            self.assertTrue(all(1<=n<=50000 for n in packet['runs'][2::3]))
            moves+=sum(packet['runs'][2::3]);verified+=len(packet['checks'])

    async def journey(self,replace=False,stale=False,expire=False,resuspend=False,positive=False):
        import tower
        from access_web import AccessGate
        doc=self.seed();app=web.Application()
        if positive:
            fixture=json.loads((ROOT/'var/run-settlement-test/tower-fixture.json').read_text());doc=fixture['doc']
            with self.connect() as con:con.execute('UPDATE localro.accounts SET doc=%s WHERE id=%s',(Jsonb(doc),self.account))
        gate=AccessGate(self.connect,'https://qa.example.test');gate.install(app)
        self.entry='qatower'+secrets.token_hex(6);password=secrets.token_urlsafe(24)
        gate.store.create(self.entry,password)
        async def ws(request):return await tower.websocket(request,self.connect,self.backend.authenticate,self.backend.Reject)
        app.router.add_get('/ws',ws)
        client=TestClient(TestServer(app));await client.start_server();mirror=None
        headers={'Origin':str(client.make_url('/')).rstrip('/')}
        await client.post('/access/login',json={'username':self.entry,'password':password},headers=headers)
        async def socket():return await client.ws_connect('/ws',headers=headers)
        try:
            conn=await socket()
            with patch.object(tower.secrets,'randbelow',return_value=122):
                await conn.send_json({'t':'start','token':self.token,'charId':self.fixture['char'],'wave':1})
                started=await conn.receive_json(timeout=15)
            self.assertEqual(started['t'],'started')
            mirror=await tower.Worker.start()
            await mirror.call({'op':'start','doc':doc,'char':self.fixture['char'],'seed':started['seed'],'wave':1,'probabilities':started['probabilities']})
            packet={'t':'in','at':0,'runs':[0,0,30],'from':0,'checks':[],'picks':[]}
            if positive:packet=fixture['packet']
            state=await mirror.call(packet|{'op':'in'});state=await mirror.call({'op':'state'})
            if positive:self.assertEqual(state['claim'],fixture['claim']);self.assertEqual(state['cut'],fixture['cut'])
            with self.assertRaisesRegex(RuntimeError,'cut'):await mirror.call({'op':'suspend','claim':state['claim'],'cut':state['cut']+1})
            await conn.send_json(packet)
            await conn.send_json({'t':'ping'});self.assertEqual(await conn.receive_json(timeout=15),{'t':'pong'})
            if stale:
                old=conn;conn=await socket();await conn.send_json({'t':'resume','token':self.token,'run':started['run']})
                self.assertEqual((await conn.receive_json(timeout=15))['t'],'resumed')
                await old.send_json(packet);self.assertEqual((await old.receive_json(timeout=15))['t'],'error');await old.close()
                with self.connect() as con:self.assertIsNone(con.execute('SELECT status FROM localro.tower_runs WHERE id=%s',(started['run'],)).fetchone()['status'])
            if replace:
                await conn.close()
                second=await socket();await second.send_json({'t':'start','token':self.token,'charId':self.fixture['char'],'wave':1})
                new=await second.receive_json(timeout=15);self.assertEqual(new['t'],'started');self.assertNotEqual(new['run'],started['run'])
                with self.connect() as con:
                    self.assertIsNotNone(con.execute('SELECT status FROM localro.tower_runs WHERE id=%s',(started['run'],)).fetchone()['status'])
                await second.close();return
            before=self.api('save')
            await conn.send_json({'t':'suspend','claim':state['claim'],'cut':state['cut']})
            self.assertEqual(await conn.receive_json(timeout=15),{'t':'suspended'});await conn.close()
            self.assertEqual(self.api('save')['rev'],before['rev'],'suspending must not grant rewards yet')
            info=self.api('endless',{'char':self.fixture['char']});self.assertEqual(info['suspended']['run'],started['run'])
            if positive:self.assertLess(info['suspended']['score'],state['claim']['score'])
            if expire:
                with self.connect() as con:con.execute("UPDATE localro.tower_runs SET checkpoint=jsonb_set(checkpoint,'{saved}',to_jsonb(0)) WHERE id=%s",(started['run'],))
                self.assertNotIn('suspended',self.api('endless',{'char':self.fixture['char']}))
                conn=await socket();await conn.send_json({'t':'resume','restore':True,'token':self.token,'run':started['run']})
                self.assertEqual((await conn.receive_json(timeout=15))['t'],'saved');await conn.close()
                self.assertEqual(self.api('save')['rev'],before['rev']+1);return
            conn=await socket();await conn.send_json({'t':'resume','restore':True,'token':self.token,'run':started['run']})
            resumed=await conn.receive_json(timeout=15);self.assertEqual(resumed['t'],'resumed');self.assertEqual(resumed['ticks'],state['cut'])
            self.assertNotIn('suspended',self.api('endless',{'char':self.fixture['char']}))
            # Reconnects retain the consumed explicit resume and do not award.
            await conn.close();conn=await socket();await conn.send_json({'t':'resume','token':self.token,'run':started['run']})
            self.assertEqual((await conn.receive_json(timeout=15))['t'],'resumed')
            with self.connect() as con:row=con.execute('SELECT * FROM localro.tower_runs WHERE id=%s',(started['run'],)).fetchone()
            restored,_=await tower.replay_worker(row)
            try:
                resumed_state=await restored.call({'op':'state'})
                continuation={'t':'in','at':resumed_state['ticks'],'runs':[0,0,30],'from':resumed_state['checks'],'checks':[]}
                claim=(await restored.call(continuation|{'op':'in'}))['claim']
                continuation['checks']=(await restored.call({'op':'restore'}))['checks'][resumed_state['checks']:]
            finally:await restored.close()
            await conn.send_json(continuation);await conn.send_json({'t':'ping'});self.assertEqual(await conn.receive_json(timeout=15),{'t':'pong'})
            await conn.send_json({'t':'suspend' if resuspend else 'end','claim':claim});saved=await conn.receive_json(timeout=15);self.assertEqual(saved['t'],'saved');await conn.close()
            after=self.api('save');self.assertEqual(after['rev'],before['rev']+1)
            if positive:
                prior=json.loads(before['doc']['characters.v1'])[0]['endless']['earned']
                final=json.loads(after['doc']['characters.v1'])[0]['endless']['earned']
                self.assertEqual(final-prior,1)
            conn=await socket();await conn.send_json({'t':'resume','token':self.token,'run':started['run']})
            self.assertEqual(await conn.receive_json(timeout=15),saved);await conn.close()
            self.assertEqual(self.api('save')['rev'],after['rev'])
        finally:
            if mirror:await mirror.close()
            await client.close()

if __name__=='__main__':unittest.main(verbosity=2)

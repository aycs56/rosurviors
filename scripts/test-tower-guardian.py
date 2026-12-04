"""Tower persistence/API regressions on owned QA accounts only."""
import copy
import asyncio
import json
import os
from pathlib import Path
import runpy
import secrets
import sys
import unittest
from unittest.mock import patch
from aiohttp import web
from aiohttp.test_utils import TestClient,TestServer
from psycopg.types.json import Jsonb

ROOT=Path(__file__).resolve().parents[1]
sys.path[:0]=[str(ROOT),str(ROOT/'scripts')]
Fixture=runpy.run_path(str(ROOT/'scripts/test-admin-integration.py'))['IntegrationFixture']

class GuardianTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        os.environ['QA_DATABASE_URL']=(ROOT/'var/qa-postgres/dsn').read_text().strip()
        cls.fx=Fixture();cls.fx.start();cls.addClassCleanup(cls.fx.close)
        cls.docs=json.loads((ROOT/'var/tower-guardian-test/docs.json').read_text())
        with cls.fx.connect() as con:con.execute((ROOT/'standalone-schema.sql').read_text('utf8'))
    def setUp(self):
        self.aid=self.fx.ids[0];self.token=self.fx.tokens[0];self.doc=copy.deepcopy(self.docs['sage:1']);self.cid=json.loads(self.doc['characters.v1'])[0]['id']
        with self.fx.connect() as con:
            for table in ('tower_runs','writes','services'):con.execute(f'DELETE FROM localro.{table} WHERE account=%s',(self.aid,))
            con.execute('UPDATE localro.accounts SET doc=%s,rev=1 WHERE id=%s',(Jsonb(self.doc),self.aid))
    def api(self,path,body=None):return self.fx.backend.dispatch('GET' if body is None else 'PUT' if path=='save' else 'POST',path,body or {},self.token)
    def info(self):return self.api('endless',{'char':self.cid})
    def test_info_synchronizes_document_and_revision(self):
        info=self.info();self.assertEqual(info['doc'],self.doc);self.assertEqual(info['rev'],1);self.assertEqual(info['bestScore'],0);self.assertEqual(info['floors']['next'],1)
    def test_normal_save_cannot_change_tower_points(self):
        doc=copy.deepcopy(self.doc);c=json.loads(doc['characters.v1'])[0];c['endless']['earned']=999;doc['characters.v1']=json.dumps([c])
        with self.assertRaises(self.fx.backend.Reject):self.api('save',{'rev':1,'wid':secrets.token_hex(12),'doc':doc})
    def test_new_character_cannot_create_tower_points(self):
        doc=copy.deepcopy(self.doc);chars=json.loads(doc['characters.v1']);c=json.loads(self.docs['mage']['characters.v1'])[0];c['id']='forged-new-character';c['slot']=1;c['endless']['earned']=999;chars.append(c);doc['characters.v1']=json.dumps(chars)
        with self.assertRaises(self.fx.backend.Reject):self.api('save',{'rev':1,'wid':secrets.token_hex(12),'doc':doc})
    def test_floor_reset_is_free_and_preserves_upgrades(self):
        doc=copy.deepcopy(self.doc);c=json.loads(doc['characters.v1'])[0];c['endless'].update(earned=100,spent=1,ups={'hp':1},best=10);doc['characters.v1']=json.dumps([c])
        with self.fx.connect() as con:con.execute('UPDATE localro.accounts SET doc=%s WHERE id=%s',(Jsonb(doc),self.aid))
        body={'char':self.cid,'wid':secrets.token_hex(12)};reply=self.api('endless/floors/reset',body)
        self.assertEqual(reply['floors']['next'],1);self.assertEqual(reply['doc'],doc);self.assertEqual(self.api('endless/floors/reset',body),reply)
    def test_skills_saved_once_and_following_autosave_preserves_them(self):
        body={'char':self.cid,'skills':['earth_spike'],'wid':secrets.token_hex(12)}
        reply=self.api('endless/skills',body);self.assertEqual(reply['progress']['skills'],['earth_spike'])
        self.assertEqual(self.api('endless/skills',body),reply)
        doc=copy.deepcopy(reply['doc']);c=json.loads(doc['characters.v1'])[0];c['name']='Sage QA';doc['characters.v1']=json.dumps([c])
        self.api('save',{'rev':reply['rev'],'doc':doc,'wid':secrets.token_hex(12)})
        self.assertEqual(self.info()['progress']['skills'],['earth_spike'])
    def test_upgrades_and_paid_reset_keep_earned_points_and_skills(self):
        doc=copy.deepcopy(self.doc);c=json.loads(doc['characters.v1'])[0];c['endless'].update(earned=100,skills=['earth_spike'],best=10);doc['characters.v1']=json.dumps([c])
        with self.fx.connect() as con:con.execute('UPDATE localro.accounts SET doc=%s WHERE id=%s',(Jsonb(doc),self.aid))
        body={'char':self.cid,'id':'hp','wid':secrets.token_hex(12)};up=self.api('endless/upgrade',body)
        self.assertEqual(up['progress']['ups']['hp'],1);self.assertGreater(up['progress']['spent'],0);self.assertEqual(self.api('endless/upgrade',body),up)
        reset=self.api('op',{'op':'towerReset','char':self.cid,'wid':secrets.token_hex(12)})
        self.assertEqual(reset['progress']['earned'],100);self.assertEqual(reset['progress']['best'],10);self.assertEqual(reset['progress']['skills'],['earth_spike']);self.assertEqual(reset['progress']['ups'],{})
        self.assertEqual(json.loads(reset['doc']['account.v1'])['kafra'],json.loads(doc['account.v1'])['kafra']-500)
    def test_ladder_month_and_best_score(self):
        with self.fx.connect() as con:
            for score,wave in [(12,1),(45,2),(30,3)]:
                con.execute('INSERT INTO localro.tower_runs(id,account,character_id,seed,wave,initial,status) VALUES(%s,%s,%s,1,1,%s,%s)',(secrets.token_hex(16),self.aid,self.cid,Jsonb(self.doc),Jsonb({'status':'pending','score':score,'bestWave':wave,'cleared':wave,'points':wave})))
        ladder=self.api('ladder',{'season':'current','job':'sage'});self.assertRegex(ladder['season'],r'^\d{4}-\d{2}$')
        self.assertEqual(ladder['me'][0]['score'],45);self.assertEqual(ladder['me'][0]['wave'],2);self.assertTrue(ladder['me'][0]['mine'])
        self.assertEqual(self.info()['bestScore'],45)
        self.assertEqual(self.api('ladder',{'season':'all','job':'knight'})['me'],[])
        with self.fx.connect() as con:
            con.execute("INSERT INTO localro.tower_runs(id,account,character_id,seed,wave,initial,status,created_at) VALUES(%s,%s,%s,1,1,%s,%s,date_trunc('month',now())-interval '1 day')",(secrets.token_hex(16),self.aid,self.cid,Jsonb(self.doc),Jsonb({'status':'verified','score':99,'bestWave':9,'cleared':9,'points':9})))
            con.execute('INSERT INTO localro.tower_runs(id,account,character_id,seed,wave,initial,status,config) VALUES(%s,%s,%s,1,1,%s,%s,%s)',(secrets.token_hex(16),self.aid,self.cid,Jsonb(self.doc),Jsonb({'status':'verified','score':1000,'bestWave':10,'cleared':10,'points':10}),Jsonb({'mode':'floors'})))
        self.assertEqual(self.api('ladder',{'season':'current','job':'sage'})['me'][0]['score'],45)
        self.assertEqual(self.api('ladder',{'season':'all','job':'sage'})['me'][0]['score'],99)
        self.assertEqual(self.info()['bestScore'],99)

    def test_real_worker_200_seconds_and_verified_receipt(self):asyncio.run(self.journey())
    def test_real_floor_build_resume_reset_and_no_duplicate_points(self):asyncio.run(self.journey(floors=True))
    def test_disconnect_restores_verified_hashes_and_settles_once(self):asyncio.run(self.journey(reconnect=True))
    async def journey(self,floors=False,reconnect=False):
        import tower
        from access_web import AccessGate
        replay=json.loads((ROOT/'var/tower-guardian-test'/('floors-replay.json' if floors else 'sage-replay.json')).read_text())
        with self.fx.connect() as con:con.execute('UPDATE localro.accounts SET doc=%s WHERE id=%s',(Jsonb(replay['doc']),self.aid))
        app=web.Application();gate=AccessGate(self.fx.connect,'https://qa.example.test');gate.install(app)
        async def socket_handler(request):return await tower.websocket(request,self.fx.connect,self.fx.backend.authenticate,self.fx.backend.Reject)
        app.router.add_get('/ws',socket_handler)
        client=TestClient(TestServer(app));await client.start_server();headers={'Origin':str(client.make_url('/')).rstrip('/')}
        player=self.fx.players[0]
        await client.post('/access/login',json={'username':player['name'],'password':player['password']},headers=headers)
        async def socket():return await client.ws_connect('/ws',headers=headers)
        try:
            conn=await socket()
            with patch.object(tower.secrets,'randbelow',return_value=replay['seed']-1):
                await conn.send_json({'t':'start','token':self.token,'charId':self.cid,'wave':1,'towerRules':1,'secondAffixRules':1,**({'mode':'floors'} if floors else {})})
                started=await conn.receive_json(timeout=15)
            self.assertEqual(started['t'],'started');self.assertEqual(bool(started['preset']),floors)
            await conn.send_json(replay['packet']|{'t':'in'});await conn.send_json({'t':'ping'})
            self.assertEqual(await conn.receive_json(timeout=15),{'t':'pong'})
            if reconnect:
                await conn.close();conn=await socket();await conn.send_json({'t':'resume','token':self.token,'run':started['run'],'towerRules':1,'secondAffixRules':1})
                resumed=await conn.receive_json(timeout=15);self.assertEqual(resumed['t'],'resumed');self.assertEqual(resumed['checks'],len(replay['packet']['checks']))
            before=self.api('save')
            await conn.send_json({'t':'suspend' if floors else 'end','claim':replay['claim']})
            receipt=await conn.receive_json(timeout=15);self.assertEqual(receipt,{'t':'saved','status':'verified'});await conn.close()
            info=self.info();earned=json.loads(before['doc']['characters.v1'])[0]['endless']['earned']
            self.assertEqual(info['progress']['earned'],earned+replay['claim']['points']);self.assertEqual(info['rev'],before['rev']+1)
            self.assertEqual(info['bestScore'],0 if floors else replay['claim']['score'])
            conn=await socket();await conn.send_json({'t':'resume','token':self.token,'run':started['run'],'towerRules':1,'secondAffixRules':1})
            self.assertEqual(await conn.receive_json(timeout=15),receipt);await conn.close();self.assertEqual(self.info()['rev'],info['rev'])
            if floors:
                self.assertEqual(info['floors']['next'],4);self.assertEqual(info['floors']['cards'],3)
                conn=await socket();await conn.send_json({'t':'start','token':self.token,'charId':self.cid,'wave':1,'mode':'floors','towerRules':1,'secondAffixRules':1})
                next_run=await conn.receive_json(timeout=15);self.assertEqual(next_run['wave'],4);self.assertEqual(len(next_run['preset']['cards']),3);self.assertNotIn('rechoose',next_run['preset']);await conn.close()
                conn=await socket();await conn.send_json({'t':'start','token':self.token,'charId':self.cid,'wave':1,'mode':'floors','rechoose':True,'towerRules':1,'secondAffixRules':1})
                chosen=await conn.receive_json(timeout=15);self.assertEqual(chosen['wave'],4);self.assertEqual(chosen['preset'],{'rechoose':True});await conn.close()
                reset=self.api('endless/floors/reset',{'char':self.cid,'wid':secrets.token_hex(12)})
                self.assertEqual(reset['floors']['next'],1);self.assertEqual(reset['doc'],info['doc'])
        finally:await client.close()

if __name__=='__main__':unittest.main(verbosity=2)

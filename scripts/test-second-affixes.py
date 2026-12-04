"""Owned QA accounts only: mail -> equip/save, new runs, real tower sockets."""
import asyncio
import copy
import json
import os
from pathlib import Path
import runpy
import secrets
import unittest
from aiohttp import web
from aiohttp.test_utils import TestClient,TestServer
from psycopg.types.json import Jsonb

ROOT=Path(__file__).resolve().parents[1]
os.environ['QA_DATABASE_URL']=(ROOT/'var/qa-postgres/dsn').read_text().strip()
Base=runpy.run_path(str(ROOT/'scripts/test-mail-service.py'))['MailTests']


class SecondAffixTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        Base.setUpClass.__func__(cls)
        cls.docs=json.loads((ROOT/'var/second-affix-test/docs.json').read_text('utf8'))
        cls.rows=json.loads((ROOT/'var/second-affix-test/rules.json').read_text('utf8'))['rows']
    setUp=Base.setUp
    api=Base.api
    send=Base.send
    draft=Base.draft

    def cleanup(self):
        with self.connect() as con:
            if getattr(self,'entry',None):con.execute('DELETE FROM local_access.accounts WHERE name=%s',(self.entry,))
            con.execute('DELETE FROM localro.tower_runs WHERE account=ANY(%s)',(self.ids,))
            con.execute('DELETE FROM localro.runs WHERE account=ANY(%s)',(self.ids,))
        Base.cleanup(self)

    def seed(self,job):
        doc=copy.deepcopy(self.docs[job])
        with self.connect() as con:con.execute('UPDATE localro.accounts SET doc=%s,rev=rev+1 WHERE id=%s',(Jsonb(doc),self.ids[0]))
        return doc

    def save(self,doc):
        old=self.api('save')
        return self.backend.dispatch('PUT','save',{'doc':doc,'rev':old['rev'],'wid':secrets.token_hex(12)},self.tokens[0])

    def test_fourteen_jobs_claim_equip_reload_and_start(self):
        results=[]
        for row in self.rows:
            job=row['job'];skill=row['own'][0];self.seed(job)
            preview,receipt=self.send(self.draft(entries=[{'key':'gear:2306','count':1,'quality':4,'refine':10,'affixes':['str','int','cd','hp','skill:'+skill]}]))
            snapshot=preview['attach']['gear'][0];self.assertEqual(snapshot['affixes'][-1]['skill'],skill)
            mail=next(m for m in self.api('mail')['mail'] if m['attach']==preview['attach'])
            self.api('op',{'op':'mail','id':mail['id'],'wid':secrets.token_hex(12)})
            doc=self.api('save')['doc'];account=json.loads(doc['account.v1']);gear=next(g for g in account['inventory'] if g.get('refine')==10)
            self.assertEqual(gear['affixes'],snapshot['affixes'])
            chars=json.loads(doc['characters.v1']);chars[0]['equipped']['armor']=gear['uid'];doc['characters.v1']=json.dumps(chars)
            self.save(doc);saved=self.api('save')['doc'];self.assertEqual(json.loads(saved['characters.v1'])[0]['equipped']['armor'],gear['uid'])
            before=copy.deepcopy(saved);self.api('op',{'op':'mail','id':mail['id'],'wid':secrets.token_hex(12)});self.assertEqual(self.api('save')['doc'],before)
            run=self.api('run',{'stage':'prontera','char':chars[0]['id'],'key':secrets.token_hex(12),'sl':True})
            self.assertEqual(run['probabilities']['secondAffixRules'],1)
            # The real save validator also accepts removing and re-equipping it.
            chars=json.loads(saved['characters.v1']);chars[0]['equipped'].pop('armor');saved['characters.v1']=json.dumps(chars);self.save(saved)
            chars[0]['equipped']['armor']=gear['uid'];saved['characters.v1']=json.dumps(chars);self.save(saved)
            results.append({'job':job,'skill':skill,'value':gear['affixes'][-1]['value'],'claimed':True,'saved':True,'deduplicated':True,'newRun':True})
        (ROOT/'var/second-affix-test/persistence.json').write_text(json.dumps(results,indent=2),'utf8')

    def test_tower_old_new_start_replay_and_resume_capability(self):
        asyncio.run(self.tower_journey())

    async def tower_journey(self):
        import tower
        from access_web import AccessGate
        doc=self.seed('knight');char=json.loads(doc['characters.v1'])[0]
        char['mvpsDefeated']=list(self.backend.RULES['monsters']);doc['characters.v1']=json.dumps([char])
        with self.connect() as con:con.execute('UPDATE localro.accounts SET doc=%s WHERE id=%s',(Jsonb(doc),self.ids[0]))
        app=web.Application()
        gate=AccessGate(self.connect,'https://qa.example.test');gate.install(app)
        self.entry='qaaffix'+secrets.token_hex(6);password=secrets.token_urlsafe(24);gate.store.create(self.entry,password)
        async def ws(request):return await tower.websocket(request,self.connect,self.backend.authenticate,self.backend.Reject)
        app.router.add_get('/ws',ws)
        client=TestClient(TestServer(app));await client.start_server();results=[]
        headers={'Origin':str(client.make_url('/')).rstrip('/')}
        await client.post('/access/login',json={'username':self.entry,'password':password},headers=headers)
        async def socket():return await client.ws_connect('/ws',headers=headers)
        try:
            for capable in [False,True]:
                conn=await socket();hello={'t':'start','token':self.tokens[0],'charId':char['id'],'wave':1,**({'secondAffixRules':1} if capable else {})}
                await conn.send_json(hello);start=await conn.receive_json(timeout=20);self.assertEqual(start['t'],'started',start)
                self.assertEqual(start['probabilities'].get('secondAffixRules'),1 if capable else None)
                worker=await tower.Worker.start()
                try:
                    await worker.call({'op':'start','doc':doc,'char':char['id'],'seed':start['seed'],'wave':1,'probabilities':start['probabilities']})
                    packet={'op':'in','at':0,'runs':[0,0,600],'from':0,'checks':[],'picks':[]};await worker.call(packet);state=await worker.call({'op':'state'});replay=await worker.call({'op':'restore'})
                    await conn.send_json({**packet,'t':'in','checks':replay['checks']});await conn.send_json({'t':'ping'});self.assertEqual(await conn.receive_json(timeout=20),{'t':'pong'})
                finally:await worker.close()
                await conn.close()
                if capable:
                    with self.connect() as con:before=con.execute('SELECT epoch FROM localro.tower_runs WHERE id=%s',(start['run'],)).fetchone()['epoch']
                    old=await socket();await old.send_json({'t':'resume','token':self.tokens[0],'run':start['run']});rejected=await old.receive_json(timeout=20);self.assertEqual(rejected,{'t':'error','why':'version'});await old.close()
                    with self.connect() as con:self.assertEqual(con.execute('SELECT epoch FROM localro.tower_runs WHERE id=%s',(start['run'],)).fetchone()['epoch'],before)
                resumed=await socket();await resumed.send_json({'t':'resume','token':self.tokens[0],'run':start['run'],'secondAffixRules':1});reply=await resumed.receive_json(timeout=20);self.assertEqual(reply['t'],'resumed',reply);self.assertEqual(reply['probabilities'],start['probabilities']);await resumed.close()
                results.append({'capable':capable,'marker':start['probabilities'].get('secondAffixRules'),'ticks':state['ticks'],'checks':state['checks'],'resumed':True})
        finally:await client.close()
        (ROOT/'var/second-affix-test/tower.json').write_text(json.dumps(results,indent=2),'utf8')

if __name__=='__main__':unittest.main(verbosity=2)

"""Pet accessory purchases through the real save transaction, owned QA rows only."""
import copy
import importlib.util
import json
import os
from pathlib import Path
import secrets
import unittest
from psycopg.types.json import Jsonb

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('fixture', ROOT/'scripts/test-social-presets.py')
fixture = importlib.util.module_from_spec(spec)
spec.loader.exec_module(fixture)
Base = fixture.SocialPresets


@unittest.skipUnless(os.environ.get('QA_DATABASE_URL'), 'isolated QA PostgreSQL required')
class PetAccessorySave(unittest.IsolatedAsyncioTestCase):
    asyncSetUp = Base.asyncSetUp
    cleanup = Base.cleanup
    make_user = Base.make_user
    api = Base.api

    def seed(self, balance=1000, intimacy=1000):
        doc = copy.deepcopy(self.doc)
        account = json.loads(doc['account.v1'])
        account['kafra'] = balance
        doc['account.v1'] = json.dumps(account)
        doc['pets.v1'] = json.dumps({'pets':{p:{'intimacy':intimacy,'at':1} for p in ('rocker','bon_gun')}})
        with self.backend.connect() as con:
            return con.execute('UPDATE localro.accounts SET doc=%s,rev=rev+1 WHERE id=%s RETURNING rev,doc',
                               (Jsonb(doc), self.users[0]['id'])).fetchone()

    def purchase(self, current, pets=('rocker',), debit=None):
        body = {'rev':current['rev'], 'doc':copy.deepcopy(current['doc']), 'wid':secrets.token_hex(12)}
        state=json.loads(body['doc']['pets.v1'])
        for pet in pets:state['pets'].setdefault(pet,{'intimacy':1000})['acc']=True
        account=json.loads(body['doc']['account.v1'])
        account['kafra']-=200*len(pets) if debit is None else debit
        body['doc']['pets.v1']=json.dumps(state)
        body['doc']['account.v1']=json.dumps(account)
        return body

    async def save(self, body):
        response=await self.client.put('/api/save',json=body,headers={'Origin':self.origin,'x-session':self.users[0]['token']})
        return response.status,await response.json()

    async def test_single_two_queued_purchases_and_receipt_retry(self):
        for pets in (('rocker',),('rocker','bon_gun')):
            with self.subTest(pets=pets):
                current=self.seed();body=self.purchase(current,pets)
                status,result=await self.save(body)
                self.assertEqual(status,200,result)
                self.assertEqual(await self.save(body),(status,result))
                changed=copy.deepcopy(body);changed['doc']['stages-seen.v1.qa']='[]'
                self.assertEqual(await self.save(changed),(409,{'error':'intent'}))
                _,saved=await self.api('save')
                self.assertEqual(saved['rev'],current['rev']+1)
                self.assertEqual(json.loads(saved['doc']['account.v1'])['kafra'],1000-200*len(pets))
                self.assertTrue(all(json.loads(saved['doc']['pets.v1'])['pets'][p]['acc'] for p in pets))
                status,result=await self.save({'rev':saved['rev'],'doc':saved['doc'],'wid':secrets.token_hex(12)})
                self.assertEqual(status,200,result)

    async def test_invalid_purchase_rolls_back_without_weakening_authority(self):
        cases=['free','overcharge','credit','insufficient','low_intimacy','unowned','unsupported','boolean_balance','string_flag','remove_pet','remove_accessory','fake_intimacy','missing_pets','array_pets','array_entry']
        for case in cases:
            with self.subTest(case=case):
                current=self.seed(balance=100 if case=='insufficient' else 1000,intimacy=0 if case in ('low_intimacy','fake_intimacy') else 1000)
                body=self.purchase(current)
                account=json.loads(body['doc']['account.v1']);pets=json.loads(body['doc']['pets.v1'])
                if case in ('free','overcharge','credit'):account['kafra']={'free':1000,'overcharge':799,'credit':1200}[case]
                if case=='boolean_balance':account['kafra']=True
                if case=='string_flag':pets['pets']['rocker']['acc']='true'
                if case=='fake_intimacy':pets['pets']['rocker']['intimacy']=1000
                if case in ('unowned','unsupported'):
                    pets['pets'].pop('rocker');pets['pets']['poring' if case=='unowned' else 'unknown']={'intimacy':1000,'acc':True}
                if case in ('remove_pet','remove_accessory'):
                    old=json.loads(current['doc']['pets.v1']);old['pets']['rocker']['acc']=True
                    current['doc']['pets.v1']=json.dumps(old)
                    with self.backend.connect() as con:con.execute('UPDATE localro.accounts SET doc=%s WHERE id=%s',(Jsonb(current['doc']),self.users[0]['id']))
                    account['kafra']=1000
                    if case=='remove_pet':pets['pets'].pop('rocker')
                    else:pets['pets']['rocker'].pop('acc')
                if case=='array_pets':pets={'pets':[]}
                if case=='array_entry':pets['pets']['rocker']=[]
                body['doc']['account.v1']=json.dumps(account);body['doc']['pets.v1']=json.dumps(pets)
                if case=='missing_pets':body['doc'].pop('pets.v1')
                status,result=await self.save(body)
                self.assertEqual((status,result.get('error')),(403,'authority'))
                _,saved=await self.api('save');self.assertEqual(saved['rev'],current['rev']);self.assertEqual(saved['doc'],current['doc'])

    async def test_saved_new_eligibility_then_purchase_and_stale_revision(self):
        current=self.seed(intimacy=0)
        pets=json.loads(current['doc']['pets.v1']);pets['pets']['rocker']['intimacy']=1000
        current['doc']['pets.v1']=json.dumps(pets)
        status,result=await self.save({**current,'wid':secrets.token_hex(12)})
        self.assertEqual(status,200,result)
        _,saved=await self.api('save');body=self.purchase(saved)
        self.assertEqual((await self.save(body))[0],200)
        body['wid']=secrets.token_hex(12)
        self.assertEqual((await self.save(body))[0],409)

    async def test_original_intimacy_threshold(self):
        for intimacy,status in ((749,403),(750,200)):
            with self.subTest(intimacy=intimacy):
                current=self.seed(intimacy=intimacy)
                self.assertEqual((await self.save(self.purchase(current)))[0],status)


del Base  # Do not let unittest rediscover the imported fixture's whole suite.
if __name__=='__main__':unittest.main(verbosity=2)

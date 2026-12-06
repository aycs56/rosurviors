"""Real QA PostgreSQL/HTTP/WS contracts for incense and cooperative rewards."""
import asyncio
import importlib.util
import json
import os
from pathlib import Path
import secrets
import sys
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from psycopg.types.json import Jsonb

spec = importlib.util.spec_from_file_location('party_fixture', ROOT/'scripts/test-probability-social.py')
fixture = importlib.util.module_from_spec(spec)
spec.loader.exec_module(fixture)


@unittest.skipUnless(os.environ.get('QA_DATABASE_URL'), 'isolated PostgreSQL not configured')
class PartyLoot(fixture.ProbabilitySocial):
    # Reuse setup only; the probability suite remains a separately run regression.
    async def start_loot_party(self, stage='prontera'):
        a, b, _, _ = await self.group()
        await a.send_json({'t':'partyGo','trip':{'stage':stage,'diff':{}}})
        await self.message(b, 'partyCheck')
        await b.send_json({'t':'partyReady','ok':True})
        first = (await self.message(a, 'partyStart'))['trip']
        self.assertEqual(first, (await self.message(b, 'partyStart'))['trip'])
        self.assertEqual(first.get('gk'), first['probabilityGroup'])
        runs=[]
        for user in range(2):
            body=self.run_body(user,first,stage=stage,sl=True,party=first['gk'])
            status,reply=await self.api('run',body,user)
            self.assertEqual(status,200,reply)
            runs.append((body,reply))
        return first,runs

    def incense(self, user, count=2):
        with self.backend.connect() as con:
            row=con.execute('SELECT doc FROM localro.accounts WHERE id=%s',(self.users[user]['id'],)).fetchone()
            doc=row['doc'];account=json.loads(doc['account.v1'])
            account.setdefault('materials',{})['7555']=count
            doc['account.v1']=json.dumps(account)
            con.execute('UPDATE localro.accounts SET doc=%s WHERE id=%s',(Jsonb(doc),self.users[user]['id']))

    async def test_incense_consumed_once_and_guarantees_rare(self):
        self.incense(0)
        body=self.run_body(0,stage='louyang',inc=True,sl=True)
        status,reply=await self.api('run',body)
        self.assertEqual(status,200,reply)
        self.assertEqual(reply.get('used'),1)
        self.assertEqual(reply['inc'],1)
        self.assertEqual(json.loads(reply['doc']['account.v1'])['materials']['7555'],1)
        status,retry=await self.api('run',body)
        self.assertEqual(status,200,retry)
        self.assertEqual((retry['run'],retry['used'],retry['rev']),(reply['run'],1,reply['rev']))
        with patch('secrets.randbelow',return_value=999999):
            self.assertEqual((await self.api('rare',{'run':reply['run']}))[1],{'rare':True})
        self.assertEqual((await self.api('run',self.run_body(0,inc=True)))[1]['used'],0)

    async def test_shared_pool_need_claim_and_retry(self):
        trip,runs=await self.start_loot_party()
        body={'op':'gloot','key':runs[0][0]['key'],'secs':1,'kills':{'poring':1},'disc':0,'dr':{'poring':[1,0]}}
        status,reply=await self.api('op',body)
        self.assertEqual(status,200,reply)
        self.assertFalse(reply['view']['ready'])
        status,reply=await self.api('op',body|{'key':runs[1][0]['key'],'dr':{}},1)
        self.assertEqual(status,200,reply)
        view=reply['view'];self.assertTrue(view['ready']);self.assertEqual(len(view['drops']),1)
        for user,choice in [(0,'greed'),(1,'pass')]:
            status,reply=await self.api('op',{'op':'gpick','gk':trip['gk'],'picks':{'0':choice}},user)
            self.assertEqual(status,200,reply)
        status,award=await self.api('op',{'op':'gclaim','gk':trip['gk']})
        self.assertEqual(status,200,award);self.assertEqual(len(award['granted']['gear']),1)
        retry=(await self.api('op',{'op':'gclaim','gk':trip['gk']}))[1]
        self.assertEqual(retry['granted'],award['granted']);self.assertEqual(retry['rev'],award['rev'])

    def expire(self, key, *, idle=False):
        with self.backend.connect() as con:
            if idle:
                con.execute("UPDATE localro.runs SET reward_state=jsonb_set(reward_state,'{seen}','0') WHERE probability_group=%s",(key,))
            else:
                con.execute("UPDATE localro.probability_groups SET loot_state=jsonb_set(loot_state,'{deadline}','0') WHERE id=%s",(key,))

    async def submit(self, runs, user, *, kills=None, dr=None, final=True):
        body={'key':runs[user][0]['key'],'secs':1,'kills':kills or {'poring':3},'disc':0,'dr':dr or {}}
        op=body|{'op':'gloot'} if final else {'op':'tick','rk':body}
        status,reply=await self.api('op',op,user)
        self.assertEqual(status,200,reply)
        return reply

    async def test_need_limit_immutable_picks_and_concurrent_claim(self):
        trip,runs=await self.start_loot_party()
        await self.submit(runs,0,dr={'poring':[0,3]})
        view=(await self.submit(runs,1))['view']
        self.assertEqual(len(view['drops']),3);self.assertTrue(all(d['need'] for d in view['drops']))
        body={'op':'gpick','gk':trip['gk'],'picks':{'0':'need','1':'need','2':'need'}}
        self.assertEqual((await self.api('op',body))[0],403)
        body['picks']={'0':'need','1':'need','2':'pass'}
        self.assertEqual((await self.api('op',body))[0],200)
        self.assertEqual((await self.api('op',body))[0],200)
        self.assertEqual((await self.api('op',body|{'picks':{'0':'greed'}}))[0],409)
        await self.api('op',body|{'picks':{'0':'greed','1':'greed','2':'pass'}},1)
        responses=await asyncio.gather(*(self.api('op',{'op':'gclaim','gk':trip['gk']},i) for i in range(2)))
        self.assertTrue(all(s==200 for s,_ in responses),responses)
        self.assertEqual(len(responses[0][1]['granted']['cards']),2)
        self.assertEqual(responses[1][1]['granted']['cards'],[])
        self.assertEqual(responses[0][1]['view']['result'][2]['win'],-1)

    async def test_host_handoff_checkpoints_and_offline_pending(self):
        trip,runs=await self.start_loot_party()
        await self.submit(runs,0,dr={'poring':[1,0]},final=False)
        await self.submit(runs,0,dr={'poring':[1,0]},final=False) # same cumulative checkpoint
        await self.submit(runs,1,dr={'poring':[1,0]}) # separate host interval
        self.assertFalse((await self.api('op',{'op':'gview','gk':trip['gk']}))[1]['view']['ready'])
        self.expire(trip['gk'],idle=True)
        view=(await self.api('op',{'op':'gview','gk':trip['gk']}))[1]['view']
        self.assertEqual(len(view['drops']),2)
        await self.api('op',{'op':'gpick','gk':trip['gk'],'picks':{'0':'pass','1':'pass'}},1)
        # Leaving the party revokes room access, not earned reward eligibility.
        with self.backend.connect() as con:
            con.execute('UPDATE localro.probability_group_members SET revoked=true WHERE group_id=%s AND account=%s',(trip['gk'],self.users[0]['id']))
        self.expire(trip['gk'])
        await self.restart()
        status,reply=await self.api('save')
        self.assertEqual(status,200,reply)
        self.assertEqual(len(reply['pending']),1)
        self.assertEqual(len(reply['pending'][0]['granted']['gear']),2)
        again=(await self.api('save'))[1]
        self.assertEqual(again['pending'],[]);self.assertEqual(again['rev'],reply['rev'])

    async def test_season_offline_balls_and_group_gear_do_not_duplicate(self):
        trip,runs=await self.start_loot_party('louyang')
        kills={'dancing_dragon':1}
        await self.submit(runs,0,kills=kills,dr={'dancing_dragon':[1,0]},final=False)
        personal={'op':'loot','key':runs[1][0]['key'],'secs':1,'kills':kills,'dr':{},'disc':0,'gs':1}
        status,reply=await self.api('op',personal,1)
        self.assertEqual(status,200,reply);self.assertEqual(reply['granted']['gear'],[])
        self.assertEqual(reply['granted']['balls'],[0])
        self.expire(trip['gk'],idle=True)
        view=(await self.api('op',{'op':'gview','gk':trip['gk']}))[1]['view']
        self.assertEqual(len(view['drops']),1)
        await self.api('op',{'op':'gpick','gk':trip['gk'],'picks':{'0':'pass'}},1)
        self.expire(trip['gk'])
        awarded=(await self.api('save'))[1]
        self.assertEqual(awarded['pending'][0]['granted'].get('balls'),[0])
        self.assertEqual(len(awarded['pending'][0]['granted']['gear']),1)
        # Late personal response cannot issue a second ball or a second gear.
        personal['key']=runs[0][0]['key'];personal['dr']={'dancing_dragon':[1,0]}
        status,retry=await self.api('op',personal)
        self.assertEqual(status,200,retry)
        self.assertEqual(retry['rev'],awarded['rev'])

    async def test_group_incense_one_consumer_and_shared_rare(self):
        self.incense(0);self.incense(1)
        a,b,_,_=await self.group()
        await a.send_json({'t':'partyGo','trip':{'stage':'louyang','diff':{}}})
        await self.message(b,'partyCheck');await b.send_json({'t':'partyReady','ok':True})
        trip=(await self.message(a,'partyStart'))['trip'];await self.message(b,'partyStart')
        replies=await asyncio.gather(*(self.api('run',self.run_body(i,trip,stage='louyang',party=trip['gk'],inc=True),i) for i in range(2)))
        self.assertTrue(all(s==200 for s,_ in replies),replies)
        self.assertEqual(sum(r['used'] for _,r in replies),1)
        self.assertEqual(sum(r['inc'] for _,r in replies),3)
        with patch('secrets.randbelow',return_value=999999):
            for i,(_,r) in enumerate(replies):self.assertEqual((await self.api('rare',{'run':r['run']},i))[1],{'rare':True})

    async def test_outsider_and_solo_loot_bypass_rejected(self):
        trip,runs=await self.start_loot_party()
        self.users.append(await self.make_user('Outsider'))
        for op in ('gview','gpick','gclaim'):
            self.assertEqual((await self.api('op',{'op':op,'gk':trip['gk'],'picks':{}},2))[0],403)
        self.assertEqual((await self.api('op',{'op':'loot','key':runs[0][0]['key'],'secs':1,'kills':{'poring':1},'dr':{'poring':[1,0]}}))[0],403)

    async def test_deleted_character_does_not_block_pending_account_rewards(self):
        trip,runs=await self.start_loot_party()
        await self.submit(runs,0,dr={'poring':[1,0]})
        await self.submit(runs,1)
        saved=(await self.api('save'))[1]
        doc=saved['doc'];doc['characters.v1']='[]'
        response=await self.client.put('/api/save',json={'doc':doc,'rev':saved['rev'],'wid':secrets.token_hex(10)},headers={'Origin':self.origin,'x-session':self.users[0]['token']})
        self.assertEqual(response.status,200)
        await self.api('op',{'op':'gpick','gk':trip['gk'],'picks':{'0':'pass'}},1)
        self.expire(trip['gk'])
        status,recovered=await self.api('save')
        self.assertEqual(status,200,recovered)
        self.assertEqual(json.loads(recovered['doc']['characters.v1']),[])
        self.assertEqual(len(recovered['pending'][0]['granted']['gear']),1)

    async def test_late_loading_member_cannot_miss_frozen_pool(self):
        a,b,_,_=await self.group()
        await a.send_json({'t':'partyGo','trip':{'stage':'prontera','diff':{}}})
        await self.message(b,'partyCheck');await b.send_json({'t':'partyReady','ok':True})
        trip=(await self.message(a,'partyStart'))['trip'];await self.message(b,'partyStart')
        first=self.run_body(0,trip,party=trip['gk']);self.assertEqual((await self.api('run',first))[0],200)
        status,reply=await self.api('op',{'op':'gloot','key':first['key'],'secs':0,'kills':{},'dr':{}})
        self.assertEqual(status,200,reply);self.assertFalse(reply['view']['ready'])
        second=self.run_body(1,trip,party=trip['gk']);self.assertEqual((await self.api('run',second,1))[0],200)
        status,reply=await self.api('op',{'op':'gloot','key':second['key'],'secs':1,'kills':{'poring':1},'dr':{'poring':[1,0]}},1)
        self.assertEqual(status,200,reply);self.assertTrue(reply['view']['ready'])
        self.assertEqual(len(reply['view']['members']),2);self.assertEqual(len(reply['view']['drops']),1)

    async def test_predeployment_party_can_still_settle_legacy_solo_receipt(self):
        trip,runs=await self.start_loot_party()
        with self.backend.connect() as con:
            con.execute("UPDATE localro.probability_groups SET loot_state='{}' WHERE id=%s",(trip['gk'],))
            con.execute("UPDATE localro.runs SET reward_state='{}' WHERE probability_group=%s",(trip['gk'],))
        status,reply=await self.api('op',{'op':'loot','key':runs[0][0]['key'],'secs':1,'kills':{'poring':1},'dr':{'poring':[1,0]}})
        self.assertEqual(status,200,reply);self.assertEqual(len(reply['granted']['gear']),1)
        self.assertIsNone((await self.api('op',{'op':'runstate','key':runs[1][0]['key']},1))[1]['gk'])

    async def test_deleted_season_character_can_flush_final_and_receive_balls(self):
        trip,runs=await self.start_loot_party('louyang')
        await self.submit(runs,0,kills={'dancing_dragon':1},final=False)
        saved=(await self.api('save'))[1];doc=saved['doc'];doc['characters.v1']='[]'
        response=await self.client.put('/api/save',json={'doc':doc,'rev':saved['rev'],'wid':secrets.token_hex(10)},headers={'Origin':self.origin,'x-session':self.users[0]['token']})
        self.assertEqual(response.status,200)
        await self.submit(runs,0,kills={'dancing_dragon':1})
        await self.submit(runs,1,kills={'dancing_dragon':1})
        status,recovered=await self.api('save')
        self.assertEqual(status,200,recovered)
        self.assertEqual(json.loads(recovered['doc']['characters.v1']),[])
        self.assertEqual(recovered['pending'][0]['granted']['balls'],[0])

    async def test_starting_new_run_excludes_unfinished_party_allocation(self):
        trip,runs=await self.start_loot_party()
        await self.submit(runs,0,dr={'poring':[1,0]})
        self.assertEqual((await self.api('run',self.run_body(0)))[0],200)
        reply=await self.submit(runs,1,dr={'poring':[1,0]})
        self.assertEqual(len(reply['view']['members']),1)
        self.assertEqual(len(reply['view']['drops']),2,'departed host contributions still belong to the remaining party')
        self.assertEqual((await self.api('op',{'op':'gclaim','gk':trip['gk']}))[0],403)
        self.assertEqual((await self.api('save'))[1]['pending'],[])

    async def test_legacy_rare_receipt_survives_upgrade(self):
        trip,runs=await self.start_loot_party('louyang')
        with self.backend.connect() as con:
            con.execute("UPDATE localro.probability_groups SET loot_state='{}' WHERE id=%s",(trip['gk'],))
            con.execute("UPDATE localro.runs SET reward_state='{}' WHERE probability_group=%s",(trip['gk'],))
            con.execute('INSERT INTO localro.services VALUES(%s,%s,%s)',(self.users[0]['id'],'rare:'+runs[0][1]['run'],Jsonb({'rare':True})))
        with patch('secrets.randbelow',return_value=999999):
            self.assertEqual((await self.api('rare',{'run':runs[0][1]['run']}))[1],{'rare':True})
        status,reply=await self.api('op',{'op':'loot','key':runs[0][0]['key'],'secs':1,'kills':{'dark_snake_lord':1},'dr':{'dark_snake_lord':[1,0]}})
        self.assertEqual(status,200,reply);self.assertEqual(reply['granted']['balls'],[2])

    async def test_new_run_keeps_personal_season_balls_when_group_is_relinquished(self):
        trip,runs=await self.start_loot_party('louyang')
        before=json.loads((await self.api('save'))[1]['doc']['account.v1'])['materials'].get('25761',0)
        await self.submit(runs,0,kills={'dancing_dragon':1},final=False)
        status,new=await self.api('run',self.run_body(0))
        self.assertEqual(status,200,new)
        self.assertEqual(json.loads(new['doc']['account.v1'])['materials'].get('25761',0),before+1)
        status,retry=await self.api('op',{'op':'loot','key':runs[0][0]['key'],'secs':1,'kills':{'dancing_dragon':1},'dr':{}})
        self.assertEqual(status,200,retry);self.assertEqual(retry['rev'],new['rev'])
        self.assertEqual((await self.api('op',{'op':'gclaim','gk':trip['gk']}))[0],403)

    async def test_old_browser_must_reload_before_consuming_incense(self):
        self.incense(0)
        body=self.run_body(0,stage='louyang',inc=True,bv='old-browser')
        status,reply=await self.api('run',body)
        self.assertEqual(status,426,reply)
        self.assertEqual(json.loads((await self.api('save'))[1]['doc']['account.v1'])['materials']['7555'],2)
        status,reply=await self.api('run',body|{'rewardProtocol':1})
        self.assertEqual(status,200,reply);self.assertEqual(reply['used'],1)

    async def test_owned_pet_is_automatic_pass_in_original_vote_view(self):
        trip,runs=await self.start_loot_party()
        await self.submit(runs,0)
        native=self.backend.native;egg=self.backend.RULES['petDrops']['poring']['egg']
        def forced_egg(doc,body,run=None):
            result=native(doc,body,run)
            if body['op']=='groupPool':result['pool']=[{'kind':'egg','ref':egg,'quality':0,'eligible':[1],'need':[1]}]
            return result
        # Force only the rare draw; native eligibility and odds have separate exact-boundary tests.
        with patch.object(self.backend,'native',side_effect=forced_egg):reply=await self.submit(runs,1)
        self.assertEqual(reply['view']['picks']['0']['0'],'pass')
        self.assertEqual((await self.api('op',{'op':'gpick','gk':trip['gk'],'picks':{'0':'greed'}}))[0],409)
        self.assertEqual((await self.api('op',{'op':'gpick','gk':trip['gk'],'picks':{'0':'need'}},1))[0],200)
        status,awarded=await self.api('op',{'op':'gclaim','gk':trip['gk']},1)
        self.assertEqual(status,200,awarded);self.assertEqual(awarded['granted']['eggs'],[egg])
        _,saved=await self.api('save',user=1)
        self.assertIn('poring',json.loads(saved['doc']['pets.v1'])['pets'])
        status,retry=await self.api('op',{'op':'gclaim','gk':trip['gk']},1)
        self.assertEqual(status,200);self.assertEqual(retry['granted'],awarded['granted'])
        self.assertEqual(retry['doc']['pets.v1'],saved['doc']['pets.v1'])

    async def egg_persistence(self,winner,pending=False,owned_later=False):
        for user in self.users:
            with self.backend.connect() as con:
                row=con.execute('SELECT doc FROM localro.accounts WHERE id=%s',(user['id'],)).fetchone()
                doc=row['doc'];doc['pets.v1']=json.dumps({'pets':{}})
                con.execute('UPDATE localro.accounts SET doc=%s WHERE id=%s',(Jsonb(doc),user['id']))
        trip,runs=await self.start_loot_party()
        native=self.backend.native;egg=self.backend.RULES['petDrops']['poring']['egg']
        await self.submit(runs,0)
        def forced_egg(doc,body,run=None):
            result=native(doc,body,run)
            if body['op']=='groupPool':result['pool']=[{'kind':'egg','ref':egg,'quality':0,'eligible':[0,1],'need':[0,1]}]
            return result
        with patch.object(self.backend,'native',side_effect=forced_egg):await self.submit(runs,1)
        for user in (0,1):
            status,reply=await self.api('op',{'op':'gpick','gk':trip['gk'],'picks':{'0':'need' if user==winner else 'pass'}},user)
            self.assertEqual(status,200,reply)
        if owned_later:
            with self.backend.connect() as con:
                doc=con.execute('SELECT doc FROM localro.accounts WHERE id=%s',(self.users[winner]['id'],)).fetchone()['doc']
                doc['pets.v1']=json.dumps({'pets':{'poring':{'intimacy':1000,'at':1,'acc':True}}})
                con.execute('UPDATE localro.accounts SET doc=%s,rev=rev+1 WHERE id=%s',(Jsonb(doc),self.users[winner]['id']))
        if pending:
            status,first=await self.api('save',user=winner)
            self.assertEqual(status,200);self.assertTrue(first['pending'])
        else:
            status,first=await self.api('op',{'op':'gclaim','gk':trip['gk']},winner)
            self.assertEqual(status,200)
        first_pets=first['doc']['pets.v1'];first_rev=first['rev']
        # Discarding the first response models the committed side of a lost reply.
        for _ in range(2):
            status,retry=await self.api('op',{'op':'gclaim','gk':trip['gk']},winner)
            self.assertEqual(status,200);self.assertEqual(retry['doc']['pets.v1'],first_pets);self.assertEqual(retry['rev'],first_rev)
        _,reload=await self.api('save',user=winner)
        _,other=await self.api('save',user=1-winner)
        self.assertIn('poring',json.loads(reload['doc']['pets.v1'])['pets'])
        self.assertNotIn('poring',json.loads(other['doc']['pets.v1'])['pets'])
        self.assertFalse(reload['pending'])
        if owned_later:self.assertEqual(json.loads(reload['doc']['pets.v1'])['pets']['poring'],{'intimacy':1000,'at':1,'acc':True})

    async def test_leader_egg_persists_once_after_lost_claim_reply(self):
        await self.egg_persistence(0)

    async def test_member_egg_pending_delivery_survives_reload(self):
        await self.egg_persistence(1,pending=True)

    async def test_egg_obtained_after_departure_keeps_accessory_and_intimacy(self):
        await self.egg_persistence(1,owned_later=True)


# Inherited cases run in their own suite, not twice under this class.
for name in dir(fixture.ProbabilitySocial):
    if name.startswith('test_') and name not in PartyLoot.__dict__:
        setattr(PartyLoot,name,None)

if __name__=='__main__':unittest.main()

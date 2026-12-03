"""Mail delivery/claim integrity on the explicitly isolated QA PostgreSQL only."""
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
import os
from pathlib import Path
import secrets
import sys
import unittest

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))


@unittest.skipUnless(os.environ.get('QA_DATABASE_URL'),'isolated QA database required')
class MailTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        import psycopg
        from psycopg.rows import dict_row
        cls.connect=staticmethod(lambda:psycopg.connect(os.environ['QA_DATABASE_URL'],row_factory=dict_row))
        with cls.connect() as con:
            actual=con.execute('SELECT current_database() AS db,inet_server_port() AS port').fetchone()
            assert actual=={'db':'coffee_access_qa','port':55432},'Refusing any non-QA database'
        os.environ['DATABASE_URL']=os.environ['QA_DATABASE_URL']
        os.environ['PATH']=str(ROOT/'var/runtime/node-v24.19.0-win-x64')+os.pathsep+os.environ['PATH']
        import standalone
        cls.backend=standalone;standalone.DSN=os.environ['QA_DATABASE_URL']
        from mail_rewards import MailStore
        cls.store=MailStore(cls.connect)
        cls.store.initialize()

    def setUp(self):
        from psycopg.types.json import Jsonb
        self.ids=[];self.tokens=[];self.batches=[];self.actor={'id':987654321,'name':'qa_mail_admin'}
        with self.connect() as con:
            for suffix in ('alpha','bravo'):
                doc={'account.v1':json.dumps({'inventory':[],'cards':{},'materials':{},'kafra':0,'unlocks':[]})}
                aid=con.execute('INSERT INTO localro.accounts(name,password_hash,doc) VALUES(%s,%s,%s) RETURNING id',('qamail_'+secrets.token_hex(5),self.backend.password_hash('FixtureGame88'),Jsonb(doc))).fetchone()['id']
                token=secrets.token_urlsafe(32)
                con.execute('INSERT INTO localro.sessions(token,account) VALUES(%s,%s)',(hashlib.sha256(token.encode()).hexdigest(),aid))
                self.ids.append(aid);self.tokens.append(token)
        self.addCleanup(self.cleanup)

    def cleanup(self):
        with self.connect() as con:
            con.execute('DELETE FROM localro.mail_deliveries WHERE batch IN (SELECT id FROM localro.mail_batches WHERE actor_id=%s)',(self.actor['id'],))
            con.execute('DELETE FROM localro.mail_previews WHERE actor_id=%s',(self.actor['id'],))
            con.execute('DELETE FROM localro.mail_batches WHERE actor_id=%s',(self.actor['id'],))
            for table in ('sessions','writes','migrations','services'):
                con.execute(f'DELETE FROM localro.{table} WHERE account=ANY(%s)',(self.ids,))
            con.execute('DELETE FROM localro.probability_group_members WHERE account=ANY(%s)',(self.ids,))
            con.execute('DELETE FROM localro.accounts WHERE id=ANY(%s)',(self.ids,))

    def draft(self,mode='selected',entries=None):
        return {'title':'QA only reward','body':'Fixture text\nSecond line','mode':mode,'recipients':self.ids if mode=='selected' else [],
                'entries':entries if entries is not None else [{'key':'gear:1101','count':2},{'key':'ore:985','count':5}]}

    def send(self,body):
        preview=self.store.preview(self.actor,body)
        receipt=self.store.send(self.actor,{'token':preview['token']})
        return preview,receipt

    def api(self,action,body=None,user=0):
        return self.backend.dispatch('GET' if body is None else 'POST',action,body or {},self.tokens[user])

    def test_selected_offline_delivery_and_claim_exactly_once(self):
        preview,receipt=self.send(self.draft())
        self.assertEqual(receipt['delivered'],2)
        self.assertEqual(self.store.send(self.actor,{'token':preview['token']})['id'],receipt['id'])
        inbox=self.api('mail');self.assertEqual(len(inbox['mail']),1)
        mid=inbox['mail'][0]['id'];self.assertEqual(inbox['pending'],1)
        with self.assertRaises(self.backend.Reject):self.api('mail/delete',{'id':mid})
        with self.assertRaises(self.backend.Reject):self.api('op',{'op':'mail','id':mid,'wid':'foreign_mail_1'},user=1)
        with self.assertRaises(self.backend.Reject):self.api('mail/delete',{'id':mid},user=1)
        claimed=self.api('op',{'op':'mail','id':mid,'wid':'claim_mail_01','attach':{'ores':{'985':9999}}})
        again=self.api('op',{'op':'mail','id':mid,'wid':'claim_mail_02'})
        account=json.loads(again['doc']['account.v1'])
        self.assertEqual(account['materials']['985'],5);self.assertEqual(len(account['inventory']),2)
        self.assertEqual(self.api('mail')['pending'],0)
        self.api('mail/delete',{'id':mid});self.assertEqual(self.api('mail')['mail'],[])
        other=self.api('mail',user=1);self.assertEqual(other['pending'],1)
        self.assertEqual(self.store.detail(receipt['id'])['claimed'],1)

    def test_concurrent_claims_do_not_duplicate_rewards(self):
        self.send(self.draft());mid=self.api('mail')['mail'][0]['id']
        with ThreadPoolExecutor(max_workers=2) as pool:
            replies=list(pool.map(lambda n:self.api('op',{'op':'mail','id':mid,'wid':f'parallel_mail_{n}'}),range(2)))
        account=json.loads(replies[-1]['doc']['account.v1'])
        self.assertEqual(len(account['inventory']),2);self.assertEqual(account['materials']['985'],5)

    def test_kafra_only_snapshot_and_concurrent_claims_credit_once(self):
        preview,receipt=self.send(self.draft(entries=[{'key':'currency:kafra','count':12345}]))
        self.assertEqual(preview['attach']['kafra'],12345)
        self.assertEqual(self.store.detail(receipt['id'])['attachments'][0]['count'],12345)
        mid=self.api('mail')['mail'][0]['id']
        with ThreadPoolExecutor(max_workers=2) as pool:
            list(pool.map(lambda n:self.api('op',{'op':'mail','id':mid,'wid':f'kp_parallel_{n}','attach':{'kafra':999999999}}),range(2)))
        self.assertEqual(json.loads(self.api('save')['doc']['account.v1'])['kafra'],12345)
        self.assertEqual(self.api('mail')['pending'],0)
        second=self.api('mail',user=1)['mail'][0]['id']
        self.api('op',{'op':'mail','id':second,'wid':'kp_other_account'},user=1)
        self.assertEqual(json.loads(self.api('save',user=1)['doc']['account.v1'])['kafra'],12345)

    def test_kafra_mixed_rewards_overflow_keeps_mail_and_original_save(self):
        from psycopg.types.json import Jsonb
        before=self.api('save')['doc'];account=json.loads(before['account.v1']);account['kafra']=1e15
        before['account.v1']=json.dumps(account)
        with self.connect() as con:con.execute('UPDATE localro.accounts SET doc=%s WHERE id=%s',(Jsonb(before),self.ids[0]))
        self.send(self.draft(entries=[{'key':'currency:kafra','count':1},{'key':'gear:1104','count':1}]))
        mid=self.api('mail')['mail'][0]['id']
        with self.assertRaises(self.backend.Reject):self.api('op',{'op':'mail','id':mid,'wid':'kp_overflow_claim'})
        self.assertEqual(self.api('save')['doc'],before)
        self.assertEqual(self.api('mail')['pending'],1)

    def test_versioned_snapshot_and_selected_affixes_survive_two_claims_and_reload(self):
        entries=[{'key':'gear:1104','count':2,'quality':5,'refine':10,
                  'affixes':['str','agi','crit','hp','skill:bash']},
                 {'key':'cosmetic:2270','count':1}]
        preview,receipt=self.send(self.draft(entries=entries))
        self.assertEqual(preview['attach']['schema'],'mail.v2')
        self.assertEqual(self.store.detail(receipt['id'])['attachments'],preview['selected'])
        uids=[]
        for user in range(2):
            mail=self.api('mail',user=user)['mail'][0]
            self.assertEqual(mail['attach'],preview['attach'])
            self.api('op',{'op':'mail','id':mail['id'],'wid':f'v2_mail_claim_{user}'},user=user)
            doc=self.api('save',user=user)['doc']
            inventory=json.loads(doc['account.v1'])['inventory']
            for actual,expected in zip(inventory,preview['attach']['gear']):
                uids.append(actual.pop('uid'));actual.pop('isNew',None)
                self.assertEqual(actual,expected)
            self.assertIn(2270,json.loads(doc['cosmetics.v1'])['owned'])
        self.assertEqual(len(set(uids)),4)

    def test_legacy_unversioned_mail_remains_claimable(self):
        from psycopg.types.json import Jsonb
        preview,receipt=self.send(self.draft())
        old_attach={k:v for k,v in preview['attach'].items() if k not in ('schema','cosmetics')}
        with self.connect() as con:
            con.execute('UPDATE localro.mail_batches SET attach=%s WHERE id=%s',(Jsonb(old_attach),receipt['id']))
        mid=self.api('mail')['mail'][0]['id']
        self.api('op',{'op':'mail','id':mid,'wid':'old_mail_claim_1'})
        actual=json.loads(self.api('save')['doc']['account.v1'])
        self.assertEqual(len(actual['inventory']),2)
        self.assertEqual(actual['materials']['985'],5)

    def test_all_snapshot_and_preview_actor_binding(self):
        preview=self.store.preview(self.actor,self.draft('everyone',[]))
        from access_control import AccessError
        with self.assertRaises(AccessError):self.store.send({'id':987654322,'name':'other'},{'token':preview['token']})
        receipt=self.store.send(self.actor,{'token':preview['token']})
        self.assertGreaterEqual(receipt['delivered'],2)
        self.assertEqual(self.api('mail')['pending'],0)
        self.assertEqual(len(self.api('mail')['mail']),1)
        self.api('mail/read',{});self.assertEqual(self.api('mail')['unread'],0)

    def test_failed_grant_preserves_mail_and_save(self):
        from unittest.mock import patch
        import mail_rewards
        self.send(self.draft());mid=self.api('mail')['mail'][0]['id'];before=self.api('save')['doc']
        with patch.object(mail_rewards,'native_mail',side_effect=mail_rewards.MailError('mailFull')):
            with self.assertRaises(self.backend.Reject):self.api('op',{'op':'mail','id':mid,'wid':'fail_mail_01'})
        self.assertEqual(self.api('save')['doc'],before)
        self.assertEqual(self.api('mail')['pending'],1)

    def test_send_can_wait_for_player_save_without_deadlock(self):
        import time
        preview=self.store.preview(self.actor,self.draft())
        with ThreadPoolExecutor(max_workers=1) as pool:
            with self.connect() as con:
                con.execute('SET LOCAL lock_timeout=\'2s\'')
                con.execute('SELECT id FROM localro.accounts WHERE id=%s FOR UPDATE',(self.ids[0],))
                send=pool.submit(self.store.send,self.actor,{'token':preview['token']})
                time.sleep(.15)
                con.execute('UPDATE localro.accounts SET rev=rev+1 WHERE id=%s',(self.ids[0],))
            self.assertEqual(send.result(timeout=5)['delivered'],2)

    def test_changed_roster_and_expired_preview_require_reconfirmation(self):
        from access_control import AccessError
        preview=self.store.preview(self.actor,self.draft('everyone',[]))
        with self.connect() as con:
            aid=con.execute('INSERT INTO localro.accounts(name,password_hash) VALUES(%s,%s) RETURNING id',('qaextra_'+secrets.token_hex(4),'unused')).fetchone()['id']
            self.ids.append(aid)
        with self.assertRaises(AccessError):self.store.send(self.actor,{'token':preview['token']})
        selected=self.store.preview(self.actor,self.draft())
        with self.connect() as con:con.execute('UPDATE localro.mail_previews SET expires=now()-interval \'1 second\' WHERE token=%s',(hashlib.sha256(selected['token'].encode()).hexdigest(),))
        with self.assertRaises(AccessError):self.store.send(self.actor,{'token':selected['token']})
        sent,receipt=self.send(self.draft())
        with self.connect() as con:con.execute('UPDATE localro.mail_previews SET expires=now()-interval \'1 second\' WHERE token=%s',(hashlib.sha256(sent['token'].encode()).hexdigest(),))
        self.assertEqual(self.store.send(self.actor,{'token':sent['token']})['id'],receipt['id'])

if __name__=='__main__':unittest.main(verbosity=2)

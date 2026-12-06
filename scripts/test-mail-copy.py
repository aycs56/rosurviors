"""Mail copies preserve server reward snapshots and independent delivery."""
import importlib.util
import json
from pathlib import Path
import unittest

spec=importlib.util.spec_from_file_location('mail_base',Path(__file__).with_name('test-mail-service.py'))
base=importlib.util.module_from_spec(spec);spec.loader.exec_module(base)

class MailCopyTests(base.MailTests):
    def test_copy_reassigns_recipient_and_preserves_every_reward(self):
        entries=[{'key':'gear:1104','count':2,'quality':4,'refine':10},
                 {'key':'currency:kafra','count':12345},{'key':'pet:poring','count':1},
                 {'key':'cosmetic:2270','count':1},{'key':'ore:985','count':5},
                 {'key':'card:4001','count':3},{'key':'jewel:g.str.0','count':2}]
        original=self.draft(entries=entries);original['recipients']=[self.ids[0]]
        source,receipt=self.send(original)
        detail=self.store.detail(receipt['id']);self.assertEqual(detail['entries'],entries)
        original_mid=self.api('mail')['mail'][0]['id']
        self.api('op',{'op':'mail','id':original_mid,'wid':'copy_original_claim'})
        copied=self.store.preview(self.actor,{**original,'copyFrom':receipt['id'],'recipients':[self.ids[1]],'attach':{'kafra':999999999}})
        self.assertTrue(copied['copyRewardsPreserved'])
        self.assertEqual(copied['attach'],source['attach']);self.assertEqual(copied['selected'],source['selected'])
        new=self.store.send(self.actor,{'token':copied['token']})
        self.assertNotEqual(new['id'],receipt['id']);self.assertEqual(new['delivered'],1)
        self.assertEqual(self.store.send(self.actor,{'token':copied['token']})['id'],new['id'])
        self.assertEqual(len(self.api('mail')['mail']),1)
        inbox=self.api('mail',user=1);self.assertEqual(len(inbox['mail']),1);self.assertEqual(inbox['pending'],1)
        self.api('op',{'op':'mail','id':inbox['mail'][0]['id'],'wid':'copy_new_claim'},user=1)
        doc=self.api('save',user=1)['doc'];account=json.loads(doc['account.v1'])
        self.assertEqual(account['kafra'],12345)
        for actual,expected in zip(account['inventory'],source['attach']['gear']):
            actual.pop('uid');actual.pop('isNew',None);self.assertEqual(actual,expected)
        self.assertEqual(self.store.detail(receipt['id'])['claimed'],1)
        self.assertEqual(self.store.detail(new['id'])['recipients'][0]['id'],self.ids[1])

    def test_copy_normalizes_defaults_order_and_changes_regenerate(self):
        draft=self.draft(entries=[{'key':'gear:1104','count':1},{'key':'currency:kafra','count':500}])
        source,receipt=self.send(draft)
        entries=[{'key':'currency:kafra','count':500},{'key':'gear:1104','count':1,'quality':0,'refine':0,'affixes':[]}]
        copied=self.store.preview(self.actor,{**draft,'copyFrom':receipt['id'],'entries':entries})
        self.assertTrue(copied['copyRewardsPreserved']);self.assertEqual(copied['attach'],source['attach'])
        entries[0]['count']=600
        changed=self.store.preview(self.actor,{**draft,'copyFrom':receipt['id'],'entries':entries})
        self.assertFalse(changed['copyRewardsPreserved']);self.assertEqual(changed['attach']['kafra'],600)
        self.assertEqual(self.store.detail(receipt['id'])['entries'],draft['entries'])

    def test_copy_source_validation_and_notice(self):
        from access_control import AccessError
        draft=self.draft(entries=[]);source,receipt=self.send(draft)
        copied=self.store.preview(self.actor,{**draft,'copyFrom':receipt['id']})
        self.assertTrue(copied['copyRewardsPreserved']);self.assertIsNone(copied['attach'])
        for value in (True,None,0,-1,'1',2**53):
            with self.subTest(value=value),self.assertRaises(AccessError):self.store.preview(self.actor,{**draft,'copyFrom':value})
        with self.assertRaises(AccessError) as error:self.store.preview(self.actor,{**draft,'copyFrom':2**53-1})
        self.assertEqual(error.exception.status,404)

    def test_legacy_copy_reports_new_preview_without_modifying_source(self):
        from psycopg.types.json import Jsonb
        draft=self.draft();source,receipt=self.send(draft)
        legacy={k:v for k,v in source['attach'].items() if k!='schema'}
        with self.connect() as con:con.execute('UPDATE localro.mail_batches SET attach=%s WHERE id=%s',(Jsonb(legacy),receipt['id']))
        copied=self.store.preview(self.actor,{**draft,'copyFrom':receipt['id']})
        self.assertFalse(copied['copyRewardsPreserved']);self.assertTrue(copied['copyLegacyRewards'])
        self.assertEqual(copied['attach']['schema'],'mail.v2')
        with self.connect() as con:self.assertEqual(con.execute('SELECT attach FROM localro.mail_batches WHERE id=%s',(receipt['id'],)).fetchone()['attach'],legacy)

if __name__=='__main__':unittest.main(verbosity=2)

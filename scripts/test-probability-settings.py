"""Probability validation and isolated QA PostgreSQL transaction contracts."""
from concurrent.futures import ThreadPoolExecutor
from copy import deepcopy
import os
from pathlib import Path
import secrets
import sys
import threading
import unittest

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from access_control import AccessError
from probability_settings import DEFAULTS,POOLS,ProbabilityStore,original_snapshot,snapshot,validate


class ValidationTests(unittest.TestCase):
    def test_original_69_fields_and_three_real_pools(self):
        self.assertEqual(len(DEFAULTS),69)
        self.assertEqual([len(p['cosmetics']) for p in POOLS],[31,9,9])
        self.assertEqual([DEFAULTS[f'refine.{n}'] for n in range(1,11)],[100,100,100,100,90,80,60,40,30,20])
        self.assertEqual([DEFAULTS[k] for k in ['drop.normalGearMin','drop.normalGearMax','drop.bossAttackGear','drop.bossOtherGearMin','drop.bossOtherGearMax','drop.normalCard','drop.bossCard']],[.015,.03,5,10,15,.01,.1])
        self.assertEqual([DEFAULTS[f'gacha.{n}'] for n in range(3)],[.1,.1,.1])
        self.assertTrue(all(v==1 for k,v in DEFAULTS.items() if k.startswith('gacha.weight.')))

    def test_every_percentage_accepts_both_endpoints(self):
        for value in [0,100,.001,99.999]:
            values={k:(v if k.startswith('gacha.weight.') else value) for k,v in DEFAULTS.items()}
            self.assertEqual(validate(values),values)

    def test_invalid_numeric_values_rejected_for_every_field(self):
        for key in DEFAULTS:
            invalid=[True,False,None,'1',float('inf'),float('-inf'),float('nan'),-1]
            invalid+=([.5,10001] if key.startswith('gacha.weight.') else [.0001,100.001])
            for value in invalid:
                with self.subTest(key=key,value=value),self.assertRaises(AccessError):validate({**DEFAULTS,key:value})

    def test_exact_keyset_and_known_pool_membership_required(self):
        for values in [None,[],{},dict(list(DEFAULTS.items())[1:]),{**DEFAULTS,'gacha.weight.0.2206':1}]:
            with self.assertRaises(AccessError):validate(values)

    def test_minimum_order_and_positive_pool_totals(self):
        for prefix in ['drop.normalGear','drop.bossOtherGear']:
            with self.assertRaises(AccessError):validate({**DEFAULTS,prefix+'Min':20,prefix+'Max':10})
        for pool in POOLS:
            values={**DEFAULTS,**{f'gacha.weight.{pool["ball"]}.{c["id"]}':0 for c in pool['cosmetics']}}
            values[f'gacha.{pool["ball"]}']=100
            with self.assertRaises(AccessError):validate(values)
            values[f'gacha.weight.{pool["ball"]}.{pool["cosmetics"][0]["id"]}']=10000
            validate(values)

    def test_snapshot_and_validation_return_independent_values(self):
        a=original_snapshot();a['values']['refine.1']=0
        self.assertEqual(original_snapshot()['values']['refine.1'],100)
        b=validate(DEFAULTS);b['refine.1']=0
        self.assertEqual(DEFAULTS['refine.1'],100)


@unittest.skipUnless(os.environ.get('QA_DATABASE_URL'),'isolated QA database required')
class DatabaseTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        import psycopg
        from psycopg.rows import dict_row
        cls.connect=staticmethod(lambda:psycopg.connect(os.environ['QA_DATABASE_URL'],row_factory=dict_row))
        with cls.connect() as con:
            actual=con.execute('SELECT current_database() AS db,inet_server_port() AS port').fetchone()
            if actual!={'db':'coffee_access_qa','port':55432}:raise RuntimeError('Refusing any non-QA database')
        cls.store=ProbabilityStore(cls.connect);cls.store.initialize()

    def setUp(self):
        self.actor={'id':987654310,'name':'qa_probability_'+secrets.token_hex(6)}
        with self.connect() as con:self.before=con.execute('SELECT * FROM localro.probability_settings WHERE singleton=1').fetchone()
        self.addCleanup(self.restore)

    def restore(self):
        from psycopg.types.json import Jsonb
        with self.connect() as con:
            con.execute('DELETE FROM localro.probability_audit WHERE actor_name=%s',(self.actor['name'],))
            con.execute('UPDATE localro.probability_settings SET version=%s,values=%s,updated_by=%s,updated_at=%s WHERE singleton=1',
                        (self.before['version'],Jsonb(self.before['values']),self.before['updated_by'],self.before['updated_at']))

    def audit(self):
        with self.connect() as con:return con.execute('SELECT * FROM localro.probability_audit WHERE actor_name=%s ORDER BY version',(self.actor['name'],)).fetchall()

    def changed(self):
        values=deepcopy(self.before['values']);values['refine.10']=0 if values['refine.10'] else 100
        return values

    def test_save_audit_and_cold_store_read(self):
        values=self.changed();saved=self.store.save(self.actor,{'version':self.before['version'],'values':values})
        self.assertEqual(saved['version'],self.before['version']+1)
        self.assertEqual(saved['updatedBy'],self.actor['name']);self.assertIsNotNone(saved['updatedAt'])
        self.assertEqual(ProbabilityStore(self.connect).get(),saved)
        audit=self.audit();self.assertEqual(len(audit),1)
        self.assertEqual(audit[0]['before_values'],self.before['values']);self.assertEqual(audit[0]['after_values'],values)
        with self.connect() as con:
            current=snapshot(con)
            self.assertEqual({k:current[k] for k in ('version','values')},{'version':saved['version'],'values':values})
            self.assertEqual(current['targetCardCap'],15)
            self.assertEqual(set(current['experience']['values']),{'base','job'})

    def test_noop_preserves_version_timestamp_and_audit(self):
        before=self.store.get()
        self.assertEqual(self.store.save(self.actor,{'version':before['version'],'values':before['values']}),before)
        self.assertEqual(self.audit(),[])

    def test_concurrent_compare_and_swap_allows_exactly_one_writer(self):
        barrier=threading.Barrier(2);version=self.before['version'];a=self.changed();b={**a,'refine.9':1}
        def save(values):
            barrier.wait()
            try:return self.store.save(self.actor,{'version':version,'values':values})
            except AccessError as error:return error.status
        with ThreadPoolExecutor(max_workers=2) as pool:results=list(pool.map(save,[a,b]))
        winners=[r for r in results if isinstance(r,dict)]
        self.assertEqual(len(winners),1);self.assertIn(409,results)
        self.assertEqual(self.store.get(),winners[0]);self.assertEqual(len(self.audit()),1)

    def test_rejected_validation_and_stale_version_leave_no_partial_write(self):
        before=self.store.get()
        for version,values in [(before['version'],{**before['values'],'refine.5':-1}),
                               (before['version']+1,self.changed()),(True,self.changed())]:
            with self.assertRaises(AccessError):self.store.save(self.actor,{'version':version,'values':values})
            self.assertEqual(self.store.get(),before);self.assertEqual(self.audit(),[])

    def test_audit_failure_rolls_back_setting_update(self):
        import psycopg
        from psycopg.types.json import Jsonb
        before=self.store.get()
        # Force a real unique-constraint failure after UPDATE, exercising the
        # transaction boundary rather than mocking an execute call.
        with self.connect() as con:
            con.execute('INSERT INTO localro.probability_audit(version,actor_id,actor_name,before_values,after_values) VALUES(%s,%s,%s,%s,%s)',
                        (before['version']+1,self.actor['id'],self.actor['name'],Jsonb(before['values']),Jsonb(before['values'])))
        with self.assertRaises(psycopg.errors.UniqueViolation):self.store.save(self.actor,{'version':before['version'],'values':self.changed()})
        self.assertEqual(self.store.get(),before);self.assertEqual(len(self.audit()),1)

    def test_missing_row_uses_original_defaults_without_persisting_or_mutating(self):
        con=self.connect()
        try:
            con.execute('DELETE FROM localro.probability_settings WHERE singleton=1')
            self.assertEqual(snapshot(con),original_snapshot())
        finally:con.rollback();con.close()
        self.assertEqual(self.store.get()['values'],self.before['values'])


if __name__=='__main__':unittest.main(verbosity=2)

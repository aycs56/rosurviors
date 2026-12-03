"""Versioned EXP settings and run snapshots on the isolated QA database only."""
import os
import secrets
import sys
import unittest
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from access_control import AccessError
from experience_settings import ExperienceStore,DEFAULTS,validate,original_snapshot


class Validation(unittest.TestCase):
    def test_values(self):
        for n in [0,.001,1,2.5,100]:self.assertEqual(validate({'base':n,'job':n}),{'base':n,'job':n})
        for n in [True,None,'2',-1,100.001,.0001,float('nan'),float('inf')]:
            for key in DEFAULTS:
                with self.assertRaises(AccessError):validate({**DEFAULTS,key:n})
        for values in [{},{'base':1},{**DEFAULTS,'other':2},None,[]]:
            with self.assertRaises(AccessError):validate(values)


@unittest.skipUnless(os.environ.get('QA_DATABASE_URL'),'QA database required')
class Database(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        import psycopg
        from psycopg.rows import dict_row
        cls.connect=staticmethod(lambda:psycopg.connect(os.environ['QA_DATABASE_URL'],row_factory=dict_row))
        with cls.connect() as con:
            if con.execute('SELECT current_database() AS db,inet_server_port() AS port').fetchone()!={'db':'coffee_access_qa','port':55432}:raise RuntimeError('Non-QA database')
        cls.store=ExperienceStore(cls.connect);cls.store.initialize()

    def setUp(self):
        self.before=self.store.get();self.actor={'id':987654312,'name':'qa_xp_'+secrets.token_hex(8)};self.addCleanup(self.restore)

    def restore(self):
        from psycopg.types.json import Jsonb
        b=self.before
        with self.connect() as con:
            con.execute('UPDATE localro.experience_settings SET version=%s,values=%s,updated_by=%s,updated_at=%s WHERE singleton=1',(b['version'],Jsonb(b['values']),b['updatedBy'],b['updatedAt']))
            con.execute('DELETE FROM localro.experience_audit WHERE actor_name=%s',(self.actor['name'],))

    def save(self,values):return self.store.save(self.actor,{'version':self.before['version'],'values':values})

    def test_persist_audit_and_default_reset(self):
        changed=self.save({'base':2,'job':3})
        self.assertEqual(ExperienceStore(self.connect).get(),changed)
        with self.connect() as con:
            audit=con.execute('SELECT * FROM localro.experience_audit WHERE actor_name=%s',(self.actor['name'],)).fetchone()
            self.assertEqual(audit['before_values'],self.before['values']);self.assertEqual(audit['after_values'],{'base':2,'job':3})
        restored=self.store.save(self.actor,{'version':changed['version'],'values':DEFAULTS});self.assertEqual(restored['values'],DEFAULTS)

    def test_noop_and_stale_version(self):
        self.assertEqual(self.save(self.before['values']),self.before)
        self.save({'base':4,'job':5})
        with self.assertRaises(AccessError) as e:self.save({'base':6,'job':7})
        self.assertEqual(e.exception.status,409)

    def test_concurrent_updates_one_wins(self):
        def call(value):
            try:return self.save({'base':value,'job':1})['ok']
            except AccessError as e:return e.status
        with ThreadPoolExecutor(2) as pool:results=list(pool.map(call,[7,8]))
        self.assertCountEqual(results,[True,409])

    def test_snapshot_legacy_and_new(self):
        from probability_settings import snapshot,original_snapshot as old_rates
        self.save({'base':2,'job':3})
        with self.connect() as con:old=snapshot(con)
        self.store.save(self.actor,{'version':self.store.get()['version'],'values':{'base':9,'job':8}})
        self.assertEqual(old['experience']['values'],{'base':2,'job':3})
        with self.connect() as con:self.assertEqual(snapshot(con)['experience']['values'],{'base':9,'job':8})
        self.assertNotIn('experience',old_rates());self.assertEqual(original_snapshot()['values'],DEFAULTS)
        self.assertEqual(len(old['values']),69,'old probability document stays compatible')

if __name__=='__main__':unittest.main()

"""Private entrance boundary tests. DB tests require an isolated QA_DATABASE_URL."""
import asyncio
import importlib.util
import os
from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))


class CredentialTests(unittest.TestCase):
    def setUp(self):
        self.assertIsNotNone(importlib.util.find_spec('access_control'), 'Entrance authentication is missing')
        import access_control
        self.a = access_control

    def test_password_roundtrip_and_tampered_record_fail_closed(self):
        record = self.a.hash_password('ExamplePassword42!')
        self.assertTrue(self.a.verify_password('ExamplePassword42!', record))
        self.assertFalse(self.a.verify_password('wrong', record))
        self.assertFalse(self.a.verify_password('ExamplePassword42!', {'n': 2**30}))
        self.assertFalse(self.a.verify_password('x'*129, record))
        self.assertNotIn('ExamplePassword42!', str(record))

    def test_names_and_password_input_are_bounded(self):
        self.assertEqual(self.a.validate_account(' Friend_01 ', 'Password1234!'), 'Friend_01')
        for name in ['ab', '../admin', 'a'*33, '<script>', None]:
            with self.assertRaises(self.a.AccessError): self.a.validate_account(name, 'Password1234!')
        for password in ['', 'short', 'x'*129, None]:
            with self.assertRaises(self.a.AccessError): self.a.validate_account('friend', password)

    def test_new_password_accepts_8_through_128_characters(self):
        for length in (8, 128):
            with self.subTest(length=length):
                self.assertEqual(self.a.validate_account('friend', 'x' * length), 'friend')
        for length in (7, 129):
            with self.subTest(length=length):
                with self.assertRaises(self.a.AccessError):
                    self.a.validate_account('friend', 'x' * length)

    def test_rate_limit_expires_and_bounds_distinct_identifiers(self):
        limiter = self.a.LoginLimiter(clock=lambda: 100.0)
        for _ in range(6): self.assertTrue(limiter.allow('friend'))
        self.assertFalse(limiter.allow('FRIEND'))
        limiter.clock = lambda: 161.0
        self.assertTrue(limiter.allow('friend'))


@unittest.skipUnless(os.environ.get('QA_DATABASE_URL'), 'isolated PostgreSQL not configured')
class StoreTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        import psycopg
        from psycopg.rows import dict_row
        from access_control import AccessStore
        cls.connect = staticmethod(lambda: psycopg.connect(os.environ['QA_DATABASE_URL'], row_factory=dict_row))
        with cls.connect() as con:
            name = con.execute('SELECT current_database() AS name').fetchone()['name']
            if not name.startswith('coffee_access_qa'): raise RuntimeError('Refusing non-QA database')
        cls.store = AccessStore(cls.connect)
        cls.store.initialize()

    def setUp(self):
        with self.connect() as con: con.execute('TRUNCATE local_access.accounts CASCADE')

    def test_crud_revokes_sessions_and_never_deletes_game_rows(self):
        from access_control import AccessError
        account = self.store.create('Friend', 'Password1234!')
        with self.assertRaises(AccessError): self.store.create('fRiEnD', 'Password1234!')
        token = self.store.login('FRIEND', 'Password1234!')
        self.assertTrue(self.store.valid_session(token))
        self.assertFalse(self.store.valid_session(token+'x'))
        self.store.set_enabled(account['id'], False)
        self.assertFalse(self.store.valid_session(token))
        with self.assertRaises(AccessError): self.store.login('Friend', 'Password1234!')
        self.store.set_enabled(account['id'], True)
        self.assertFalse(self.store.valid_session(token))
        replacement = self.store.login('Friend', 'Password1234!')
        self.assertNotIn('password', str(self.store.list_accounts()).lower())
        with self.assertRaises(AccessError): self.store.delete(account['id'], 'wrong-name')
        self.assertTrue(self.store.valid_session(replacement))
        self.store.delete(account['id'], 'Friend')
        self.assertFalse(self.store.valid_session(replacement))
        self.assertEqual(self.store.list_accounts(), [])
        with self.connect() as con:
            self.assertEqual(con.execute("SELECT doc FROM localro.accounts WHERE name='qa_keep_character'").fetchone()['doc'], {'character': 'keep'})

    def test_expiry_and_logout(self):
        self.store.create('Friend', 'Password1234!')
        token = self.store.login('Friend', 'Password1234!')
        self.store.logout(token)
        self.assertFalse(self.store.valid_session(token))
        token = self.store.login('Friend', 'Password1234!')
        with self.connect() as con: con.execute("UPDATE local_access.sessions SET expires=now()-interval '1 second'")
        self.assertFalse(self.store.valid_session(token))


if __name__ == '__main__': unittest.main(verbosity=2)

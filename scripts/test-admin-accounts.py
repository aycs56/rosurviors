"""Administrator lifecycle against disposable local storage; never production credentials."""
import importlib.util
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from access_control import hash_password, AccessError


class AdminAccountsTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.legacy = {'version': 1, 'username': 'aycs56', **hash_password('FixturePassword88')}

    def setUp(self):
        self.assertIsNotNone(importlib.util.find_spec('admin_accounts'), 'Multi-admin store not implemented')
        from admin_accounts import AdminAccounts
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.config = Path(self.tmp.name) / 'admin-auth.json'
        self.config.write_text(json.dumps(self.legacy), encoding='utf8')
        self.store = AdminAccounts(self.config)
        self.owner = self.store.login('aycs56', 'FixturePassword88')

    def test_legacy_password_and_protected_identity_survive_reopen(self):
        from admin_accounts import AdminAccounts
        self.assertTrue(self.owner['protected'])
        self.assertNotIn('credential', self.owner)
        again = AdminAccounts(self.config)
        self.assertEqual(again.login('AYCS56', 'FixturePassword88')['id'], self.owner['id'])
        self.assertEqual(len(again.list()), 1)
        self.assertEqual(json.loads(self.config.read_text('utf8')), self.legacy)

    def test_equal_admins_create_and_protect_owner_and_self(self):
        helper = self.store.manage(self.owner, 'create', {'username':'helper', 'password':'FixturePassword99'})
        self.assertEqual(self.store.login('helper', 'FixturePassword99')['id'], helper['id'])
        other = self.store.manage(helper, 'create', {'username':'other', 'password':'FixturePassword00'})
        self.assertTrue(other['enabled'])
        for target in (self.owner, helper):
            for action in ('disable', 'delete'):
                with self.assertRaises(AccessError):
                    self.store.manage(helper, action, {'id':target['id'], 'name':target['name']})
        self.assertTrue(self.store.get(self.owner['id'])['enabled'])

    def test_disabled_and_deleted_administrators_are_rejected(self):
        helper = self.store.manage(self.owner, 'create', {'username':'helper', 'password':'FixturePassword99'})
        self.store.manage(self.owner, 'disable', {'id':helper['id']})
        with self.assertRaises(AccessError): self.store.login('helper', 'FixturePassword99')
        with self.assertRaises(AccessError): self.store.manage(helper, 'create', {'username':'other','password':'FixturePassword00'})
        self.store.manage(self.owner, 'enable', {'id':helper['id']})
        self.assertTrue(self.store.login('helper', 'FixturePassword99')['enabled'])
        with self.assertRaises(AccessError): self.store.manage(self.owner, 'delete', {'id':helper['id'],'name':'wrong'})
        self.store.manage(self.owner, 'delete', {'id':helper['id'],'name':'helper'})
        self.assertIsNone(self.store.get(helper['id']))

    def test_validation_and_audit_never_store_plaintext_password(self):
        for name,pw in [('new','short'),('x','abcdefgh'),('new','x'*129),('aycs56','abcdefgh')]:
            with self.assertRaises(AccessError): self.store.manage(self.owner,'create',{'username':name,'password':pw})
        self.store.manage(self.owner,'create',{'username':'eight','password':'12345678'})
        self.assertNotIn('12345678', self.store.path.read_bytes().decode('latin1'))
        self.assertNotIn('FixturePassword88', self.store.path.read_bytes().decode('latin1'))
        self.assertGreaterEqual(len(self.store.audit()),1)

    def test_revocation_during_password_check_and_stale_mutation_are_rejected(self):
        from access_control import verify_password
        helper=self.store.manage(self.owner,'create',{'username':'helper','password':'FixturePassword99'})
        def revoke(password, credential):
            valid=verify_password(password,credential)
            self.store.manage(self.owner,'disable',{'id':helper['id']})
            return valid
        with patch('admin_accounts.verify_password',side_effect=revoke):
            with self.assertRaises(AccessError): self.store.login('helper','FixturePassword99')
        self.store.manage(self.owner,'enable',{'id':helper['id']})
        with self.assertRaises(AccessError):
            self.store.manage(helper,'create',{'username':'stale','password':'FixturePassword00'})

if __name__ == '__main__': unittest.main(verbosity=2)

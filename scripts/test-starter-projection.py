"""Regression: a new character's shared starter armor must be persistable."""
import json
import os
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
os.environ.setdefault('DATABASE_URL', 'postgresql://unused/unused')
import standalone


def document(characters, items):
    return {'characters.v1': json.dumps(characters), 'account.v1': json.dumps({'inventory': items})}


class StarterProjectionTests(unittest.TestCase):
    def test_swordsman_weapon_shared_shield_and_armor_can_be_saved(self):
        new = document([{'id':'new','job':'swordsman'}], [
            {'uid':'sword','itemId':1101,'owner':'new','cards':[]},
            {'uid':'shield','itemId':2101,'owner':'new','cards':[]},
            {'uid':'armor','itemId':2301,'owner':'new','cards':[]}])
        standalone.validate_projection({}, new)

    def test_new_starter_cannot_be_assigned_to_an_existing_character(self):
        old = document([{'id':'old','job':'swordsman'}], [])
        new = document([{'id':'old','job':'swordsman'},{'id':'new','job':'swordsman'}], [{'uid':'sword','itemId':1101,'owner':'old'}])
        with self.assertRaises(standalone.Reject): standalone.validate_projection(old, new)

    def test_wrong_job_nonstarter_and_upgraded_item_still_rejected(self):
        for item in [{'uid':'x','itemId':1101}, {'uid':'x','itemId':999999}, {'uid':'x','itemId':2301,'quality':1}]:
            with self.assertRaises(standalone.Reject):
                standalone.validate_projection({}, document([{'id':'new','job':'mage'}], [item]))


if __name__ == '__main__': unittest.main(verbosity=2)

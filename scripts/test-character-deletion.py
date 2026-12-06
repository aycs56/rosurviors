"""Character deletion preserves server-owned items and card totals."""
import copy
import json
import os
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
os.environ.setdefault('DATABASE_URL', 'unused:projection-only')
import standalone


def document(items, characters=('deleted', 'retained'), cards=None):
    return {'account.v1': json.dumps({'inventory': items, 'cards': cards or {}}),
            'characters.v1': json.dumps([{'id': cid, 'job': 'swordsman'} for cid in characters])}


class CharacterDeletion(unittest.TestCase):
    def setUp(self):
        self.items = [{'uid': f'starter-{item}', 'itemId': item, 'owner': 'deleted', 'cards': []}
                      for item in (1101, 2101, 2301)]
        self.items += [{'uid': 'retained-gear', 'itemId': 1101, 'owner': 'retained', 'cards': []}]

    def validate_deletion(self, items=None, **kwargs):
        old = document(items or self.items)
        new = document([copy.deepcopy((items or self.items)[-1])], ('retained',), **kwargs)
        standalone.validate_projection(old, new)

    def test_delete_character_and_its_three_starters(self):
        self.validate_deletion()

    def test_retained_unknown_and_ownerless_gear_cannot_disappear(self):
        for owner in ('retained', 'unknown', None):
            with self.subTest(owner=owner):
                items = copy.deepcopy(self.items)
                items[0]['owner'] = owner
                with self.assertRaises(standalone.Reject) as error:
                    self.validate_deletion(items)
                self.assertEqual(error.exception.body['error'], 'authority')

    def test_nonstarter_cannot_disappear_even_if_its_owner_is_deleted(self):
        items = copy.deepcopy(self.items)
        items[0]['itemId'] = next(int(k) for k,v in standalone.RULES['items'].items() if not v.get('starter'))
        with self.assertRaises(standalone.Reject):
            self.validate_deletion(items)

    def test_socketed_cards_must_be_returned_without_minting_or_loss(self):
        items = copy.deepcopy(self.items)
        items[0]['cards'] = [4001, None]
        self.validate_deletion(items, cards={'4001': 1})
        for cards in ({}, {'4001': 2}):
            with self.subTest(cards=cards), self.assertRaises(standalone.Reject):
                self.validate_deletion(items, cards=cards)

    def test_retained_item_fields_and_duplicate_uids_still_rejected(self):
        old = document(self.items)
        for items in ([self.items[-1], self.items[-1]], [self.items[-1] | {'quality': 4}]):
            with self.subTest(items=items), self.assertRaises(standalone.Reject):
                standalone.validate_projection(old, document(items, ('retained',)))

    def test_deleting_an_owner_cannot_be_forged_by_changing_submitted_owner(self):
        old = document(self.items)
        new_items = copy.deepcopy(self.items)
        new_items[-1]['owner'] = 'deleted'
        with self.assertRaises(standalone.Reject):
            standalone.validate_projection(old, document(new_items))
        # A later omission must still be checked against the actual old owner.
        with self.assertRaises(standalone.Reject):
            standalone.validate_projection(old, document([], ('retained',)))


if __name__ == '__main__':
    unittest.main(verbosity=2)

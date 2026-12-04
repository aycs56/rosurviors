"""Tower client compatibility must be decided before creating/replacing a run."""
import sys
from pathlib import Path
import unittest
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import tower


class AffixVersionTests(unittest.TestCase):
    def test_old_client_gets_old_affixes_without_mutating_snapshot(self):
        rates={'version':7,'values':{'x':1},'secondTalentRules':1,'secondAffixRules':1}
        selected=tower.client_affix_snapshot(rates,{})
        self.assertNotIn('secondAffixRules',selected)
        self.assertEqual(selected['secondTalentRules'],1)
        self.assertEqual(rates['secondAffixRules'],1)

    def test_capable_client_preserves_new_rule_and_legacy_resume(self):
        rates={'version':7,'values':{},'secondAffixRules':1}
        self.assertEqual(tower.client_affix_snapshot(rates,{'secondAffixRules':1}),rates)
        self.assertEqual(tower.client_affix_snapshot({'version':0,'values':{}},{'secondAffixRules':1}),{'version':0,'values':{}})

    def test_invalid_capabilities_never_enable_new_affixes(self):
        for value in [True,'1',None,0,2]:
            self.assertNotIn('secondAffixRules',tower.client_affix_snapshot({'secondAffixRules':1},{'secondAffixRules':value}))

if __name__=='__main__':unittest.main(verbosity=2)

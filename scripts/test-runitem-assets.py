"""Pinned run-item icon coverage, including assets absent from the manifest."""
import contextlib
import hashlib
import io
import json
from pathlib import Path
import runpy
import shutil
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
IDS = '''p_regen p_cd p_hp p_armor p_area p_pickup p_greed p_discovery p_speed p_cast p_reach p_dmg
e_crit e_dmg e_hp e_critdmg e_surprise e_dot e_dodge e_cast e_area e_armor
b_dmg b_regen b_cd b_lifesteal b_double b_plenty b_cast b_area b_reach b_wisdom'''.split()
PATHS = {'assets/runitems/' + name + '.png' for name in IDS}


class RunItemAssets(unittest.TestCase):
    def test_mirror_discovers_dynamic_icons_without_manifest_entries(self):
        with tempfile.TemporaryDirectory(prefix='coffee-assets-qa-') as folder:
            root = Path(folder)
            for name in ('scripts', 'reference'):
                (root / name).mkdir()
            shutil.copy2(ROOT / 'scripts/mirror-official.py', root / 'scripts/mirror-official.py')
            shutil.copy2(ROOT / 'reference/shared.js', root / 'reference/shared.js')
            (root / 'reference/sw.js').write_text("atob('W10=')", encoding='utf8')
            (root / 'reference/manifest.json').write_text('{}', encoding='utf8')
            requested = set()
            def fetch(args, **kwargs):
                dest = Path(args[-1])
                requested.add(dest.relative_to(root / 'client').as_posix())
                dest.write_bytes(b'{}' if dest.suffix == '.json' else b'fixture')
                return SimpleNamespace(returncode=0)
            with patch('subprocess.run', side_effect=fetch), contextlib.redirect_stdout(io.StringIO()):
                runpy.run_path(str(root / 'scripts/mirror-official.py'))
            self.assertEqual(PATHS - requested, set(), 'Mirror omits runtime-generated chest icons')

    def test_all_pinned_run_icons_exist_and_match_asset_lock(self):
        lock = json.loads((ROOT / 'reference/assets-lock.json').read_text(encoding='utf8'))['files']
        missing = sorted(p for p in PATHS if not (ROOT / 'client' / p).is_file())
        self.assertEqual(missing, [], 'Chest and equipped item icons will return 404')
        for name in sorted(PATHS):
            with self.subTest(path=name):
                data = (ROOT / 'client' / name).read_bytes()
                self.assertTrue(data.startswith(b'\x89PNG\r\n\x1a\n'))
                self.assertEqual(lock[name]['size'], len(data))
                self.assertEqual(lock[name]['sha256'], hashlib.sha256(data).hexdigest())


if __name__ == '__main__':
    unittest.main(verbosity=2)

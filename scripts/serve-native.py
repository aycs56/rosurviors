"""Load private native configuration without putting credentials on the command line."""
import json
import os
from pathlib import Path
import sys
import subprocess

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
config = json.loads((ROOT / 'var/private/runtime.json').read_text('utf8'))
# Runs under the actual service identity; fail startup if Node is not executable.
subprocess.run([config['node'], '--version'], check=True, capture_output=True, timeout=10)
os.environ.update({
    'DATABASE_URL': config['database_url'],
    'COFFEE_PUBLIC_ORIGIN': config['public_origin'],
    'COFFEE_HEALTH_KEY': config['health_key'],
    'COFFEE_HOST': '127.0.0.1',
    'COFFEE_PORT': str(config['web_port']),
    'PATH': str(Path(config['node']).parent) + os.pathsep + os.environ.get('PATH', ''),
})
import standalone
standalone.main()

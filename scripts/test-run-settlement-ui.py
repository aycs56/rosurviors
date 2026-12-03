"""Private child process for the settlement browser fixture; QA database only."""
import json
import os
from pathlib import Path
import runpy
import sys

ROOT=Path(__file__).resolve().parents[1]
os.environ['QA_DATABASE_URL']=(ROOT/'var/qa-postgres/dsn').read_text().strip()
os.environ['QA_PLAYER_UI']='1'
Fixture=runpy.run_path(str(ROOT/'scripts/test-admin-integration.py'))['IntegrationFixture']
fixture=Fixture()
try:
    boot=fixture.start()
    from psycopg.types.json import Jsonb
    doc=json.loads((ROOT/'var/run-settlement-test/story-fixture.json').read_text())['before']
    with fixture.connect() as con:
        con.execute('UPDATE localro.accounts SET doc=%s,rev=rev+1 WHERE id=%s',(Jsonb(doc),fixture.ids[0]))
    print(json.dumps(boot),flush=True)
    for line in sys.stdin:
        if json.loads(line).get('action')=='stop':break
finally:fixture.close()

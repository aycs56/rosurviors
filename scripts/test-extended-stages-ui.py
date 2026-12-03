"""Private QA bootstrap. Writes are confined to this fixture's accounts on 55432."""
import json
import os
from pathlib import Path
import runpy
import sys

ROOT = Path(__file__).resolve().parents[1]
os.environ['QA_DATABASE_URL'] = (ROOT/'var/qa-postgres/dsn').read_text().strip()
os.environ['QA_PLAYER_UI'] = '1'
Fixture = runpy.run_path(str(ROOT/'scripts/test-admin-integration.py'))['IntegrationFixture']
fixture = Fixture()
try:
    print(json.dumps(fixture.start()), flush=True)
    for line in sys.stdin:
        body = json.loads(line)
        if body.get('action') == 'stop':
            break
        if body.get('action') == 'age':
            seconds = body['seconds']
            assert type(seconds) is int and 0 <= seconds <= 10000
            with fixture.connect() as con:
                con.execute("UPDATE localro.runs SET started=now()-(%s * interval '1 second') WHERE account=ANY(%s)", (seconds, fixture.ids))
        elif body.get('action') == 'seed':
            from psycopg.types.json import Jsonb
            docs = json.loads((ROOT/'var/extended-stage-test/docs.json').read_text())
            doc = docs[body['job']]
            if body.get('doc'):
                doc = body['doc']
            with fixture.connect() as con:
                con.execute('UPDATE localro.accounts SET doc=%s,rev=rev+1 WHERE id=%s', (Jsonb(doc), fixture.ids[0]))
        else:
            raise ValueError('Unsupported QA operation')
        print(json.dumps({'ok': True}), flush=True)
finally:
    fixture.close()

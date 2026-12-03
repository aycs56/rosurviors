"""Private bootstrap pipe; only this fixture's QA accounts may be aged."""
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
    print(json.dumps(fixture.start()),flush=True)
    for line in sys.stdin:
        body=json.loads(line)
        if body.get('action')=='stop':break
        if body.get('action')=='age':
            seconds=body['seconds'];assert type(seconds) is int and 0<=seconds<=10000
            with fixture.connect() as con:
                con.execute("UPDATE localro.runs SET started=now()-(%s * interval '1 second') WHERE account=ANY(%s)",(seconds,fixture.ids))
            print(json.dumps({'ok':True}),flush=True)
finally:
    fixture.close()

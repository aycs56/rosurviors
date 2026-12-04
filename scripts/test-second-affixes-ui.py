"""Private child pipe for the R53 browser; never print its credentials to logs."""
import json
import os
from pathlib import Path
import runpy
import sys
ROOT=Path(__file__).resolve().parents[1]
os.environ['QA_DATABASE_URL']=(ROOT/'var/qa-postgres/dsn').read_text().strip()
os.environ['QA_PLAYER_UI']='1'
os.environ.setdefault('COFFEE_ENGINE_PATH',str(ROOT/'var/qa-second-affix-build/native-engine.mjs'))
Fixture=runpy.run_path(str(ROOT/'scripts/test-admin-integration.py'))['IntegrationFixture']
fixture=Fixture()
try:
    print(json.dumps(fixture.start()),flush=True)
    for line in sys.stdin:
        body=json.loads(line)
        if body['action']=='stop':break
        if body['action']=='seed':
            from psycopg.types.json import Jsonb
            doc=body.get('doc') or json.loads((ROOT/'var/second-affix-test/docs.json').read_text('utf8'))[body['job']]
            with fixture.connect() as con:con.execute('UPDATE localro.accounts SET doc=%s,rev=rev+1 WHERE id=%s',(Jsonb(doc),fixture.ids[0]))
            reply={'ok':True}
        elif body['action']=='age':
            seconds=body['seconds'];assert type(seconds) is int and 0<=seconds<=10000
            with fixture.connect() as con:con.execute("UPDATE localro.runs SET started=now()-(%s * interval '1 second') WHERE account=ANY(%s)",(seconds,fixture.ids))
            reply={'ok':True}
        else:reply=fixture.command(body)
        print(json.dumps(reply),flush=True)
finally:fixture.close()

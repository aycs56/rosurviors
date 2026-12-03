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
    if os.environ.get('QA_TOWER_UI')=='1':
        chars=json.loads(doc['characters.v1']);chars[0].update(job='swordsman',promotion='knight',level=99,jobLevel=50,mvpsDefeated=list(json.loads((ROOT/'client/rules.json').read_text('utf8'))['monsters']))
        doc['characters.v1']=json.dumps(chars)
    with fixture.connect() as con:
        con.execute('UPDATE localro.accounts SET doc=%s,rev=rev+1 WHERE id=%s',(Jsonb(doc),fixture.ids[0]))
    print(json.dumps(boot),flush=True)
    for line in sys.stdin:
        command=json.loads(line)
        if command.get('action')=='stop':break
        if command.get('action')=='age':
            seconds=command['seconds'];assert type(seconds) is int and 0<=seconds<=10000
            with fixture.connect() as con:con.execute("UPDATE localro.runs SET started=now()-(%s * interval '1 second') WHERE account=%s",(seconds,fixture.ids[0]))
            print(json.dumps({'aged':True}),flush=True)
finally:fixture.close()

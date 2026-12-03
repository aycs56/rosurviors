"""Owned two-player browser fixture; private bootstrap is pipe-only."""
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
    base=json.loads((ROOT/'var/run-settlement-test/story-fixture.json').read_text())['before']
    rules=json.loads((ROOT/'client/rules.json').read_text('utf8'))
    with fixture.connect() as con:
        for i,aid in enumerate(fixture.ids):
            doc=dict(base);characters=json.loads(doc['characters.v1']);characters[0].update(id='party-qa-'+str(i),name='QA隊員'+str(i),mvpsDefeated=[m for m,d in rules['monsters'].items() if d.get('boss')])
            doc['characters.v1']=json.dumps(characters)
            account=json.loads(doc['account.v1']);account.setdefault('materials',{})['7555']=2
            doc['account.v1']=json.dumps(account)
            con.execute('UPDATE localro.accounts SET doc=%s,rev=rev+1 WHERE id=%s',(Jsonb(doc),aid))
    print(json.dumps(boot),flush=True)
    for line in sys.stdin:
        command=json.loads(line)
        if command.get('action')=='stop':break
        if command.get('action')=='age':
            seconds=command['seconds'];assert type(seconds) is int and 0<=seconds<=10000
            with fixture.connect() as con:con.execute("UPDATE localro.runs SET started=now()-(%s * interval '1 second') WHERE account=ANY(%s)",(seconds,fixture.ids))
            print(json.dumps({'aged':True}),flush=True)
finally:
    if fixture.ids:
        with fixture.connect() as con:
            keys=[r['group_id'] for r in con.execute('SELECT DISTINCT group_id FROM localro.probability_group_members WHERE account=ANY(%s)',(fixture.ids,))]
            con.execute('DELETE FROM localro.probability_group_members WHERE group_id=ANY(%s)',(keys,))
            con.execute('DELETE FROM localro.probability_groups WHERE id=ANY(%s)',(keys,))
    fixture.close()

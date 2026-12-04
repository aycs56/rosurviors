"""Private child pipe for tower browser QA; ephemeral credentials stay in pipe."""
import json
import os
from pathlib import Path
import runpy
import sys
ROOT=Path(__file__).resolve().parents[1]
os.environ['QA_DATABASE_URL']=(ROOT/'var/qa-postgres/dsn').read_text().strip()
os.environ['QA_PLAYER_UI']='1'
os.environ.setdefault('COFFEE_ENGINE_PATH',str(ROOT/'var/qa-tower-guardian-build/native-engine.mjs'))
Fixture=runpy.run_path(str(ROOT/'scripts/test-admin-integration.py'))['IntegrationFixture']
fixture=Fixture()
try:
    ready=fixture.start()
    report_root=Path(os.environ.get('TOWER_QA_REPORT_ROOT',str(ROOT/'var/tower-guardian-test'))).resolve()
    if not report_root.is_relative_to(ROOT/'var'):raise RuntimeError('QA reports must remain under var')
    report_root.mkdir(parents=True,exist_ok=True)
    owner=report_root/('ui-owner-'+fixture.prefix+'.json')
    owner.write_text(json.dumps({'ids':fixture.ids,'entries':fixture.entry_ids,'actors':fixture.actor_ids,'temp':fixture.temporary.name,'cleaned':False}),encoding='utf8')
    print(json.dumps(ready),flush=True)
    for line in sys.stdin:
        body=json.loads(line)
        if body['action']=='stop':break
        if body['action']=='seed':
            from psycopg.types.json import Jsonb
            doc=body['doc']
            with fixture.connect() as con:
                con.execute('DELETE FROM localro.tower_runs WHERE account=%s',(fixture.ids[0],))
                con.execute('UPDATE localro.accounts SET doc=%s,rev=rev+1 WHERE id=%s',(Jsonb(doc),fixture.ids[0]))
                for floor in body.get('floors',[]):
                    assert floor['key'].startswith('tower-floor:')
                    con.execute('INSERT INTO localro.services(account,key,value) VALUES(%s,%s,%s) ON CONFLICT(account,key) DO UPDATE SET value=EXCLUDED.value',(fixture.ids[0],floor['key'],Jsonb(floor['value'])))
            reply={'ok':True}
        elif body['action']=='records':
            with fixture.connect() as con:
                rows=con.execute('SELECT character_id,wave,status,checkpoint,config,jsonb_array_length(packets) AS packets FROM localro.tower_runs WHERE account=%s ORDER BY created_at',(fixture.ids[0],)).fetchall()
            reply={'rows':rows}
        else:reply=fixture.command(body)
        print(json.dumps(reply),flush=True)
finally:
    fixture.close()
    if 'owner' in globals():owner.write_text(json.dumps({'cleaned':True}),encoding='utf8')

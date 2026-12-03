"""Settle actual full native stage outputs through the original API and QA PG."""
import copy
import hashlib
import json
import math
import os
from pathlib import Path
import secrets
import sys
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
work = ROOT/'var/extended-stage-test'
os.environ['DATABASE_URL'] = (ROOT/'var/qa-postgres/dsn').read_text().strip()
os.environ['PATH'] = str(ROOT/'var/runtime/node-v24.19.0-win-x64')+os.pathsep+os.environ['PATH']
engine = Path(os.environ['COFFEE_ENGINE_PATH']).resolve(strict=True)
assert engine.is_relative_to(ROOT/'var/qa-extended-stage-build')
import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb
import standalone as server

def connect():
    return psycopg.connect(os.environ['DATABASE_URL'], row_factory=dict_row, connect_timeout=3)

with connect() as con:
    assert con.execute('SELECT current_database() AS db,inet_server_port() AS port').fetchone() == {'db':'coffee_access_qa','port':55432}
token = secrets.token_urlsafe(32)
with connect() as con:
    account = con.execute('INSERT INTO localro.accounts(name,password_hash,doc) VALUES(%s,%s,%s) RETURNING id', ('qastages_'+secrets.token_hex(5), server.password_hash(secrets.token_urlsafe(24)), Jsonb({}))).fetchone()['id']
    con.execute('INSERT INTO localro.sessions(token,account) VALUES(%s,%s)', (hashlib.sha256(token.encode()).hexdigest(), account))

def api(action, body=None):
    return server.dispatch('GET' if body is None else 'PUT' if action=='save' else 'POST', action, body or {}, token)

def save(doc, run=None):
    current = api('save')
    return api('save', {'rev':current['rev'],'wid':secrets.token_hex(12),'doc':doc, **({'run':run} if run else {})})

report = []
try:
    docs = json.loads((work/'docs.json').read_text())
    runs = json.loads((work/'native.json').read_text())['report']
    assert len(runs) == 60, 'Wait for all five jobs and normal/rare/T3 cases to complete'
    for result in runs:
        assert result['won'] and result['damage'] > 0 and result['kills'] > 0
        before = result.get('before', docs[result['job']])
        with connect() as con:
            con.execute('UPDATE localro.accounts SET doc=%s,rev=rev+1 WHERE id=%s', (Jsonb(before), account))
        key = secrets.token_hex(12)
        run = api('run', {'stage':result['stage'],'char':json.loads(before['characters.v1'])[0]['id'],'key':key,'sl':True, **({'t3':15} if result['t3'] else {})})['run']
        if result['rare']:
            with patch.object(server.secrets, 'randbelow', return_value=0):
                rare = api('rare', {'run':run})
            assert rare.get('ok') or rare.get('rare'), rare
        with connect() as con:
            con.execute("UPDATE localro.runs SET started=now()-(%s * interval '1 second') WHERE account=%s AND id=%s", (math.ceil(result['time'])+10,account,run))
        save(result['next'], run)
        body = {'op':'loot','key':key,'kills':result['killsBy'],'secs':result['time'],'dr':result['drops'],'disc':result['disc']}
        first = api('op', body)
        again = api('op', body)
        assert again['again'] and first['granted'] == again['granted']
        saved = api('save')
        inv = json.loads(saved['doc']['account.v1'])['inventory']
        old = json.loads(before['account.v1'])['inventory']
        assert len(inv) == len(old)+len(first['granted']['gear'])
        assert all(any(item['uid']==gear['uid'] for item in inv) for gear in first['granted']['gear'])
        char = json.loads(saved['doc']['characters.v1'])[0]
        assert result['stage'] in char['stagesCleared']
        save(saved['doc'])
        assert api('save')['doc'] == saved['doc']
        assert api('run', {'stage':'prontera','char':char['id'],'key':secrets.token_hex(12),'sl':True})['run']
        row = {key:result[key] for key in ('job','stage','rare','t3','time','kills','mvps')}
        row.update(gear=len(first['granted']['gear']),granted=first['granted'],saved=True,retryOnce=True,nextRun=True)
        report.append(row)
        print(json.dumps({k:row[k] for k in ('job','stage','rare','t3','gear','saved')}), flush=True)
    (work/'settlement.json').write_text(json.dumps({'ok':True,'report':report,'scope':'Original API and QA PostgreSQL settlement of actual native kills/drops and original qw records; QA run clock aged to match accelerated simulation; reward RNG unchanged.'}, ensure_ascii=False, indent=2), encoding='utf8')
finally:
    with connect() as con:
        for table in ('sessions','writes','migrations','services','runs'):
            con.execute(f'DELETE FROM localro.{table} WHERE account=%s', (account,))
        con.execute('DELETE FROM localro.accounts WHERE id=%s', (account,))

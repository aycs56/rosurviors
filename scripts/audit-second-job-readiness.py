"""Readiness audit against a guarded, disposable QA database, never production.

Run with the project Python. Existing contract tests are reused through the real
entrance middleware. No game code, live server or player saves are modified.
"""
import asyncio
import copy
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import secrets
import sys
import unittest
from urllib.error import HTTPError
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
os.environ['DATABASE_URL'] = (ROOT / 'var/qa-postgres/dsn').read_text().strip()
os.environ['PATH'] = str(ROOT / 'var/runtime/node-v24.19.0-win-x64') + os.pathsep + os.environ['PATH']
from aiohttp import web
from psycopg.types.json import Jsonb
import standalone
from access_web import GATE_KEY

PORT = 8897
ORIGIN = f'http://127.0.0.1:{PORT}'
PASSWORD = secrets.token_urlsafe(24)
report = {'scope': 'isolated QA only', 'database': 'coffee_access_qa', 'observations': [], 'audit_completed': False}
created = set()
cookie = None


def call(action, body=None, token=None, method=None):
    headers = {'Content-Type': 'application/json', 'Origin': ORIGIN, 'Cookie': cookie}
    if token:
        headers['x-session'] = token
    request = Request(ORIGIN + '/api/' + action,
                      data=None if body is None else json.dumps(body).encode(),
                      headers=headers, method=method or ('POST' if body is not None else 'GET'))
    try:
        with urlopen(request, timeout=40) as reply:
            return reply.status, json.load(reply)
    except HTTPError as error:
        return error.code, json.load(error)


def seed(doc):
    name = 'sjaudit' + secrets.token_hex(3)
    with standalone.connect() as con:
        aid = con.execute('INSERT INTO localro.accounts(name,password_hash,doc) VALUES(%s,%s,%s) RETURNING id',
                          (name, standalone.password_hash(PASSWORD), Jsonb(doc))).fetchone()['id']
    created.add(aid)
    status, state = call('login', {'name': name, 'password': PASSWORD})
    assert status == 200, state
    return state


def save(state, doc, **extra):
    return call('save', {'rev': state['rev'], 'doc': doc,
                        'wid': 'audit-' + secrets.token_hex(12), **extra}, state['token'], 'PUT')


def observation(name, status, **details):
    report['observations'].append({'case': name, 'http_status': status, **details})


def persisted_character(state, cid):
    status, reply = call('save', token=state['token'])
    assert status == 200, reply
    character = next(c for c in json.loads(reply['doc']['characters.v1']) if c['id'] == cid)
    return {key: character[key] for key in ('id', 'job', 'jobLevel', 'jobExp')}


def execute(base_doc):
    spec = importlib.util.spec_from_file_location('second_job_contracts', ROOT / 'scripts/test-second-jobs.py')
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    module.call = call
    suite = unittest.defaultTestLoader.loadTestsFromTestCase(module.SecondJobs)
    result = unittest.TextTestRunner(verbosity=2).run(suite)
    report['existing_contracts'] = {'run': result.testsRun, 'failures': len(result.failures), 'errors': len(result.errors)}

    # Two owned first-job characters. Neither has entered or cleared the castle.
    doc = copy.deepcopy(base_doc)
    first = json.loads(doc['characters.v1'])[0]
    first.update(id='audit-mage-a', job='mage', level=50, jobLevel=50, jobExp=0,
                 talents={}, equipped={}, stagesCleared=[])
    for key in ('promotion', 'spec', 'localSecondJob'):
        first.pop(key, None)
    second = copy.deepcopy(first)
    second.update(id='audit-mage-b', slot=1)
    doc['characters.v1'] = json.dumps([first, second])

    # Control: no run receipt must be rejected.
    state = seed(doc)
    promoted = copy.deepcopy(doc)
    candidates = json.loads(promoted['characters.v1'])
    candidates[1].update(promotion='wizard', stagesCleared=['prt_castle'])
    promoted['characters.v1'] = json.dumps(candidates)
    promoted = standalone.native(promoted, {'op': 'secondJobsMigrate'})['doc']
    status, _ = save(state, promoted)
    observation('promotion_without_receipt_control', status, expected_status=400)

    # A run for character A must not authorize conversion of character B.
    status, run = call('run', {'stage': 'prt_castle', 'char': first['id'], 'key': 'audit-castle'}, state['token'])
    assert status == 200, run
    status, _ = save(state, promoted, run=run['run'])
    observation('promotion_with_other_character_unfinished_castle', status, expected_status=400,
                proof_character='audit-mage-a', changed_character='audit-mage-b', combat_performed=False,
                persisted=persisted_character(state, second['id']))

    # A newly created, unfinished castle run is insufficient proof of victory.
    state = seed(doc)
    status, run = call('run', {'stage': 'prt_castle', 'char': second['id'], 'key': 'audit-unfinished'}, state['token'])
    assert status == 200, run
    status, _ = save(state, promoted, run=run['run'])
    observation('promotion_with_own_unfinished_castle', status, expected_status=400, combat_performed=False,
                persisted=persisted_character(state, second['id']))

    # Rank-2 job experience must be bounded by authoritative results.
    state = seed(promoted)
    status, run = call('run', {'stage': 'prontera', 'char': first['id'], 'key': 'audit-growth'}, state['token'])
    assert status == 200, run
    forged = copy.deepcopy(state['doc'])
    characters = json.loads(forged['characters.v1'])
    characters[1].update(jobLevel=50, jobExp=0)
    forged['characters.v1'] = json.dumps(characters)
    status, _ = save(state, forged, run=run['run'])
    observation('job_level_1_to_50_with_other_character_unfinished_run', status, expected_status=400,
                combat_performed=False, from_job_level=1, to_job_level=50,
                persisted=persisted_character(state, second['id']))

    # Run creation should enforce the displayed castle prerequisites.
    low_doc = copy.deepcopy(doc)
    low = copy.deepcopy(first)
    low.update(level=1, jobLevel=1)
    low_doc['characters.v1'] = json.dumps([low])
    state = seed(low_doc)
    status, _ = call('run', {'stage': 'prt_castle', 'char': low['id'], 'key': 'audit-low-castle'}, state['token'])
    observation('castle_run_created_at_job_level_1', status, expected_status=400)


async def main():
    global cookie
    with standalone.connect() as con:
        actual = con.execute('SELECT current_database() AS name, inet_server_port() AS port').fetchone()
        if actual != {'name': 'coffee_access_qa', 'port': 55432}:
            raise RuntimeError('Refusing non-QA database before mutations')
        before = {r['id'] for r in con.execute('SELECT id FROM localro.accounts').fetchall()}
        fixture = con.execute("SELECT doc FROM localro.accounts WHERE name='qa_play2026'").fetchone()
        if not fixture or not json.loads(fixture['doc'].get('characters.v1', '[]')):
            raise RuntimeError('QA starter character fixture missing')
        if con.execute("SELECT 1 FROM localro.accounts WHERE name='coffeeqa1202'").fetchone():
            raise RuntimeError('Legacy test fixture already exists; refusing to overwrite')
        base_doc = {k: v for k, v in fixture['doc'].items() if not k.startswith('run.')}
        aid = con.execute('INSERT INTO localro.accounts(name,password_hash,doc) VALUES(%s,%s,%s) RETURNING id',
                          ('coffeeqa1202', standalone.password_hash(PASSWORD), Jsonb(base_doc))).fetchone()['id']
        created.add(aid)
    runner = web.AppRunner(standalone.create_app(), access_log=None)
    entrance = None
    try:
        await runner.setup()
        await web.TCPSite(runner, '127.0.0.1', PORT).start()
        store = runner.app[GATE_KEY].store
        entrance = await asyncio.to_thread(store.create, 'sjaudit_' + secrets.token_hex(3), PASSWORD)
        token = await asyncio.to_thread(store.login, entrance['name'], PASSWORD)
        cookie = 'coffee_access=' + token
        await asyncio.to_thread(execute, base_doc)
        report['audit_completed'] = True
    finally:
        await runner.cleanup()
        with standalone.connect() as con:
            # Exact IDs allocated by this process or the two known legacy test cases.
            rows = con.execute("SELECT id FROM localro.accounts WHERE name LIKE 'sjqa%' OR name LIKE 'sjcastle%'").fetchall()
            created.update(r['id'] for r in rows if r['id'] not in before)
            for table in ('migrations', 'sessions', 'writes', 'runs', 'names', 'tower_runs', 'services'):
                con.execute(f'DELETE FROM localro.{table} WHERE account = ANY(%s)', (list(created),))
            con.execute('DELETE FROM localro.accounts WHERE id = ANY(%s)', (list(created),))
            if entrance:
                con.execute('DELETE FROM local_access.accounts WHERE id=%s', (entrance['id'],))
            after = {r['id'] for r in con.execute('SELECT id FROM localro.accounts').fetchall()}
            report['qa_accounts_restored'] = after == before
        contracts = report.get('existing_contracts', {})
        failures = any(x['http_status'] != x['expected_status'] for x in report['observations'])
        if not report['audit_completed']:
            report['readiness'] = 'incomplete'
        elif failures or contracts.get('run') != 6 or contracts.get('failures') or contracts.get('errors'):
            report['readiness'] = 'blocked'
        else:
            report['readiness'] = 'requires_gameplay_acceptance'
        report['source_sha256'] = {name: hashlib.sha256((ROOT / name).read_bytes()).hexdigest()
                                   for name in ('standalone.py', 'scripts/native-api.js', 'scripts/second-jobs.js',
                                                'scripts/prepare-client.py', 'native-engine.mjs',
                                                'client/build/soul_linker-B1Cg7XXW.js')}
        output = ROOT / 'docs/ai-team/evidence/second-job-http-audit.json'
        output.parent.mkdir(parents=True, exist_ok=True)
        output.write_text(json.dumps(report, indent=2) + '\n', encoding='utf8')
        print(json.dumps(report, indent=2))


if __name__ == '__main__':
    asyncio.run(main())

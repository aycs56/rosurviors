"""Real HTTP/WS contracts for the shipped client's lobby and Kafra protocols."""
import asyncio
import copy
import json
import os
from pathlib import Path
import secrets
import sys
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from aiohttp import CookieJar, WSMsgType
from aiohttp.test_utils import TestClient, TestServer
import psycopg
from psycopg.types.json import Jsonb


@unittest.skipUnless(os.environ.get('QA_DATABASE_URL'), 'isolated PostgreSQL not configured')
class SocialPresets(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        os.environ['DATABASE_URL'] = os.environ['QA_DATABASE_URL']
        os.environ['COFFEE_PUBLIC_ORIGIN'] = 'https://games.example.test'
        os.environ['PATH'] = str(ROOT / 'var/runtime/node-v24.19.0-win-x64') + os.pathsep + os.environ['PATH']
        import psycopg
        with psycopg.connect(os.environ['QA_DATABASE_URL']) as con:
            self.assertEqual(con.execute('SELECT current_database(),inet_server_port()').fetchone(), ('coffee_access_qa', 55432))
        import standalone
        standalone.DSN = os.environ['DATABASE_URL']
        # Each case creates a new application; isolate process-global login
        # throttling so the fixture's own logins cannot exhaust later cases.
        standalone.limits.clear()
        self.backend = standalone
        self.app = await asyncio.to_thread(standalone.create_app)
        from access_web import GATE_KEY
        self.store = self.app[GATE_KEY].store
        self.entry = await asyncio.to_thread(self.store.create, 'qamp_' + secrets.token_hex(4), secrets.token_urlsafe(20))
        # A real private entrance session is used for every HTTP/WS request.
        self.entry_token = secrets.token_urlsafe(32)
        self.ids = []
        self.sockets = []
        self.addAsyncCleanup(self.cleanup)
        with standalone.connect() as con:
            con.execute('INSERT INTO local_access.sessions(token,account) VALUES(%s,%s)', (self.store.digest(self.entry_token), self.entry['id']))
            fixture = con.execute("SELECT doc FROM localro.accounts WHERE name='qa_play2026'").fetchone()
            self.assertIsNotNone(fixture, 'Existing QA starter fixture required')
            self.doc = copy.deepcopy(fixture['doc'])
        self.client = TestClient(TestServer(self.app), cookie_jar=CookieJar(unsafe=True))
        await self.client.start_server()
        self.origin = str(self.client.make_url('/')).rstrip('/')
        self.client.session.cookie_jar.update_cookies({'coffee_access': self.entry_token})
        self.users = [await self.make_user(label) for label in ('Alpha', 'Bravo')]

    async def make_user(self, label):
        doc = copy.deepcopy(self.doc)
        character = json.loads(doc['characters.v1'])[0]
        character.update(name='QA' + label, slot=0)
        doc['characters.v1'] = json.dumps([character])
        name = 'qamp' + secrets.token_hex(4)
        password = secrets.token_urlsafe(20)
        with self.backend.connect() as con:
            aid = con.execute('INSERT INTO localro.accounts(name,password_hash,doc) VALUES(%s,%s,%s) RETURNING id',
                              (name, self.backend.password_hash(password), Jsonb(doc))).fetchone()['id']
            self.ids.append(aid)
        response = await self.client.post('/api/login', json={'name': name, 'password': password}, headers={'Origin': self.origin})
        self.assertEqual(response.status, 200)
        reply = await response.json()
        return {'id': aid, 'token': reply['token'], 'character': character, 'name': name}

    async def cleanup(self):
        for ws in getattr(self, 'sockets', []):
            await ws.close()
        if hasattr(self, 'client'):
            await self.client.close()
        if hasattr(self, 'backend'):
            with self.backend.connect() as con:
                identity = con.execute('SELECT current_database() AS db,inet_server_port() AS port').fetchone()
                if identity != {'db': 'coffee_access_qa', 'port': 55432}:
                    raise RuntimeError('Refusing cleanup outside isolated QA database')
                groups = [row['group_id'] for row in con.execute(
                    'SELECT DISTINCT group_id FROM localro.probability_group_members WHERE account=ANY(%s)', (self.ids,)).fetchall()]
                con.execute('DELETE FROM localro.probability_group_members WHERE account=ANY(%s)', (self.ids,))
                con.execute('DELETE FROM localro.probability_groups WHERE id=ANY(%s)', (groups,))
                for table in ('sessions', 'runs', 'writes', 'migrations', 'services', 'names', 'tower_runs'):
                    con.execute(f'DELETE FROM localro.{table} WHERE account = ANY(%s)', (self.ids,))
                con.execute('DELETE FROM localro.accounts WHERE id = ANY(%s)', (self.ids,))
                con.execute('DELETE FROM local_access.accounts WHERE id=%s', (self.entry['id'],))

    async def api(self, action, body=None, user=0):
        method = self.client.post if body is not None else self.client.get
        kwargs = {'headers': {'Origin': self.origin, 'x-session': self.users[user]['token']}}
        if body is not None:
            kwargs['json'] = body
        response = await method('/api/' + action, **kwargs)
        return response.status, await response.json()

    async def lobby(self, user=0):
        u = self.users[user]
        ws = await self.client.ws_connect('/ws', headers={'Origin': self.origin})
        self.sockets.append(ws)
        await ws.send_json({'t': 'hello', 'token': u['token'], 'name': u['character']['name'],
                            'look': {'job': 'swordsman', 'gender': 'm', 'hair': 0, 'hairColor': 0, 'cloth': 0, 'equip': {}},
                            'x': 0, 'y': 0, 'f': 0, 'key': 'test-' + str(u['id'])})
        welcome = await self.message(ws, 'welcome')
        return ws, welcome

    async def message(self, ws, kind, timeout=2, predicate=lambda value: True):
        async def find():
            while True:
                msg = await ws.receive()
                self.assertEqual(msg.type, WSMsgType.TEXT, 'Socket closed before ' + kind)
                value = json.loads(msg.data)
                if value.get('t') == kind and predicate(value):
                    return value
        try:
            return await asyncio.wait_for(find(), timeout)
        except asyncio.TimeoutError:
            self.fail('Server did not send ' + kind)

    async def test_empty_presets_are_a_sparse_list(self):
        cid = self.users[0]['character']['id']
        status, reply = await self.api('presets?char=' + cid)
        self.assertEqual(status, 200)
        self.assertEqual(reply['presets'], [], 'Client iterates records and accesses .slot; null entries crash it')

    async def test_presets_save_reopen_rename_clear_and_ownership(self):
        cid = self.users[0]['character']['id']
        data = {'v': 1, 'j': 'swordsman', 's': [1, 1, 1, 1, 1, 1], 't': {}, 'e': {}, 'c': {}, 'd': 0, 'w': {}}
        self.assertEqual((await self.api('presets/save', {'char': cid, 'slot': 2, 'data': data}))[0], 200)
        status, result = await self.api('presets?char=' + cid)
        self.assertEqual(status, 200)
        self.assertEqual(len(result['presets']), 1)
        self.assertEqual(result['presets'][0]['slot'], 2)
        self.assertEqual(result['presets'][0]['data'], data)
        self.assertEqual((await self.api('presets/rename', {'char': cid, 'slot': 2, 'name': 'QA loadout'}))[0], 200)
        self.assertEqual((await self.api('presets?char=' + cid))[1]['presets'][0]['name'], 'QA loadout')
        self.assertEqual((await self.api('presets?char=' + cid, user=1))[1]['presets'], [])
        self.assertEqual((await self.api('presets/save', {'char': 'foreign', 'slot': 2, 'data': data}))[0], 404)
        self.assertEqual((await self.api('presets/save', {'char': cid, 'slot': 2, 'data': None}))[0], 200)
        self.assertEqual((await self.api('presets?char=' + cid))[1]['presets'], [])

    async def test_lobbies_have_selectable_online_state(self):
        # The shipped client fetches this before/without a game x-session.
        response = await self.client.get('/api/lobbies')
        self.assertEqual(response.status, 200)
        reply = await response.json()
        lobby = reply['lobbies'][0]
        self.assertIs(lobby.get('up'), True)
        self.assertEqual(lobby.get('state'), 'normal')
        self.client.session.cookie_jar.clear()
        self.assertEqual((await self.client.get('/api/lobbies')).status, 401)

    async def test_character_creation_resumes_own_unsaved_name_reservation(self):
        name = 'QA' + secrets.token_hex(4)
        original = secrets.token_hex(12)
        retry = secrets.token_hex(12)
        self.assertEqual((await self.api('name', {'name': name, 'char': original}))[0], 200)
        self.assertEqual((await self.api('name', {'name': name, 'char': retry}, user=1))[0], 409)
        self.assertEqual((await self.api('name', {'name': name, 'char': retry}))[0], 409)
        resume = {'name': name, 'char': retry, 'resume': True}
        self.assertEqual((await self.api('name', resume, user=1))[0], 409)
        self.assertEqual(await self.api('name', resume), (200, {'ok': True}))

        status, saved = await self.api('save')
        self.assertEqual(status, 200)
        characters = json.loads(saved['doc']['characters.v1'])
        self.assertNotIn(original, {character['id'] for character in characters})
        async def save_new_character(cid):
            next_characters = [*characters, {'id': cid, 'name': name, 'job': 'ninja', 'slot': 1}]
            return await self.client.put('/api/save', headers={'Origin': self.origin, 'x-session': self.users[0]['token']}, json={
                'rev': saved['rev'], 'wid': secrets.token_hex(12), 'patch': {'characters.v1': json.dumps(next_characters)},
            })

        self.assertEqual((await save_new_character(original)).status, 409)
        self.assertEqual((await save_new_character(retry)).status, 200)
        self.assertEqual((await self.api('name', resume | {'char': secrets.token_hex(12)}))[0], 409)

    async def test_channels_use_client_tuple_contract(self):
        ws, _ = await self.lobby()
        await ws.send_json({'t': 'channels'})
        reply = await self.message(ws, 'channels')
        self.assertTrue(all(isinstance(x, list) and len(x) == 2 for x in reply['c']))

    async def test_temporary_database_connection_failure_keeps_active_socket(self):
        ws, _ = await self.lobby()
        failures = iter([True])
        connect = psycopg.connect

        def connect_after_one_failure(*args, **kwargs):
            if next(failures, False):
                raise psycopg.OperationalError('temporary failure opening the database connection')
            return connect(*args, **kwargs)

        # Exercise a real query after the bounded WebSocket check cache expires.
        await asyncio.sleep(.3)
        with patch.object(psycopg, 'connect', connect_after_one_failure):
            await ws.send_json({'t': 'channels'})
            reply = await self.message(ws, 'channels')
            self.assertEqual(reply['me'], 1)

        # A sustained database failure must still prevent delivery.
        await asyncio.sleep(.3)
        with patch.object(psycopg, 'connect', side_effect=psycopg.OperationalError('database unavailable')) as connection:
            await ws.send_json({'t': 'channels'})
            closed = await asyncio.wait_for(ws.receive(), 3)
            self.assertEqual(closed.type, WSMsgType.CLOSE)
            self.assertEqual(closed.data, 1008)
            self.assertEqual(connection.call_count, 2)

    async def test_two_players_see_each_other(self):
        first, welcome_a = await self.lobby()
        _, welcome_b = await self.lobby(1)
        self.assertTrue(any(p['id'] == welcome_a['id'] for p in welcome_b['players']), 'Second player sees no first player')
        joined = await self.message(first, 'join')
        self.assertEqual(joined['p']['id'], welcome_b['id'])

    async def group(self):
        a, wa = await self.lobby()
        b, wb = await self.lobby(1)
        await a.send_json({'t': 'partyInvite', 'id': wb['id']})
        ask = await self.message(b, 'partyAsk')
        self.assertEqual(ask['id'], wa['id'])
        await b.send_json({'t': 'partyReply', 'ok': True})
        both = lambda r: r.get('p') and len(r['p']['members']) == 2
        pa = await self.message(a, 'party', predicate=both)
        pb = await self.message(b, 'party', predicate=both)
        self.assertEqual(pa['p']['leader'], pa['p']['me'])
        self.assertNotEqual(pa['p']['me'], pb['p']['me'])
        return a, b, pa['p']['me'], pb['p']['me']

    async def run_socket(self, user):
        u = self.users[user]
        ws = await self.client.ws_connect('/ws-run', headers={'Origin': self.origin})
        self.sockets.append(ws)
        await ws.send_json({'t': 'hello', 'v': 16, 'token': u['token'], 'name': u['character']['name'],
                            'look': {'job': 'swordsman', 'gender': 'm', 'equip': {}}, 'run': True, 'hm': True})
        return ws, await self.message(ws, 'runWelcome')

    async def test_party_invite_decline_accept_and_leader_permissions(self):
        a, b, ma, mb = await self.group()
        await b.send_json({'t': 'partyKick', 'mid': ma})
        self.assertEqual((await self.message(b, 'partyErr'))['why'], 'notLeader')
        await a.send_json({'t': 'partyLead', 'mid': mb})
        await self.message(b, 'party', predicate=lambda v: v.get('p', {}).get('leader') == mb)
        await b.send_json({'t': 'partyKick', 'mid': ma})
        await self.message(a, 'party', predicate=lambda v: v.get('p') is None)

    async def test_party_enters_shared_run_relays_and_elects_new_host(self):
        a, b, ma, mb = await self.group()
        await a.send_json({'t': 'partyGo', 'trip': {'stage': 'prontera', 'diff': {}}})
        check = await self.message(b, 'partyCheck')
        self.assertEqual(check['ready'], [ma])
        await b.send_json({'t': 'partyReady', 'ok': True})
        start_a, start_b = await self.message(a, 'partyStart'), await self.message(b, 'partyStart')
        self.assertEqual(start_a['trip'], start_b['trip'])
        await a.close()
        await b.close()
        ra, wa = await self.run_socket(0)
        rb, wb = await self.run_socket(1)
        self.assertEqual(wa['me'], ma)
        self.assertEqual(wb['me'], mb)
        self.assertEqual(wa['host'], ma)
        self.assertEqual(wb['host'], ma)
        self.assertTrue(any(m['mid'] == ma for m in wb['mates']))
        await self.message(ra, 'runJoin')
        packet = {'k': 'go', 'secs': 3}
        await ra.send_json({'t': 'run', 'from': 99999, 'd': packet})
        delivered = await self.message(rb, 'run')
        self.assertEqual(delivered, {'t': 'run', 'from': ma, 'd': packet})
        await ra.close()
        try:
            self.assertEqual((await self.message(rb, 'runHost'))['mid'], mb)
        except AssertionError:
            from social import SOCIAL_KEY
            print('HOST_DIAGNOSTIC', [{'host': r.host, 'peers': list(r.peers)} for r in self.app[SOCIAL_KEY].rooms.values()])
            raise
        ra2, rejoined = await self.run_socket(0)
        self.assertEqual(rejoined['me'], ma)
        self.assertEqual(rejoined['host'], mb)
        self.assertEqual((await self.message(rb, 'runJoin'))['m']['mid'], ma)

    async def test_solo_runs_are_isolated(self):
        a, wa = await self.run_socket(0)
        b, wb = await self.run_socket(1)
        self.assertEqual(wa['mates'], [])
        self.assertEqual(wb['mates'], [])
        await a.send_json({'t': 'run', 'd': {'k': 'go', 'secs': 3}})
        with self.assertRaises(asyncio.TimeoutError):
            await asyncio.wait_for(b.receive(), 0.15)

    async def test_movement_chat_and_channel_isolation(self):
        a, wa = await self.lobby()
        b, wb = await self.lobby(1)
        await b.send_json({'t': 'move', 'x': 100, 'y': 125, 'f': 256})
        self.assertEqual((await self.message(a, 'moves'))['m'], [[wb['id'], 100, 125, 256]])
        await a.send_json({'t': 'chat', 'ch': 'local', 'text': 'QA hello'})
        self.assertEqual((await self.message(b, 'chat'))['name'], 'QAAlpha')
        await b.send_json({'t': 'hop', 'n': 2})
        self.assertEqual((await self.message(b, 'welcome'))['players'], [])
        self.assertEqual((await self.message(a, 'leave'))['id'], wb['id'])
        await b.send_json({'t': 'channels'})
        self.assertEqual((await self.message(b, 'channels'))['me'], 2)

    async def test_unsolicited_party_accept_and_foreign_character_are_rejected(self):
        a, _ = await self.lobby()
        await a.send_json({'t': 'partyReply', 'ok': True})
        self.assertEqual((await self.message(a, 'partyErr'))['why'], 'timeout')
        ws = await self.client.ws_connect('/ws', headers={'Origin': self.origin})
        self.sockets.append(ws)
        await ws.send_json({'t': 'hello', 'token': self.users[0]['token'], 'name': 'QABravo', 'look': {}})
        self.assertIn((await ws.receive()).type, (WSMsgType.CLOSE, WSMsgType.CLOSED))

    async def test_member_cannot_impersonate_host_or_join_unrelated_room(self):
        a, b, ma, mb = await self.group()
        await a.send_json({'t': 'partyGo', 'trip': {'stage': 'prontera', 'diff': {}}})
        await self.message(b, 'partyCheck')
        await b.send_json({'t': 'partyReady', 'ok': True})
        await self.message(a, 'partyStart')
        await self.message(b, 'partyStart')
        await a.close()
        await b.close()
        ra, _ = await self.run_socket(0)
        rb, _ = await self.run_socket(1)
        await self.message(ra, 'runJoin')
        await rb.send_json({'t': 'run', 'from': ma, 'd': {'k': 'over', 'win': True}})
        with self.assertRaises(asyncio.TimeoutError):
            await asyncio.wait_for(ra.receive(), 0.15)
        self.users.append(await self.make_user('Charlie'))
        rc, wc = await self.run_socket(2)
        self.assertEqual(wc['mates'], [])
        await ra.send_json({'t': 'run', 'd': {'k': 'go', 'secs': 3}})
        self.assertEqual((await self.message(rb, 'run'))['from'], ma)
        with self.assertRaises(asyncio.TimeoutError):
            await asyncio.wait_for(rc.receive(), 0.15)

    async def test_kicking_active_host_revokes_socket_and_elects_remaining_member(self):
        a, b, ma, mb = await self.group()
        await a.send_json({'t': 'partyLead', 'mid': mb})
        await self.message(b, 'party', predicate=lambda v: v.get('p', {}).get('leader') == mb)
        await b.send_json({'t': 'partyGo', 'trip': {'stage': 'prontera', 'diff': {}}})
        await self.message(a, 'partyCheck')
        await a.send_json({'t': 'partyReady', 'ok': True})
        await self.message(a, 'partyStart')
        await self.message(b, 'partyStart')
        await a.close()
        await b.close()
        ra, _ = await self.run_socket(0)
        rb, _ = await self.run_socket(1)
        await self.message(ra, 'runJoin')
        leader, _ = await self.lobby(1)
        await leader.send_json({'t': 'partyKick', 'mid': ma})
        self.assertEqual((await self.message(rb, 'runHost'))['mid'], mb)
        closed = await asyncio.wait_for(ra.receive(), 2)
        self.assertIn(closed.type, (WSMsgType.CLOSE, WSMsgType.CLOSED))

    async def test_whisper_echo_names_recipient_and_marks_outgoing(self):
        a, _ = await self.lobby()
        b, _ = await self.lobby(1)
        await a.send_json({'t': 'whisper', 'to': 'QABravo', 'text': 'private QA'})
        incoming = await self.message(b, 'whisper')
        outgoing = await self.message(a, 'whisper')
        self.assertEqual(incoming['name'], 'QAAlpha')
        self.assertFalse(incoming.get('out', False))
        self.assertEqual(outgoing['name'], 'QABravo')
        self.assertTrue(outgoing.get('out'))

    async def test_concurrent_replacements_close_every_superseded_socket(self):
        from social import SOCIAL_KEY
        from access_web import GATE_KEY
        await self.lobby()
        hub = self.app[SOCIAL_KEY]
        original = hub.broadcast
        entered, release = asyncio.Event(), asyncio.Event()
        identity_done = asyncio.Event()
        loop = asyncio.get_running_loop()
        identity_calls = 0
        def known_identity(hello):
            nonlocal identity_calls
            identity_calls += 1
            if identity_calls == 2:
                loop.call_soon_threadsafe(identity_done.set)
            return self.users[0]['id'], self.users[0]['character']
        # Authentication has separate real-DB coverage; control registration
        # timing here so the race is reproducible rather than scheduler luck.
        hub.identity = known_identity
        async def delayed(peers, value, exclude=None):
            if value.get('t') == 'leave' and not entered.is_set():
                entered.set()
                await release.wait()
            await original(peers, value, exclude)
        hub.broadcast = delayed
        first = asyncio.create_task(self.lobby())
        await asyncio.wait_for(entered.wait(), 2)
        second = asyncio.create_task(self.lobby())
        try:
            await asyncio.wait_for(identity_done.wait(), 3)
            await asyncio.sleep(0.1)
        finally:
            release.set()
        await asyncio.gather(first, second)
        await asyncio.sleep(0.1)
        self.assertEqual(len(self.app[GATE_KEY].sockets), 1, 'Superseded socket remains online but cannot operate')


if __name__ == '__main__':
    unittest.main(verbosity=2)

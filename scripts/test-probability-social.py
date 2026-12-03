"""Isolated PostgreSQL + real HTTP/WS tests for frozen cooperative run rates.

Owns only its disposable players/groups and temporarily restores the QA rates row.
Run serially with other tests that change probability settings.
"""
import asyncio
import copy
import importlib.util
import json
import os
from pathlib import Path
import secrets
import sys
import threading
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from aiohttp import CookieJar, WSMsgType
from aiohttp.test_utils import TestClient, TestServer
from psycopg.conninfo import conninfo_to_dict
from psycopg.types.json import Jsonb

spec = importlib.util.spec_from_file_location('social_fixture', ROOT / 'scripts/test-social-presets.py')
helpers = importlib.util.module_from_spec(spec)
spec.loader.exec_module(helpers)


@unittest.skipUnless(os.environ.get('QA_DATABASE_URL'), 'isolated PostgreSQL not configured')
class ProbabilitySocial(unittest.IsolatedAsyncioTestCase):
    api = helpers.SocialPresets.api
    lobby = helpers.SocialPresets.lobby
    message = helpers.SocialPresets.message
    group = helpers.SocialPresets.group
    make_user = helpers.SocialPresets.make_user

    async def asyncSetUp(self):
        address = conninfo_to_dict(os.environ['QA_DATABASE_URL'])
        if (address.get('host') not in ('127.0.0.1', 'localhost') or
                address.get('port') != '55432' or address.get('dbname') != 'coffee_access_qa'):
            raise RuntimeError('Refusing any non-QA database address')
        # The fixture checks actual database identity before importing standalone.
        await helpers.SocialPresets.asyncSetUp(self)
        from probability_settings import ProbabilityStore
        self.rate_store = ProbabilityStore(self.backend.connect)
        from experience_settings import ExperienceStore
        self.experience_store = ExperienceStore(self.backend.connect)
        self.experience_before = self.experience_store.get()
        self.rate_actor = {'id': 987654321, 'name': 'qa_probability_social_' + secrets.token_hex(6)}
        with self.backend.connect() as con:
            self.rate_before = con.execute('SELECT * FROM localro.probability_settings WHERE singleton=1').fetchone()

    async def cleanup(self):
        for ws in getattr(self, 'sockets', []):
            await ws.close()
        if hasattr(self, 'client'):
            await self.client.close()
        if not hasattr(self, 'backend'):
            return
        with self.backend.connect() as con:
            identity = con.execute('SELECT current_database() AS db,inet_server_port() AS port').fetchone()
            if identity != {'db': 'coffee_access_qa', 'port': 55432}:
                raise RuntimeError('Refusing cleanup outside isolated QA database')
            ids = getattr(self, 'ids', [])
            groups = [row['group_id'] for row in con.execute(
                'SELECT DISTINCT group_id FROM localro.probability_group_members WHERE account=ANY(%s)', (ids,)).fetchall()]
            con.execute('DELETE FROM localro.probability_group_members WHERE account=ANY(%s)', (ids,))
            con.execute('DELETE FROM localro.probability_groups WHERE id=ANY(%s)', (groups,))
            for table in ('sessions', 'runs', 'writes', 'migrations', 'services', 'names', 'tower_runs'):
                con.execute(f'DELETE FROM localro.{table} WHERE account=ANY(%s)', (ids,))
            con.execute('DELETE FROM localro.accounts WHERE id=ANY(%s)', (ids,))
            if hasattr(self, 'entry'):
                con.execute('DELETE FROM local_access.accounts WHERE id=%s', (self.entry['id'],))
            if hasattr(self, 'rate_before'):
                old = self.rate_before
                con.execute('DELETE FROM localro.probability_audit WHERE actor_name=%s', (self.rate_actor['name'],))
                con.execute('UPDATE localro.probability_settings SET version=%s,values=%s,updated_by=%s,updated_at=%s WHERE singleton=1',
                            (old['version'], Jsonb(old['values']), old['updated_by'], old['updated_at']))
            if hasattr(self, 'experience_before'):
                old=self.experience_before
                con.execute('DELETE FROM localro.experience_audit WHERE actor_name=%s',(self.rate_actor['name'],))
                con.execute('UPDATE localro.experience_settings SET version=%s,values=%s,updated_by=%s,updated_at=%s WHERE singleton=1',(old['version'],Jsonb(old['values']),old['updatedBy'],old['updatedAt']))

    async def restart(self):
        """Rebuild the app and its SocialHub, preserving only the real QA database."""
        await self.client.close()
        self.backend.limits.clear()
        self.app = await asyncio.to_thread(self.backend.create_app)
        self.client = TestClient(TestServer(self.app), cookie_jar=CookieJar(unsafe=True))
        await self.client.start_server()
        self.origin = str(self.client.make_url('/')).rstrip('/')
        self.client.session.cookie_jar.update_cookies({'coffee_access': self.entry_token})

    async def start_party(self):
        a, b, ma, mb = await self.group()
        await a.send_json({'t': 'partyGo', 'trip': {'stage': 'prontera', 'diff': {}}})
        await self.message(b, 'partyCheck')
        await b.send_json({'t': 'partyReady', 'ok': True})
        first, second = await self.message(a, 'partyStart'), await self.message(b, 'partyStart')
        self.assertEqual(first['trip'], second['trip'])
        self.assertNotIn('gk', first['trip'], 'gk switches to a different unsupported cooperative loot protocol')
        return a, b, first['trip']

    def run_body(self, user, trip=None, **changes):
        body = {'stage': 'prontera', 'char': self.users[user]['character']['id'],
                'key': secrets.token_hex(12), 'mult': 1}
        if trip:
            body['probabilityGroup'] = trip['probabilityGroup']
        return body | changes

    async def run_socket(self, user, run_id, *, char=None, accepted=True):
        u = self.users[user]
        ws = await self.client.ws_connect('/ws-run', headers={'Origin': self.origin})
        self.sockets.append(ws)
        await ws.send_json({'t': 'hello', 'v': 16, 'token': u['token'],
                            'name': (char or u['character'])['name'], 'look': {'gender': 'm', 'equip': {}},
                            'run': True, 'runId': run_id, 'hm': True})
        if accepted:
            return ws, await self.message(ws, 'runWelcome')
        msg = await asyncio.wait_for(ws.receive(), 3)
        self.assertIn(msg.type, (WSMsgType.CLOSE, WSMsgType.CLOSED))
        self.assertEqual(ws.close_code, 1008)
        return ws, None

    async def change_rates(self):
        current = self.rate_store.get()
        values = dict(current['values'])
        values['drop.normalCard'] = 100 if values['drop.normalCard'] != 100 else 0
        saved = await asyncio.to_thread(self.rate_store.save, self.rate_actor,
                                        {'version': current['version'], 'values': values})
        xp=self.experience_store.get()
        self.experience_store.save(self.rate_actor,{'version':xp['version'],'values':{'base':2 if xp['values']['base']!=2 else 3,'job':4 if xp['values']['job']!=4 else 5}})
        from probability_settings import snapshot
        with self.backend.connect() as con:return snapshot(con)

    def own_groups(self):
        with self.backend.connect() as con:
            return con.execute('SELECT DISTINCT group_id FROM localro.probability_group_members WHERE account=ANY(%s)', (self.ids,)).fetchall()

    def recovery_body(self, user, trip, **changes):
        return {'op': 'runstate', 'probabilityGroup': trip['probabilityGroup'],
                'char': self.users[user]['character']['id'], 'stage': trip['stage']} | changes

    async def test_group_recovers_lost_start_response_without_any_client_run_identity(self):
        _, _, trip = await self.start_party()
        query = self.recovery_body(0, trip)
        status, unused = await self.api('op', query)
        self.assertEqual((status, unused), (200, {'s': 'new', 'run': None}))
        body = self.run_body(0, trip, sl=True)
        status, started = await self.api('run', body)
        self.assertEqual(status, 200)
        # The browser keeps only its already-persisted trip; discard the response
        # from the recovery request, including its run ID/key/world snapshot.
        await self.restart()
        status, recovered = await self.api('op', query)
        self.assertEqual(status, 200)
        self.assertEqual(recovered['s'], 'open')
        self.assertEqual(recovered['run'], started['run'])
        self.assertEqual(recovered['key'], body['key'])
        self.assertEqual(recovered['stage'], 'prontera')
        self.assertIs(recovered['sl'], True)
        self.assertEqual(recovered['cap'], started['cap'])
        self.assertEqual(recovered['probabilities'], trip['probabilities'])
        with self.backend.connect() as con:
            count = con.execute('SELECT count(*) AS n FROM localro.runs WHERE account=%s AND probability_group=%s',
                                (self.users[0]['id'], trip['probabilityGroup'])).fetchone()['n']
        self.assertEqual(count, 1, 'Recovery must not allocate a second run')

    async def test_tower_http_resume_retains_snapshot_and_replays_after_rate_edit_and_restart(self):
        user = self.users[0]
        with self.backend.connect() as con:
            row = con.execute('SELECT doc FROM localro.accounts WHERE id=%s', (user['id'],)).fetchone()
            doc = copy.deepcopy(row['doc'])
            character = json.loads(doc['characters.v1'])[0]
            character.update(promotion='knight', level=99, jobLevel=50,
                             mvpsDefeated=list(self.backend.RULES['monsters']))
            doc['characters.v1'] = json.dumps([character])
            con.execute('UPDATE localro.accounts SET doc=%s WHERE id=%s', (Jsonb(doc), user['id']))
        first = await self.client.ws_connect('/ws?endless=1', headers={'Origin': self.origin})
        self.sockets.append(first)
        await first.send_json({'t': 'start', 'token': user['token'], 'charId': character['id'], 'wave': 1})
        started = await self.message(first, 'started', timeout=25)
        original_rates = copy.deepcopy(started['probabilities'])
        packet = {'t': 'in', 'at': 0, 'runs': [0, 0, 30], 'from': 0, 'checks': [], 'picks': []}
        await first.send_json(packet)
        await first.send_json(packet)  # A real retransmission must not replay 60 ticks.
        await first.send_json({'t': 'ping'})
        await self.message(first, 'pong', timeout=25)
        with self.backend.connect() as con:
            persisted = con.execute('SELECT probabilities,packets,status FROM localro.tower_runs WHERE account=%s AND id=%s',
                                    (user['id'], started['run'])).fetchone()
        self.assertEqual(persisted['probabilities'], original_rates)
        self.assertEqual(persisted['packets'], [packet, packet])
        self.assertIsNone(persisted['status'])
        await first.close()
        current_rates = await self.change_rates()
        self.assertNotEqual(current_rates, original_rates)
        await self.restart()
        second = await self.client.ws_connect('/ws?endless=1', headers={'Origin': self.origin})
        self.sockets.append(second)
        await second.send_json({'t': 'resume', 'token': user['token'], 'run': started['run'], 'restore': True})
        resumed = await self.message(second, 'resumed', timeout=25)
        self.assertEqual(resumed['ticks'], 30)
        self.assertEqual(resumed['probabilities'], original_rates)
        restore = resumed['restore']
        self.assertEqual(restore['probabilities'], original_rates)
        self.assertEqual(restore['runs'], [0, 0, 30])
        self.assertEqual(restore['picks'], [])
        for key in ('run', 'char', 'seed', 'wave', 'last', 'best'):
            self.assertEqual(restore[key], started[key], key)
        # The recreated worker is live and accepts the next input offset.
        await second.send_json({'t': 'in', 'at': 30, 'runs': [0, 0, 1], 'from': 0, 'checks': [], 'picks': []})
        await second.send_json({'t': 'ping'})
        await self.message(second, 'pong', timeout=25)
        with self.backend.connect() as con:
            persisted = con.execute('SELECT probabilities,packets,status FROM localro.tower_runs WHERE account=%s AND id=%s',
                                    (user['id'], started['run'])).fetchone()
        self.assertEqual(persisted['probabilities'], original_rates)
        self.assertEqual(len(persisted['packets']), 3)
        self.assertIsNone(persisted['status'])

    async def test_group_recovery_rejects_expired_unused_ticket_and_identifies_completed_run(self):
        _, _, trip = await self.start_party()
        status, started = await self.api('run', self.run_body(0, trip, sl=True))
        self.assertEqual(status, 200)
        with self.backend.connect() as con:
            con.execute("UPDATE localro.probability_groups SET expires=now()-interval '1 minute' WHERE id=%s", (trip['probabilityGroup'],))
        self.assertEqual((await self.api('op', self.recovery_body(1, trip), user=1))[0], 403)
        status, active = await self.api('op', self.recovery_body(0, trip))
        self.assertEqual((status, active['s'], active['run']), (200, 'open', started['run']))
        with self.backend.connect() as con:
            con.execute('UPDATE localro.runs SET result=%s WHERE account=%s AND id=%s',
                        (Jsonb({'granted': {'gear': [], 'cards': [], 'eggs': []}}), self.users[0]['id'], started['run']))
        status, completed = await self.api('op', self.recovery_body(0, trip))
        self.assertEqual((status, completed['s']), (200, 'done'))

    async def test_shared_snapshot_survives_delayed_start_retry_and_app_restart(self):
        _, _, trip = await self.start_party()
        expected = copy.deepcopy(trip['probabilities'])
        first_body, second_body = self.run_body(0, trip), self.run_body(1, trip)
        status, first = await self.api('run', first_body)
        self.assertEqual(status, 200)
        current = await self.change_rates()
        self.assertNotEqual(current, expected)
        status, second = await self.api('run', second_body, user=1)
        self.assertEqual(status, 200)
        self.assertEqual(first['probabilities'], expected)
        self.assertEqual(second['probabilities'], expected)
        retry_status, retry = await self.api('run', first_body)
        self.assertEqual(retry_status, 200)
        self.assertEqual((retry['run'], retry['probabilities']), (first['run'], expected))
        status, solo = await self.api('run', self.run_body(0))
        self.assertEqual(status, 200)
        self.assertEqual(solo['probabilities'], current, 'The next independent run must use the edited version')
        await self.restart()
        status, recovered = await self.api('op', {'op': 'runstate', 'run': first['run'], 'probabilitySnapshot': True})
        self.assertEqual(status, 200)
        self.assertEqual(recovered['probabilities'], expected)
        ra, wa = await self.run_socket(0, first['run'])
        rb, wb = await self.run_socket(1, second['run'])
        self.assertEqual(wa['probabilities'], expected)
        self.assertEqual(wb['probabilities'], expected)
        self.assertEqual(wb['host'], wa['me'])
        self.assertIn(wa['me'], [mate['mid'] for mate in wb['mates']])
        await ra.send_json({'t': 'run', 'd': {'k': 'go', 'secs': 3}})
        self.assertEqual((await self.message(rb, 'run'))['from'], self.users[0]['id'])

    async def test_group_is_bound_to_account_character_stage_and_one_run(self):
        _, _, trip = await self.start_party()
        outsider = await self.make_user('Outsider')
        self.users.append(outsider)
        status, _ = await self.api('run', self.run_body(2, trip), user=2)
        self.assertEqual(status, 403)
        self.assertEqual((await self.api('op', self.recovery_body(2, trip), user=2))[0], 403)
        other_stage = next(stage for stage in self.backend.RULES['stages'] if stage != 'prontera')
        self.assertEqual((await self.api('run', self.run_body(0, trip, stage=other_stage)))[0], 403)
        self.assertEqual((await self.api('op', self.recovery_body(0, trip, stage=other_stage)))[0], 403)
        with self.backend.connect() as con:
            row = con.execute('SELECT doc FROM localro.accounts WHERE id=%s', (self.users[0]['id'],)).fetchone()
            doc = copy.deepcopy(row['doc'])
            chars = json.loads(doc['characters.v1'])
            other = copy.deepcopy(chars[0])
            other.update(id='qa-other-' + secrets.token_hex(4), name='QAOther', slot=1)
            doc['characters.v1'] = json.dumps(chars + [other])
            con.execute('UPDATE localro.accounts SET doc=%s WHERE id=%s', (Jsonb(doc), self.users[0]['id']))
        self.assertEqual((await self.api('run', self.run_body(0, trip, char=other['id'])))[0], 403)
        self.assertEqual((await self.api('op', self.recovery_body(0, trip, char=other['id'])))[0], 403)
        self.assertEqual((await self.api('run', self.run_body(0, trip, probabilityGroup='forged')))[0], 403)
        body = self.run_body(0, trip)
        status, valid = await self.api('run', body)
        self.assertEqual(status, 200)
        self.assertEqual((await self.api('run', self.run_body(0, trip)))[0], 403)
        self.assertEqual((await self.api('run', body))[0], 200)
        self.assertEqual((await self.api('op', {'op': 'runstate', 'run': valid['run'], 'probabilitySnapshot': True}, user=2))[0], 403)
        await self.run_socket(2, valid['run'], accepted=False)
        await self.run_socket(0, valid['run'], char=other, accepted=False)

    async def test_kick_before_http_start_revokes_unused_group_ticket(self):
        a, b, trip = await self.start_party()
        await a.send_json({'t': 'partyKick', 'mid': self.users[1]['id']})
        await self.message(b, 'party', predicate=lambda value: value.get('p') is None)
        await self.restart()
        self.assertEqual((await self.api('run', self.run_body(1, trip), user=1))[0], 403)
        self.assertEqual((await self.api('op', self.recovery_body(1, trip), user=1))[0], 403)

    async def departed_member_stays_revoked(self, kind):
        a, b, trip = await self.start_party()
        runs = []
        for user in range(2):
            status, result = await self.api('run', self.run_body(user, trip), user=user)
            self.assertEqual(status, 200)
            runs.append(result['run'])
        await self.run_socket(0, runs[0])
        rb, _ = await self.run_socket(1, runs[1])
        if kind == 'kick':
            await a.send_json({'t': 'partyKick', 'mid': self.users[1]['id']})
        else:
            await b.send_json({'t': 'partyLeave'})
        await self.message(b, 'party', predicate=lambda value: value.get('p') is None)
        while (message := await asyncio.wait_for(rb.receive(), 3)).type == WSMsgType.TEXT:
            pass
        self.assertIn(message.type, (WSMsgType.CLOSE, WSMsgType.CLOSED))
        await self.restart()
        _, welcome = await self.run_socket(0, runs[0])
        self.assertEqual(welcome['mates'], [])
        await self.run_socket(1, runs[1], accepted=False)
        self.assertEqual((await self.api('op', self.recovery_body(1, trip), user=1))[0], 403)
        status, receipt = await self.api('op', {'op': 'runstate', 'run': runs[1], 'probabilitySnapshot': True}, user=1)
        self.assertEqual(status, 200)
        self.assertEqual(receipt['probabilities'], trip['probabilities'], 'Leaving must not rewrite the existing run snapshot')

    async def test_kicked_active_member_cannot_rejoin_after_hub_rebuild(self):
        await self.departed_member_stays_revoked('kick')

    async def test_explicit_leave_cannot_rejoin_after_hub_rebuild(self):
        await self.departed_member_stays_revoked('leave')

    async def test_pending_snapshot_allows_only_one_launch_and_rejects_reproposal(self):
        import social
        a, b, _, _ = await self.group()
        await a.send_json({'t': 'partyGo', 'trip': {'stage': 'prontera', 'diff': {}}})
        await self.message(b, 'partyCheck')
        entered, release = threading.Event(), threading.Event()
        original = social.snapshot
        def delayed(con):
            entered.set()
            if not release.wait(5):
                raise RuntimeError('QA snapshot barrier timed out')
            return original(con)
        with patch.object(social, 'snapshot', delayed):
            try:
                await b.send_json({'t': 'partyReady', 'ok': True})
                self.assertTrue(await asyncio.to_thread(entered.wait, 3))
                await a.send_json({'t': 'partyGo', 'trip': {'stage': 'prontera', 'diff': {'easy': 1}}})
                self.assertEqual((await self.message(a, 'partyErr'))['why'], 'busy')
                await a.send_json({'t': 'partyReady', 'ok': True})
            finally:
                release.set()
            first, second = await self.message(a, 'partyStart'), await self.message(b, 'partyStart')
        self.assertEqual(first['trip'], second['trip'])
        self.assertEqual(first['trip']['diff'], {})
        self.assertEqual(len(self.own_groups()), 1)

    async def test_departure_during_snapshot_preparation_discards_group(self):
        import social
        a, b, _, _ = await self.group()
        await a.send_json({'t': 'partyGo', 'trip': {'stage': 'prontera', 'diff': {}}})
        await self.message(b, 'partyCheck')
        entered, release = threading.Event(), threading.Event()
        original = social.snapshot
        def delayed(con):
            entered.set()
            if not release.wait(5):
                raise RuntimeError('QA snapshot barrier timed out')
            return original(con)
        with patch.object(social, 'snapshot', delayed):
            try:
                await b.send_json({'t': 'partyReady', 'ok': True})
                self.assertTrue(await asyncio.to_thread(entered.wait, 3))
                await a.send_json({'t': 'partyLeave'})
                await self.message(a, 'party', predicate=lambda value: value.get('p') is None)
            finally:
                release.set()
            # A subsequent reply on this socket proves its ready handler finished.
            await b.send_json({'t': 'channels'})
            await self.message(b, 'channels')
        self.assertEqual(self.own_groups(), [])


if __name__ == '__main__':
    unittest.main(verbosity=2)

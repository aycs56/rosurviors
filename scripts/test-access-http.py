"""Exercise the actual standalone router with an isolated PostgreSQL database."""
import asyncio
import importlib.util
import os
from pathlib import Path
import sys
import unittest
from aiohttp import CookieJar, WSMsgType
from aiohttp.test_utils import TestClient, TestServer

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))


@unittest.skipUnless(os.environ.get('QA_DATABASE_URL'), 'isolated PostgreSQL not configured')
class EntranceHTTPTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        os.environ['DATABASE_URL'] = os.environ['QA_DATABASE_URL']
        os.environ['COFFEE_PUBLIC_ORIGIN'] = 'https://games.example.test'
        os.environ['COFFEE_HEALTH_KEY'] = 'test-health-key-0000000000000000000000'
        import psycopg
        with psycopg.connect(os.environ['QA_DATABASE_URL']) as con:
            if not con.execute('SELECT current_database()').fetchone()[0].startswith('coffee_access_qa'):
                raise RuntimeError('Refusing non-QA database before schema changes')
        import standalone
        # Other test modules may already have imported standalone with another DSN.
        standalone.DSN = os.environ['QA_DATABASE_URL']
        self.assertTrue(hasattr(standalone, 'create_app'), 'Protected application factory is missing')
        from access_web import GATE_KEY
        self.app = await asyncio.to_thread(standalone.create_app)
        self.gate = self.app[GATE_KEY]
        with standalone.connect() as con:
            if not con.execute('SELECT current_database() AS name').fetchone()['name'].startswith('coffee_access_qa'):
                raise RuntimeError('Refusing non-QA database before fixture cleanup')
            con.execute('TRUNCATE local_access.accounts CASCADE')
        self.user = await asyncio.to_thread(self.gate.store.create, 'qa_friend', 'Password1234!')
        self.client = TestClient(TestServer(self.app), cookie_jar=CookieJar(unsafe=True))
        await self.client.start_server()
        self.origin = str(self.client.make_url('/')).rstrip('/')

    async def asyncTearDown(self):
        if hasattr(self, 'client'): await self.client.close()

    async def login(self, **headers):
        return await self.client.post('/access/login', json={'username': 'qa_friend', 'password': 'Password1234!'}, headers={'Origin': self.origin, **headers})

    async def test_anonymous_cannot_read_game_api_assets_or_websocket(self):
        for path in ['/', '/index.html', '/rules.json', '/api/save', '/ws', '/ws-run', '/build/main-BhDiOjbR.js', '/missing']:
            r = await self.client.get(path, allow_redirects=False, headers={'Origin':self.origin})
            self.assertIn(r.status, (303, 401), path)
            self.assertIn('noindex', r.headers['X-Robots-Tag'])
            self.assertEqual(r.headers['Cache-Control'], 'no-store')
        self.assertEqual((await self.client.get('/access/login')).status, 200)
        self.assertEqual((await self.client.get('/access/ui/login.js')).status, 200)
        self.assertEqual((await self.client.get('/access/ui/admin.js')).status, 401)

    async def test_login_cookie_logout_and_resource_access(self):
        r = await self.login()
        self.assertEqual(r.status, 200)
        cookie = r.cookies['coffee_access']
        self.assertTrue(cookie['httponly'])
        self.assertEqual(cookie['samesite'], 'Strict')
        self.assertEqual((await self.client.get('/rules.json')).status, 200)
        r = await self.client.post('/access/logout', json={}, headers={'Origin': self.origin})
        self.assertEqual(r.status, 200)
        self.assertEqual((await self.client.get('/rules.json')).status, 401)

    async def test_reconnect_requests_only_site_cache_refresh_after_entrance_expires(self):
        login = await self.login()
        cookie = login.cookies['coffee_access'].value
        await asyncio.to_thread(self.gate.store.logout, cookie)

        game = await self.client.get('/api/save')
        self.assertEqual(game.status, 401)
        self.assertIs((await game.json()).get('entranceRequired'), True)
        for headers in ({}, {'Origin': 'https://unrelated.example'}):
            rejected = await self.client.post('/access/reconnect', headers=headers)
            self.assertEqual(rejected.status, 403)
            self.assertNotIn('Clear-Site-Data', rejected.headers)
        refresh = await self.client.post('/access/reconnect', headers={'Origin': self.origin})
        self.assertEqual(refresh.status, 204)
        self.assertEqual(refresh.headers['Clear-Site-Data'], '"cache"')
        self.assertEqual(refresh.headers['Cache-Control'], 'no-store')
        self.assertEqual((await self.client.get('/rules.json')).status, 401)
        self.assertEqual((await self.login()).status, 200)
        self.assertEqual((await self.client.get('/rules.json')).status, 200)

    async def test_host_origin_and_csrf_cannot_be_bypassed_with_forwarded_headers(self):
        self.assertEqual((await self.client.get('/access/login', headers={'Host': 'evil.test'})).status, 403)
        for origin in ['', 'http://evil.test', 'https://games.example.test.evil.test']:
            r = await self.login(Origin=origin, **{'X-Forwarded-Host': 'games.example.test', 'X-Forwarded-Proto': 'https'})
            self.assertEqual(r.status, 403)
        r = await self.client.post('/access/login', json={'username':'qa_friend','password':'Password1234!'}, headers={'Host':'games.example.test','Origin':'https://games.example.test'})
        self.assertEqual(r.status, 200)
        self.assertTrue(r.cookies['coffee_access']['secure'])

    async def test_invalid_login_is_generic_and_throttled(self):
        for _ in range(6):
            r = await self.client.post('/access/login', json={'username':'qa_friend','password':'bad'}, headers={'Origin':self.origin})
            self.assertEqual(r.status, 401)
        self.assertEqual((await self.login()).status, 429)

    async def test_revocation_closes_existing_websocket_and_rejects_http(self):
        await self.login()
        ws = await self.client.ws_connect('/ws', headers={'Origin': self.origin})
        tower = await self.client.ws_connect('/ws?endless=1', headers={'Origin': self.origin})
        await asyncio.to_thread(self.gate.store.set_enabled, self.user['id'], False)
        self.assertEqual((await self.client.get('/rules.json')).status, 401)
        msg = await asyncio.wait_for(ws.receive(), 4)
        self.assertIn(msg.type, (WSMsgType.CLOSE, WSMsgType.CLOSED))
        await ws.close()
        msg = await asyncio.wait_for(tower.receive(), 4)
        self.assertIn(msg.type, (WSMsgType.CLOSE, WSMsgType.CLOSED))
        await tower.close()

    async def test_wrong_websocket_origin_is_rejected_even_with_valid_cookie(self):
        await self.login()
        r = await self.client.get('/ws', headers={'Origin':'http://evil.test','Upgrade':'websocket'})
        self.assertEqual(r.status, 403)

    async def test_unknown_routes_and_errors_keep_noindex_after_login(self):
        await self.login()
        for path in ['/missing', '/access/ui/../../var/private/admin-auth.json']:
            r = await self.client.get(path)
            self.assertEqual(r.status, 404)
            self.assertIn('noindex', r.headers['X-Robots-Tag'])

    async def test_crawler_can_read_login_noindex_without_access_to_game(self):
        from urllib.robotparser import RobotFileParser
        response = await self.client.get('/robots.txt')
        robots = RobotFileParser()
        robots.parse((await response.text()).splitlines())
        self.assertTrue(robots.can_fetch('Googlebot', self.origin + '/access/login'))
        login = await self.client.get('/access/login')
        self.assertIn('noindex', login.headers['X-Robots-Tag'])
        self.assertEqual((await self.client.get('/rules.json')).status, 401)

    async def test_health_probe_requires_private_key_and_loopback_host(self):
        self.assertEqual((await self.client.get('/access/health')).status, 404)
        self.assertEqual((await self.client.get('/access/health', headers={'X-Health-Key':'wrong'})).status, 404)
        headers = {'X-Health-Key': os.environ['COFFEE_HEALTH_KEY']}
        self.assertEqual((await self.client.get('/access/health', headers=headers)).status, 200)
        self.assertEqual((await self.client.get('/access/health', headers={**headers, 'Host':'games.example.test'})).status, 404)

    async def test_malformed_socket_message_closes_and_releases_watchdog(self):
        await self.login()
        ws = await self.client.ws_connect('/ws', headers={'Origin': self.origin})
        await ws.send_json(None)
        message = await asyncio.wait_for(ws.receive(), 3)
        self.assertIn(message.type, (WSMsgType.CLOSE, WSMsgType.CLOSED, WSMsgType.CLOSING))
        await ws.close()
        await asyncio.sleep(0.1)
        self.assertEqual(len(self.gate.sockets), 0)


if __name__ == '__main__': unittest.main(verbosity=2)

"""Real loopback HTTP checks for the operator tool using disposable credentials."""
import http.client
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import importlib.util
import json
import socket
from pathlib import Path
import sys
import tempfile
import threading
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / 'scripts'))
from access_control import hash_password


class AdminHTTPTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.credential = {'version': 1, 'username': 'qa_admin', **hash_password('OnlyTestPassword42!')}

    def setUp(self):
        self.assertIsNotNone(importlib.util.find_spec('access_admin'), 'Local administrator tool is missing')
        import access_admin
        self.temporary = tempfile.TemporaryDirectory(prefix='coffee-admin-qa-')
        config = Path(self.temporary.name) / 'auth.json'
        config.write_text(json.dumps(self.credential), encoding='utf8')
        self.server = access_admin.AdminServer(config=config)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.origin = self.server.origin

    def tearDown(self):
        if hasattr(self, 'server'):
            self.server.shutdown(); self.server.server_close(); self.thread.join()
            self.temporary.cleanup()

    def request(self, path, body=None, **headers):
        connection = http.client.HTTPConnection('127.0.0.1', self.server.server_port, timeout=10)
        common = {'Content-Type': 'application/json', 'Origin': self.origin, 'X-Admin-Key': self.server.key, **headers}
        connection.request('POST' if body is not None else 'GET', path, json.dumps(body) if body is not None else None, common)
        response = connection.getresponse()
        result = response.status, dict(response.getheaders()), response.read()
        connection.close()
        return result

    def test_repeat_launcher_reopens_existing_console_without_bypassing_login(self):
        import access_admin
        state = Path(self.temporary.name) / 'launch.json'
        state.write_text(json.dumps({'key': self.server.key}), 'utf8')
        server_class = access_admin.AdminServer
        # Real occupied port; only external browser launch and CLI configuration are replaced.
        with patch.object(access_admin, 'LAUNCH_STATE', state, create=True), \
             patch.object(access_admin, 'ADMIN_PORT', self.server.server_port, create=True), \
             patch.object(access_admin, 'AdminServer', side_effect=lambda **kw: server_class(
                 port=self.server.server_port, config=Path(self.temporary.name) / 'auth.json')), \
             patch.object(sys, 'argv', ['access_admin.py']), \
             patch.object(access_admin.webbrowser, 'open', return_value=True) as opened:
            self.assertEqual(access_admin.main(), 0)
        url = opened.call_args.args[0]
        self.assertEqual(url, self.origin + '/#' + self.server.key)
        self.assertEqual(self.request('/api/list', {})[0], 401)
        self.assertEqual(self.request('/')[0], 200)

    def test_reopen_rejects_missing_corrupt_and_stale_keys(self):
        import access_admin
        state = Path(self.temporary.name) / 'launch.json'
        with patch.object(access_admin, 'LAUNCH_STATE', state), \
             patch.object(access_admin, 'ADMIN_PORT', self.server.server_port), \
             patch.object(access_admin.webbrowser, 'open') as opened:
            self.assertFalse(access_admin.reopen_console())
            for content in ['invalid json', '[]', '{}', '{"key":null}', '{"key":"short"}', json.dumps({'key':'x'*43})]:
                state.write_text(content, 'utf8')
                self.assertFalse(access_admin.reopen_console())
            access_admin.save_launch_key(self.server.key)
            self.assertTrue(access_admin.reopen_console(no_browser=True))
            opened.assert_not_called()
        self.assertEqual(self.request('/api/list', {})[0], 401)
        self.assertEqual(self.request('/api/launch', {}, **{'X-Admin-Key':'wrong'})[0], 403)
        self.assertEqual(self.request('/api/launch', {}, Origin='http://evil.test')[0], 403)

    def test_first_start_publishes_key_and_normal_exit_removes_it(self):
        import access_admin
        state = Path(self.temporary.name) / 'fresh.json'
        fresh = access_admin.AdminServer(config=Path(self.temporary.name) / 'auth.json')
        def exit_server():
            self.assertEqual(json.loads(state.read_text('utf8'))['key'], fresh.key)
            raise KeyboardInterrupt
        with patch.object(access_admin, 'LAUNCH_STATE', state), \
             patch.object(access_admin, 'AdminServer', return_value=fresh), \
             patch.object(fresh, 'serve_forever', side_effect=exit_server), \
             patch.object(sys, 'argv', ['access_admin.py', '--no-browser']), \
             patch.object(access_admin.webbrowser, 'open') as opened:
            self.assertEqual(access_admin.main(), 0)
            self.assertFalse(state.exists())
            opened.assert_not_called()

    def test_unrelated_listener_cannot_redirect_or_impersonate_admin(self):
        import access_admin
        class RedirectHandler(BaseHTTPRequestHandler):
            status = 302
            def log_message(self, *args): pass
            def do_POST(self):
                self.send_response(self.status)
                self.send_header('Location', 'https://example.invalid/')
                self.end_headers()
                self.wfile.write(b'{"ok":true,"app":"yao-ro-admin"}')
        other = ThreadingHTTPServer(('127.0.0.1', 0), RedirectHandler)
        thread = threading.Thread(target=other.serve_forever, daemon=True)
        thread.start()
        try:
            with patch.object(access_admin, 'LAUNCH_STATE', Path(self.temporary.name) / 'other.json'), \
                 patch.object(access_admin, 'ADMIN_PORT', other.server_port), \
                 patch.object(access_admin.webbrowser, 'open') as opened:
                access_admin.save_launch_key(self.server.key)
                self.assertFalse(access_admin.reopen_console())
                RedirectHandler.status = 200
                self.assertFalse(access_admin.reopen_console())
                opened.assert_not_called()
            conn = http.client.HTTPConnection('127.0.0.1', other.server_port, timeout=2)
            conn.request('POST', '/')
            self.assertEqual(conn.getresponse().status, 200)
            conn.close()
        finally:
            other.shutdown(); other.server_close(); thread.join()

    def test_management_api_requires_both_launch_authorization_and_admin_login(self):
        self.assertEqual(self.request('/api/list', {})[0], 401)
        data = {'username':'qa_admin', 'password':'OnlyTestPassword42!'}
        self.assertEqual(self.request('/api/login', data, **{'X-Admin-Key':''})[0], 403)
        self.assertEqual(self.request('/api/login', data, Origin='http://evil.test')[0], 403)
        self.assertEqual(self.request('/', Host='evil.test')[0], 403)
        self.assertEqual(self.request('/api/login', {**data,'password':'wrong'})[0], 401)
        status, headers, body = self.request('/api/login', data)
        self.assertEqual(status, 200)
        self.assertNotIn(data['password'], body.decode())
        cookie = headers['Set-Cookie'].split(';', 1)[0]
        self.assertIn('HttpOnly', headers['Set-Cookie'])
        self.assertIn('SameSite=Strict', headers['Set-Cookie'])
        self.assertEqual(self.request('/api/status', {}, Cookie=cookie)[0], 200)
        self.assertEqual(self.request('/api/logout', {}, Cookie=cookie)[0], 200)
        self.assertEqual(self.request('/api/status', {}, Cookie=cookie)[0], 401)

    def test_launch_key_cannot_access_private_file_or_traverse(self):
        for path in ['/../var/private/admin-auth.json','/var/private/admin-auth.json','/access_control.py']:
            self.assertEqual(self.request(path)[0], 404)
        status, headers, body = self.request('/')
        self.assertEqual(status, 200)
        self.assertIn('noindex', headers['X-Robots-Tag'])
        self.assertNotIn(b'PreviewOnly123', body)
        status, headers, body = self.request('/remember.js')
        self.assertEqual(status, 200)
        self.assertIn(b'createRememberedLogin', body)
        self.assertIn('no-store', headers['Cache-Control'])

    def test_login_is_throttled(self):
        for _ in range(6):
            self.assertEqual(self.request('/api/login', {'username':'qa_admin','password':'wrong'})[0], 401)
        self.assertEqual(self.request('/api/login', {'username':'qa_admin','password':'OnlyTestPassword42!'})[0], 429)

    def test_second_listener_cannot_reuse_admin_port(self):
        with socket.socket() as other:
            other.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            with self.assertRaises(OSError):
                other.bind(('127.0.0.1', self.server.server_port))

    def test_idle_session_expiration_requires_login_again(self):
        status, headers, _ = self.request('/api/login', {'username':'qa_admin','password':'OnlyTestPassword42!'})
        self.assertEqual(status, 200)
        cookie = headers['Set-Cookie'].split(';', 1)[0]
        with self.server.lock: self.server.session['touched'] -= 1801
        self.assertEqual(self.request('/api/status', {}, Cookie=cookie)[0], 401)

    def test_multiple_admins_and_revocation_protect_primary_from_api(self):
        _, headers, _ = self.request('/api/login', {'username':'qa_admin','password':'OnlyTestPassword42!'})
        owner_cookie = headers['Set-Cookie'].split(';',1)[0]
        status, _, body = self.request('/api/admin/create', {'username':'qa_helper','password':'AnotherTestPassword42!'}, Cookie=owner_cookie)
        self.assertEqual(status, 200)
        helper = json.loads(body)['administrator']
        _, headers, _ = self.request('/api/login', {'username':'qa_helper','password':'AnotherTestPassword42!'})
        helper_cookie = headers['Set-Cookie'].split(';',1)[0]
        self.assertEqual(self.request('/api/status', {}, Cookie=owner_cookie)[0],200)
        status, _, body = self.request('/api/admin/list', {}, Cookie=helper_cookie)
        self.assertEqual(status,200)
        primary = next(a for a in json.loads(body)['administrators'] if a['protected'])
        for target in (primary,helper):
            for action in ('disable','delete'):
                self.assertEqual(self.request('/api/admin/'+action, {'id':target['id'],'name':target['name']}, Cookie=helper_cookie)[0],403)
        self.assertEqual(self.request('/api/admin/disable', {'id':helper['id']}, Cookie=owner_cookie)[0],200)
        self.assertEqual(self.request('/api/admin/enable', {'id':helper['id']}, Cookie=owner_cookie)[0],200)
        self.assertEqual(self.request('/api/status', {}, Cookie=helper_cookie)[0],401)

    def test_game_admin_actor_is_server_owned_and_assets_require_session(self):
        self.assertEqual(self.request('/assets/items/1101.png')[0],401)
        _, headers, _ = self.request('/api/login', {'username':'qa_admin','password':'OnlyTestPassword42!'})
        cookie=headers['Set-Cookie'].split(';',1)[0]
        called=[]
        self.server.executor=lambda body: called.append(body) or {'ok':True}
        self.assertEqual(self.request('/api/mail/send',{'actor':{'name':'forged'},'action':'list'},Cookie=cookie)[0],200)
        self.assertEqual(called[0]['actor']['name'],'qa_admin')
        self.assertEqual(called[0]['action'],'mail-send')
        self.assertEqual(self.request('/assets/items/1101.png',Cookie=cookie)[0],200)


if __name__ == '__main__': unittest.main(verbosity=2)

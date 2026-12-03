"""Loopback-only administrator console. Launch authorization plus password login."""
import argparse
import hashlib
import hmac
import http.client
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import re
import secrets
import socket
import subprocess
import sys
import tempfile
import threading
import time
import webbrowser

ROOT = Path(__file__).resolve().parents[1]
ADMIN_PORT = 8790
# Keep the launch key in the Windows user's profile, not the shared project tree.
LAUNCH_STATE = Path(os.environ.get('LOCALAPPDATA', Path.home())) / 'YaoRO' / (
    'admin-' + hashlib.sha256(str(ROOT).encode()).hexdigest()[:16] + '.json')
sys.path.insert(0, str(ROOT))
from access_control import AccessError, LoginLimiter, verify_password
from admin_accounts import AdminAccounts


def launch_proof(key, direction, nonce):
    return hmac.new(key.encode('ascii'), (direction + ':' + nonce).encode('ascii'), hashlib.sha256).hexdigest()


def save_launch_key(key):
    LAUNCH_STATE.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    with tempfile.NamedTemporaryFile(mode='w', encoding='utf8', dir=LAUNCH_STATE.parent, delete=False) as stream:
        temporary = Path(stream.name)
        json.dump({'key': key}, stream)
    try: os.replace(temporary, LAUNCH_STATE)
    finally: temporary.unlink(missing_ok=True)


def reopen_console(no_browser=False):
    connection = None
    try:
        key = json.loads(LAUNCH_STATE.read_text('utf8'))['key']
        if not isinstance(key, str) or not re.fullmatch(r'[A-Za-z0-9_-]{43}', key): return False
        origin = f'http://127.0.0.1:{ADMIN_PORT}'
        # Authenticate the listener without disclosing the saved key to a port squatter.
        nonce = secrets.token_urlsafe(32)
        connection = http.client.HTTPConnection('127.0.0.1', ADMIN_PORT, timeout=2)
        connection.request('POST', '/api/launch', '{}', {
            'Content-Type': 'application/json', 'Origin': origin,
            'X-Launch-Nonce': nonce, 'X-Launch-Proof': launch_proof(key, 'request', nonce)})
        response = connection.getresponse()
        if response.status != 200: return False
        body = json.loads(response.read(4096))
        if not isinstance(body, dict) or body.get('ok') is not True or not hmac.compare_digest(
                body.get('proof', ''), launch_proof(key, 'response', nonce)):
            return False
        if not no_browser: webbrowser.open(origin + '/#' + key)
        return True
    except (OSError, ValueError, KeyError, TypeError, http.client.HTTPException):
        return False
    finally:
        if connection: connection.close()


def execute(body):
    """Fixed command and JSON stdin: passwords never appear in process arguments."""
    try:
        runtime = ROOT / 'var/private/runtime.json'
        env = os.environ.copy()
        if runtime.exists():
            settings = json.loads(runtime.read_text('utf8'))
            if settings.get('mode') != 'native' or not isinstance(settings.get('database_url'), str):
                raise ValueError('Invalid native configuration')
            env['DATABASE_URL'] = settings['database_url']
            command = [str(ROOT / 'var/runtime/python/python.exe'), '-X', 'utf8', str(ROOT / 'scripts/access-manage.py')]
        else:
            command = ['docker', 'compose', 'exec', '-T', 'web', 'python', 'scripts/access-manage.py']
        result = subprocess.run(command, env=env,
                                cwd=ROOT, input=json.dumps(body, ensure_ascii=True), capture_output=True,
                                text=True, encoding='utf8', timeout=30)
        value = json.loads(result.stdout)
        if not isinstance(value, dict): raise ValueError()
        if result.returncode or not value.get('ok'):
            raise AccessError(value.get('error', '操作未完成，請重新整理確認。'), value.get('status', 400))
        return value
    except (FileNotFoundError, ValueError):
        raise AccessError('目前無法連線到遊戲服務。請執行 Start-Coffee.cmd，再按重新整理。', 503) from None
    except subprocess.TimeoutExpired:
        raise AccessError('操作結果尚未確認。請重新整理名單，確認後再操作。', 504) from None


class AdminServer(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = False

    def server_bind(self):
        # Windows SO_REUSEADDR can allow a second listener to hijack a live port.
        if hasattr(socket, 'SO_EXCLUSIVEADDRUSE'):
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        super().server_bind()

    def __init__(self, port=0, config=ROOT / 'var/private/admin-auth.json', executor=execute):
        self.admins = AdminAccounts(config)
        super().__init__(('127.0.0.1', port), Handler)
        self.key = secrets.token_urlsafe(32)
        self.origin = f'http://127.0.0.1:{self.server_port}'
        self.cookie_name = f'coffee_admin_{self.server_port}'
        self.executor = executor
        self.limiter = LoginLimiter()
        self.slots = threading.BoundedSemaphore(2)
        self.lock = threading.Lock()
        self.session = None
        self.sessions = {}

    def login(self, name, password):
        if not isinstance(name, str) or len(name) > 32 or not isinstance(password, str) or len(password) > 128:
            raise AccessError('管理員帳號或密碼不正確。', 401)
        if not self.limiter.allow(name):
            raise AccessError('嘗試次數過多，請一分鐘後再試。', 429)
        actor = self.admins.login(name, password)
        token = secrets.token_urlsafe(32)
        with self.lock:
            now = time.monotonic()
            self.sessions = {key:s for key,s in self.sessions.items() if now-s['touched']<=1800 and now-s['created']<=28800}
            same = [key for key,s in self.sessions.items() if s['actor']['id']==actor['id']]
            for key in same[:-9]: self.sessions.pop(key,None)
            if len(self.sessions)>=1024: self.sessions.pop(next(iter(self.sessions)))
            self.session = {'digest': hashlib.sha256(token.encode()).digest(), 'created': now, 'touched': now, 'actor':actor}
            self.sessions[self.session['digest']] = self.session
        return token

    def authenticated(self, cookie):
        jar = SimpleCookie()
        try: jar.load(cookie)
        except Exception: return False
        token = jar.get(self.cookie_name)
        if not token or not re.fullmatch(r'[A-Za-z0-9_-]{43}', token.value): return False
        with self.lock:
            now = time.monotonic()
            digest = hashlib.sha256(token.value.encode()).digest()
            session = self.sessions.get(digest)
            if not session or now - session['touched'] > 1800 or now - session['created'] > 28800: return False
            actor = self.admins.get(session['actor']['id'])
            if not actor or not actor['enabled'] or actor['auth_version']!=session['actor']['auth_version']:
                self.sessions.pop(digest,None)
                return False
            session['touched'] = now
            return actor

    def logout(self, cookie):
        jar = SimpleCookie()
        try: jar.load(cookie)
        except Exception: return
        token = jar.get(self.cookie_name)
        if token:
            with self.lock: self.sessions.pop(hashlib.sha256(token.value.encode()).digest(),None)


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args): pass

    def send(self, status, data, mime='application/json; charset=utf-8', cookie=None):
        raw = data if isinstance(data, bytes) else json.dumps(data, ensure_ascii=False).encode('utf8')
        self.send_response(status)
        for key, value in {
            'Content-Type': mime, 'Content-Length': str(len(raw)), 'Cache-Control': 'no-store',
            'X-Robots-Tag': 'noindex, nofollow, noarchive', 'X-Content-Type-Options': 'nosniff',
            'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY',
            'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
        }.items(): self.send_header(key, value)
        if cookie is not None: self.send_header('Set-Cookie', cookie)
        self.end_headers()
        self.wfile.write(raw)

    def local(self): return self.headers.get('Host') == f'127.0.0.1:{self.server.server_port}'

    def do_GET(self):
        if not self.local(): return self.send(403, {'error': '僅供本機使用。'})
        if self.path.startswith('/assets/'):
            if not self.server.authenticated(self.headers.get('Cookie','')):
                return self.send(401, {'error':'請先登入管理員。'})
            if not re.fullmatch(r'/assets/(items|cards|icons)/[A-Za-z0-9_-]+\.png', self.path):
                return self.send(404, {'error':'找不到圖示。'})
            path = ROOT / 'client' / self.path.lstrip('/')
            if not path.is_file(): return self.send(404, {'error':'找不到圖示。'})
            return self.send(200,path.read_bytes(),'image/png')
        names = {'/': ('index.html', 'text/html; charset=utf-8'),
                 '/style.css': ('style.css', 'text/css; charset=utf-8'),
                 '/mail.css': ('mail.css', 'text/css; charset=utf-8'),
                 '/mail.js': ('mail.js', 'text/javascript; charset=utf-8'),
                 '/item-tooltip.js': ('item-tooltip.js', 'text/javascript; charset=utf-8'),
                 '/item-tooltip.css': ('item-tooltip.css', 'text/css; charset=utf-8'),
                 '/rates.js': ('rates.js', 'text/javascript; charset=utf-8'),
                 '/experience.js': ('experience.js', 'text/javascript; charset=utf-8'),
                 '/rates.css': ('rates.css', 'text/css; charset=utf-8'),
                 '/remember.js': ('../access-login/remember.js', 'text/javascript; charset=utf-8'),
                 '/app.js': ('app.js', 'text/javascript; charset=utf-8')}
        if self.path not in names: return self.send(404, {'error': '找不到頁面。'})
        name, mime = names[self.path]
        return self.send(200, (ROOT / 'tools/access-admin' / name).read_bytes(), mime)

    def do_POST(self):
        probe = self.path == '/api/launch'
        nonce = self.headers.get('X-Launch-Nonce', '')
        authorized = (bool(re.fullmatch(r'[A-Za-z0-9_-]{43}', nonce)) and hmac.compare_digest(
            self.headers.get('X-Launch-Proof', '').encode(), launch_proof(self.server.key, 'request', nonce).encode())
            if probe else hmac.compare_digest(self.headers.get('X-Admin-Key', '').encode(), self.server.key.encode()))
        if not self.local() or self.headers.get('Origin') != self.server.origin or not authorized:
            return self.send(403, {'error': '此頁的啟動授權已失效，請重新執行 Manage-Access.bat。'})
        if self.headers.get('Content-Type', '').split(';')[0] != 'application/json':
            return self.send(415, {'error': '不支援的內容格式。'})
        if self.headers.get('Transfer-Encoding'): return self.send(400, {'error': '不支援的內容格式。'})
        if not self.server.slots.acquire(blocking=False): return self.send(429, {'error': '正在處理，請稍候再試。'})
        try:
            size = int(self.headers.get('Content-Length', '0'))
            if not 0 < size <= 65536: return self.send(413, {'error': '資料超過大小限制。'})
            self.connection.settimeout(10)
            body = json.loads(self.rfile.read(size))
            if not isinstance(body, dict): raise AccessError('操作格式不正確。')
            if probe:
                return self.send(200, {'ok': True, 'proof': launch_proof(self.server.key, 'response', nonce)})
            if self.path == '/api/login':
                token = self.server.login(body.get('username'), body.get('password'))
                cookie = f'{self.server.cookie_name}={token}; HttpOnly; SameSite=Strict; Path=/'
                return self.send(200, {'ok': True}, cookie=cookie)
            actor = self.server.authenticated(self.headers.get('Cookie', ''))
            if not actor:
                return self.send(401, {'error': '管理員登入已逾時，請重新登入。'})
            if self.path == '/api/status': return self.send(200, {'ok': True, 'actor':actor})
            if self.path == '/api/logout':
                self.server.logout(self.headers.get('Cookie',''))
                return self.send(200, {'ok': True}, cookie=f'{self.server.cookie_name}=; Max-Age=0; HttpOnly; SameSite=Strict; Path=/')
            if self.path == '/api/admin/list':
                return self.send(200, {'ok':True,'administrators':self.server.admins.list(),'actor':actor})
            if self.path in ('/api/admin/create','/api/admin/enable','/api/admin/disable','/api/admin/delete'):
                value=self.server.admins.manage(actor,self.path.rsplit('/',1)[1],body)
                return self.send(200,{'ok':True,'administrator':value})
            actions = {'/api/list': 'list', '/api/create': 'create', '/api/toggle': 'toggle', '/api/delete': 'delete'}
            actions.update({'/api/players':'mail-players','/api/catalog':'mail-catalog',
                            '/api/mail/item-info':'mail-item-info',
                            '/api/mail/preview':'mail-preview','/api/mail/send':'mail-send',
                            '/api/mail/history':'mail-history','/api/mail/detail':'mail-detail'})
            actions.update({'/api/rates/get':'rates-get','/api/rates/save':'rates-save'})
            actions.update({'/api/experience/get':'experience-get','/api/experience/save':'experience-save'})
            if self.path not in actions: return self.send(404, {'error': '找不到操作。'})
            return self.send(200, self.server.executor({**body, 'action': actions[self.path], 'actor':actor}))
        except AccessError as error: return self.send(error.status, {'error': str(error)})
        except (ValueError, TypeError, UnicodeError, RecursionError): return self.send(400, {'error': '操作格式不正確。'})
        except Exception: return self.send(500, {'error': '無法完成操作，請重新整理確認。'})
        finally: self.server.slots.release()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--no-browser', action='store_true')
    args = parser.parse_args()
    # Stable origin lets this browser retain its opt-in and password-manager entry.
    try: server = AdminServer(port=ADMIN_PORT)
    except (FileNotFoundError, ValueError, KeyError):
        print('請先執行 Setup-Admin.bat 設定管理員，或檢查本機管理員設定。')
        return 1
    except OSError:
        if reopen_console(args.no_browser):
            print('管理後台已在執行。' + ('可繼續使用既有頁面。' if args.no_browser else '已重新開啟管理頁面，請登入。'))
            return 0
        print('管理工具的 8790 連接埠已被使用，但無法確認既有後台。請關閉舊版管理工具後再執行 Manage-Access.bat；其他程式不會被自動關閉。')
        return 1
    try: save_launch_key(server.key)
    except OSError:
        server.server_close()
        print('無法保存本機啟動授權，請確認使用者資料夾可寫入。')
        return 1
    print('堯 の RO 帳號管理已啟動。請保留此視窗；完成後按 Ctrl+C 關閉。', flush=True)
    print(server.origin, flush=True)
    if not args.no_browser: webbrowser.open(server.origin + '/#' + server.key)
    try: server.serve_forever()
    except KeyboardInterrupt: pass
    finally:
        try:
            if json.loads(LAUNCH_STATE.read_text('utf8')).get('key') == server.key:
                LAUNCH_STATE.unlink(missing_ok=True)
        except (OSError, ValueError, AttributeError): pass
        finally: server.server_close()
    return 0


if __name__ == '__main__': sys.exit(main())

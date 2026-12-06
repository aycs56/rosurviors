"""Server-side entrance gate for every game route, including existing sockets."""
import asyncio
import hmac
import os
from contextlib import suppress
from pathlib import Path
import re
from urllib.parse import urlsplit

from aiohttp import web, WSMsgType, WSMessage
from access_control import AccessError, AccessStore, LoginLimiter

ROOT = Path(__file__).resolve().parent
COOKIE = 'coffee_access'
GATE_KEY = web.AppKey('access_gate', object)
TOKEN_KEY = getattr(web, 'RequestKey', web.AppKey)('entry_token', str)


class AccessGate:
    def __init__(self, connect, public_origin):
        parsed = urlsplit(public_origin)
        if parsed.scheme != 'https' or not parsed.hostname or parsed.path not in ('', '/') or parsed.query or parsed.fragment or parsed.username:
            raise ValueError('COFFEE_PUBLIC_ORIGIN must be a complete HTTPS origin')
        self.public_origin = public_origin.rstrip('/').lower()
        self.public_host = parsed.netloc.lower()
        self.store = AccessStore(connect)
        self.store.initialize()
        self.limiter = LoginLimiter()
        self.login_slots = asyncio.Semaphore(2)
        self.sockets = set()
        self.health_key = os.environ.get('COFFEE_HEALTH_KEY', '')

    def origin(self, request):
        host = request.headers.get('Host', '').lower()
        if host == self.public_host: return self.public_origin
        if re.fullmatch(r'(127\.0\.0\.1|localhost|\[::1\])(?::[0-9]{1,5})?', host):
            return 'http://' + host
        return None

    def same_origin(self, request, required=False):
        expected = self.origin(request)
        origin = request.headers.get('Origin')
        return bool(expected and (origin == expected or not required and origin is None))

    @web.middleware
    async def middleware(self, request, handler):
        required = request.method not in ('GET', 'HEAD', 'OPTIONS') or request.path in ('/ws', '/ws-run')
        if not self.same_origin(request, required):
            return web.json_response({'error': '來源不符，請重新開啟正確網址。'}, status=403)
        public = request.path in ('/access/login', '/access/ui/style.css', '/access/ui/login.js', '/access/ui/remember.js', '/robots.txt', '/access/health')
        public = public or (request.method == 'POST' and request.path == '/access/reconnect')
        if public: return await handler(request)
        token = request.cookies.get(COOKIE, '')
        try: valid = await asyncio.to_thread(self.store.valid_session, token)
        except Exception:
            return web.json_response({'error': '服務暫時無法連線，請稍後重試。'}, status=503)
        if not valid:
            if request.method in ('GET', 'HEAD') and (request.path in ('/', '/index.html') or 'text/html' in request.headers.get('Accept', '')):
                raise web.HTTPSeeOther('/access/login')
            return web.json_response({'error': '請先登入遊戲空間。', 'entranceRequired': True}, status=401)
        request[TOKEN_KEY] = token
        return await handler(request)

    async def login(self, request):
        if request.method == 'GET': return web.FileResponse(ROOT / 'tools/access-login/index.html')
        if request.content_type != 'application/json':
            return web.json_response({'error': '請使用登入表單。'}, status=415)
        try:
            body = await request.clone(client_max_size=4096).json()
            if not isinstance(body, dict): raise AccessError('登入格式不正確。')
            name, password = body.get('username'), body.get('password')
            if not isinstance(name, str) or not isinstance(password, str) or len(name) > 32 or len(password) > 128:
                raise AccessError('帳號或密碼不正確，或此帳號目前無法使用。', 401)
            if not self.limiter.allow(name): raise AccessError('嘗試次數過多，請一分鐘後再試。', 429)
            async with self.login_slots:
                token = await asyncio.to_thread(self.store.login, name.strip(), password)
            response = web.json_response({'ok': True})
            response.set_cookie(COOKIE, token, httponly=True, samesite='Strict',
                                secure=self.origin(request).startswith('https://'), max_age=43200, path='/')
            return response
        except AccessError as error:
            return web.json_response({'error': str(error)}, status=error.status)
        except (ValueError, TypeError): return web.json_response({'error': '登入格式不正確。'}, status=400)
        except web.HTTPException: raise
        except Exception: return web.json_response({'error': '服務暫時無法連線，請稍後重試。'}, status=503)

    async def logout(self, request):
        await asyncio.to_thread(self.store.logout, request[TOKEN_KEY])
        response = web.json_response({'ok': True})
        response.del_cookie(COOKIE, path='/')
        return response

    async def reconnect(self, request):
        return web.Response(status=204, headers={'Clear-Site-Data': '"cache"'})

    async def assets(self, request):
        name = request.match_info['name']
        if name not in ('style.css', 'login.js', 'remember.js'): raise web.HTTPNotFound()
        return web.FileResponse(ROOT / 'tools/access-login' / name)

    async def shutdown(self, app):
        await asyncio.gather(*(ws.close(code=1001) for ws in list(self.sockets)))

    async def health(self, request):
        if not self.health_key or request.remote not in ('127.0.0.1', '::1') or not self.origin(request).startswith('http://') or not hmac.compare_digest(request.headers.get('X-Health-Key', '').encode(), self.health_key.encode()):
            raise web.HTTPNotFound()
        def probe():
            with self.store.connect() as con:
                con.execute('SET statement_timeout=2000')
                con.execute('SELECT 1 FROM local_access.accounts LIMIT 1')
        try:
            await asyncio.wait_for(asyncio.to_thread(probe), 4)
            return web.json_response({'ok': True})
        except Exception:
            return web.json_response({'ok': False}, status=503)

    def install(self, app):
        app.middlewares.append(self.middleware)
        app[GATE_KEY] = self
        app.on_response_prepare.append(privacy_headers)
        app.on_shutdown.append(self.shutdown)
        app.router.add_get('/access/login', self.login)
        app.router.add_post('/access/login', self.login)
        app.router.add_post('/access/reconnect', self.reconnect)
        app.router.add_post('/access/logout', self.logout)
        app.router.add_get('/access/ui/{name}', self.assets)
        app.router.add_get('/robots.txt', robots)
        app.router.add_get('/access/health', self.health)


async def robots(request):
    # Crawlers must be able to read the login page's noindex directive.
    # Authentication, not robots.txt, protects every game resource.
    return web.Response(text='User-agent: *\nDisallow:\n', content_type='text/plain')


async def privacy_headers(request, response):
    response.headers['X-Robots-Tag'] = 'noindex, nofollow, noarchive, nosnippet'
    response.headers['Cache-Control'] = 'no-store'
    response.headers['X-Content-Type-Options'] = 'nosniff'
    response.headers['Referrer-Policy'] = 'no-referrer'
    response.headers['X-Frame-Options'] = 'DENY'
    if request.path.startswith('/access/'):
        response.headers['Content-Security-Policy'] = "default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"


def same_origin(request):
    gate = request.app.get(GATE_KEY)
    return gate.same_origin(request) if gate else request.headers.get('Origin') in (None, f'{request.scheme}://{request.host}')


class AccessWebSocket(web.WebSocketResponse):
    """Bound message-check age; force a fresh entrance check every two seconds."""
    async def prepare(self, request):
        if self.prepared: return await super().prepare(request)
        self.entry_request = request
        self.guard = None
        self.auth_lock = asyncio.Lock()
        self.auth_until = 0
        self.auth_invalid = False
        result = await super().prepare(request)
        gate = request.app[GATE_KEY]
        gate.sockets.add(self)
        self.guard = asyncio.create_task(self.watch())
        return result

    async def authorized(self, force=False):
        async with self.auth_lock:
            if self.auth_invalid: return False
            started = asyncio.get_running_loop().time()
            if not force and started < self.auth_until: return True
            try:
                valid = await asyncio.to_thread(self.entry_request.app[GATE_KEY].store.valid_session,
                                                self.entry_request[TOKEN_KEY])
            except Exception:
                valid = False
            self.auth_invalid = not valid
            # Count from check start so slow queries cannot extend validity.
            self.auth_until = started + 0.25 if valid else 0
            return valid

    async def watch(self):
        while not self.closed:
            await asyncio.sleep(2)
            if not await self.authorized(force=True):
                await self.close(code=1008, message=b'Entrance session expired')
                break

    async def receive(self, *args, **kwargs):
        message = await super().receive(*args, **kwargs)
        if message.type == WSMsgType.TEXT and not await self.authorized():
            await self.close(code=1008)
            return WSMessage(WSMsgType.CLOSE, 1008, '')
        return message

    async def close(self, *args, **kwargs):
        guard = getattr(self, 'guard', None)
        if guard and guard is not asyncio.current_task():
            guard.cancel()
            with suppress(asyncio.CancelledError): await guard
        if hasattr(self, 'entry_request'):
            self.entry_request.app[GATE_KEY].sockets.discard(self)
        return await super().close(*args, **kwargs)

"""Disposable real admin HTTP service for the browser integration harness.

Run only as a child of test-admin-integration.cjs. Stdout is a private JSON pipe
containing ephemeral credentials; it must not be copied to logs or evidence.
"""
import hashlib
import asyncio
from contextlib import closing
import json
import os
from pathlib import Path
import secrets
import sqlite3
import subprocess
import sys
import tempfile
import threading

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT), str(ROOT / 'scripts')]


class IntegrationFixture:
    def __init__(self):
        import psycopg
        from psycopg.conninfo import conninfo_to_dict
        from psycopg.rows import dict_row
        self.dsn = os.environ['QA_DATABASE_URL']
        address = conninfo_to_dict(self.dsn)
        if address.get('host') not in ('127.0.0.1', 'localhost') or address.get('port') != '55432' or address.get('dbname') != 'coffee_access_qa':
            raise RuntimeError('Refusing any non-QA database address')
        self.connect = lambda: psycopg.connect(self.dsn, row_factory=dict_row, connect_timeout=3)
        with self.connect() as con:
            actual = con.execute('SELECT current_database() AS db,inet_server_port() AS port').fetchone()
            if actual != {'db': 'coffee_access_qa', 'port': 55432}:
                raise RuntimeError('Refusing any non-QA database identity')
        self.engine = Path(os.environ['COFFEE_ENGINE_PATH']).resolve(strict=True)
        if not self.engine.is_relative_to(ROOT / 'var') or self.engine.suffix != '.mjs':
            raise RuntimeError('An isolated staged engine under var is required')
        os.environ['DATABASE_URL'] = self.dsn
        os.environ['PATH'] = str(ROOT / 'var/runtime/node-v24.19.0-win-x64') + os.pathsep + os.environ['PATH']
        self.temporary = tempfile.TemporaryDirectory(prefix='coffee-admin-integration-')
        self.prefix = 'qaadmin_' + secrets.token_hex(5)
        self.password = secrets.token_urlsafe(24)
        self.helper_password = secrets.token_urlsafe(24)
        self.ids, self.entry_ids, self.tokens = [], [], []
        self.server = None
        self.thread = None
        self.rate_baseline = None
        self.rate_writes = False
        self.experience_baseline = None
        self.actor_ids = []
        self.game_loop = None
        self.game_runner = None

    def start(self):
        from access_control import hash_password, AccessStore
        from psycopg.types.json import Jsonb
        from access_admin import AdminServer
        import standalone
        standalone.DSN = self.dsn
        self.backend = standalone
        config = Path(self.temporary.name) / 'auth.json'
        config.write_text(json.dumps({'version': 1, 'username': self.prefix, **hash_password(self.password)}), encoding='utf8')
        self.server = AdminServer(port=0, config=config, executor=self.execute)
        # Unique actor IDs keep concurrent QA cleanup separate from other fixtures.
        primary_id = 1_000_000_000 + secrets.randbelow(900_000_000)
        with closing(sqlite3.connect(config.with_suffix('.sqlite3'))) as con,con:
            con.execute('UPDATE administrators SET id=? WHERE protected=1', (primary_id,))
        self.actor_ids.append(primary_id)
        actor = self.server.admins.login(self.prefix, self.password)
        helper = self.server.admins.manage(actor, 'create', {'username': self.prefix + '_h', 'password': self.helper_password})
        self.actor_ids.append(helper['id'])
        self.access = AccessStore(self.connect)
        self.players = []
        for suffix in ('a', 'b'):
            name = 'qa' + self.prefix[-10:] + suffix
            password = secrets.token_urlsafe(24)
            token = secrets.token_urlsafe(32)
            doc = {'account.v1': json.dumps({'inventory': [], 'cards': {}, 'materials': {}, 'kafra': 0, 'unlocks': []}), 'characters.v1': '[]'}
            with self.connect() as con:
                aid = con.execute('INSERT INTO localro.accounts(name,password_hash,doc) VALUES(%s,%s,%s) RETURNING id', (name, standalone.password_hash(password), Jsonb(doc))).fetchone()['id']
                self.ids.append(aid)
                con.execute('INSERT INTO localro.sessions(token,account) VALUES(%s,%s)', (hashlib.sha256(token.encode()).hexdigest(), aid))
            self.access.create(name, password)
            self.entry_ids.append(next(a['id'] for a in self.access.list_accounts() if a['name'] == name))
            self.tokens.append(token)
            self.players.append({'id': aid, 'name': name, 'password': password})
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        game_origin = None
        if os.environ.get('QA_PLAYER_UI') == '1':
            client = self.engine.parent / 'client'
            if not (client / 'index.html').is_file():
                raise RuntimeError('Staged player client is missing')
            os.environ['COFFEE_CLIENT_ROOT'] = str(client)
            self.game_loop = asyncio.new_event_loop()
            self.game_thread = threading.Thread(target=self.game_loop.run_forever, daemon=True)
            self.game_thread.start()
            async def start_game():
                from aiohttp import web
                self.game_runner = web.AppRunner(standalone.create_app(), access_log=None)
                await self.game_runner.setup()
                site = web.TCPSite(self.game_runner, '127.0.0.1', 0)
                await site.start()
                return 'http://127.0.0.1:' + str(site._server.sockets[0].getsockname()[1])
            game_origin = asyncio.run_coroutine_threadsafe(start_game(), self.game_loop).result(timeout=25)
        return {'origin': self.server.origin, 'key': self.server.key, 'username': self.prefix, 'password': self.password,
                'helper': {'username': self.prefix + '_h', 'password': self.helper_password}, 'players': self.players,
                'gameOrigin': game_origin,
                'stageSha256': hashlib.sha256(self.engine.read_bytes()).hexdigest()}

    def execute(self, body):
        from access_control import AccessError
        if body.get('action') == 'experience-save' and self.experience_baseline is None:
            raise AccessError('QA experience writes require the integration phase lock.', 409)
        if body.get('action') == 'rates-save' and not self.rate_writes:
            raise AccessError('QA rate writes require the integration phase lock.', 409)
        # Never call access_admin.execute: it reads the formal runtime.json.
        env = os.environ.copy()
        env['DATABASE_URL'] = self.dsn
        env['COFFEE_ENGINE_PATH'] = str(self.engine)
        result = subprocess.run([sys.executable, '-X', 'utf8', str(ROOT / 'scripts/access-manage.py')],
                                cwd=ROOT, env=env, input=json.dumps(body), capture_output=True,
                                encoding='utf8', timeout=35)
        value = json.loads(result.stdout)
        if result.returncode or not value.get('ok'):
            raise AccessError(value.get('error', 'QA command failed'), value.get('status', 400))
        return value

    def command(self, body):
        if body['action'] == 'prepare-experience-player':
            # Existing QA seed only; copy into this fixture's disposable account.
            from copy import deepcopy
            from psycopg.types.json import Jsonb
            with self.connect() as con:
                source=con.execute("SELECT doc FROM localro.accounts WHERE name='qa_play2026'").fetchone()
                doc=deepcopy(source['doc']);char=json.loads(doc['characters.v1'])[0]
                char.update(id=self.prefix+'_xp',name='QA經驗驗收',level=90,exp=0,jobLevel=30,jobExp=0,
                            stats={'str':60,'vit':60,'agi':20,'dex':20,'int':1,'luk':1},talents={})
                doc['characters.v1']=json.dumps([char])
                con.execute('UPDATE localro.accounts SET doc=%s,rev=rev+1 WHERE id=%s',(Jsonb(doc),self.ids[0]))
            return {'ok':True}
        if body['action'] == 'allow-experience':
            from experience_settings import ExperienceStore
            store=ExperienceStore(self.connect);store.initialize()
            self.experience_baseline=store.get()
            return {'ok':True}
        if body['action'] == 'allow-rates':
            from probability_settings import ProbabilityStore
            self.rate_baseline = ProbabilityStore(self.connect).get()
            self.rate_writes = True
            return {'ok': True}
        if body['action'] == 'inbox':
            return self.backend.dispatch('GET', 'mail', {}, self.tokens[body.get('player', 0)])
        if body['action'] == 'claim':
            return self.backend.dispatch('POST', 'op', {'op': 'mail', 'id': body['id'], 'wid': 'qa_claim_' + secrets.token_hex(8)}, self.tokens[body.get('player', 0)])
        if body['action'] == 'stored':
            with self.connect() as con:
                account = con.execute('SELECT doc FROM localro.accounts WHERE id=%s', (self.ids[body.get('player', 0)],)).fetchone()
            return {'ok': True, 'doc': account['doc']}
        raise ValueError('Unsupported QA command')

    def close(self):
        if self.game_loop:
            if self.game_runner:
                asyncio.run_coroutine_threadsafe(self.game_runner.cleanup(), self.game_loop).result(timeout=20)
            self.game_loop.call_soon_threadsafe(self.game_loop.stop)
            self.game_thread.join(timeout=5)
        if self.server:
            if self.thread:
                self.server.shutdown()
            self.server.server_close()
            if self.thread:
                self.thread.join(timeout=5)
        if self.rate_baseline is not None:
            from psycopg.types.json import Jsonb
            with self.connect() as con:
                now = con.execute('SELECT * FROM localro.probability_settings WHERE singleton=1 FOR UPDATE').fetchone()
                if now['updated_by'] in (self.prefix, self.prefix + '_h'):
                    old = self.rate_baseline
                    con.execute('UPDATE localro.probability_settings SET version=%s,values=%s,updated_by=%s,updated_at=%s WHERE singleton=1',
                                (old['version'], Jsonb(old['values']), old['updatedBy'], old['updatedAt']))
        if self.experience_baseline is not None:
            from psycopg.types.json import Jsonb
            with self.connect() as con:
                now=con.execute('SELECT * FROM localro.experience_settings WHERE singleton=1 FOR UPDATE').fetchone()
                if now['updated_by'] in (self.prefix,self.prefix+'_h'):
                    old=self.experience_baseline
                    con.execute('UPDATE localro.experience_settings SET version=%s,values=%s,updated_by=%s,updated_at=%s WHERE singleton=1',(old['version'],Jsonb(old['values']),old['updatedBy'],old['updatedAt']))
                con.execute('DELETE FROM localro.experience_audit WHERE actor_id=ANY(%s)',(self.actor_ids,))
        with self.connect() as con:
            if self.actor_ids:
                con.execute('DELETE FROM localro.mail_deliveries WHERE batch IN (SELECT id FROM localro.mail_batches WHERE actor_id=ANY(%s))', (self.actor_ids,))
                con.execute('DELETE FROM localro.mail_previews WHERE actor_id=ANY(%s)', (self.actor_ids,))
                con.execute('DELETE FROM localro.mail_batches WHERE actor_id=ANY(%s)', (self.actor_ids,))
                con.execute('DELETE FROM localro.probability_audit WHERE actor_id=ANY(%s)', (self.actor_ids,))
            for table in ('sessions', 'writes', 'migrations', 'services', 'names', 'runs', 'tower_runs'):
                con.execute(f'DELETE FROM localro.{table} WHERE account=ANY(%s)', (self.ids,))
            con.execute('DELETE FROM localro.accounts WHERE id=ANY(%s)', (self.ids,))
            con.execute('DELETE FROM local_access.accounts WHERE id=ANY(%s)', (self.entry_ids,))
        # sqlite connection context managers commit but do not close. Collect
        # released temporary admin connections before Windows removes the file.
        import gc
        gc.collect()
        self.temporary.cleanup()


def main():
    fixture = IntegrationFixture()
    try:
        print(json.dumps(fixture.start()), flush=True)
        for line in sys.stdin:
            body = json.loads(line)
            if body.get('action') == 'stop':
                break
            try:
                print(json.dumps(fixture.command(body)), flush=True)
            except Exception:
                print(json.dumps({'ok': False, 'error': 'QA command failed'}), flush=True)
    finally:
        fixture.close()


if __name__ == '__main__':
    main()

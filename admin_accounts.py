"""Local administrator identities. SQLite stays beside the private bootstrap credential."""
from contextlib import closing
import hashlib
import json
from pathlib import Path
import re
import sqlite3

from access_control import AccessError, hash_password, validate_account, verify_password


class AdminAccounts:
    def __init__(self, config):
        config = Path(config)
        credential = json.loads(config.read_text('utf8'))
        name = credential.get('username', '')
        if not re.fullmatch(r'[A-Za-z0-9_-]{3,32}', name):
            raise ValueError('Invalid bootstrap administrator')
        if (credential.get('algorithm'),credential.get('n'),credential.get('r'),credential.get('p')) != ('scrypt',131072,8,1):
            raise ValueError('Invalid bootstrap credential')
        if len(bytes.fromhex(credential['salt'])) != 32 or len(bytes.fromhex(credential['hash'])) != 64:
            raise ValueError('Invalid bootstrap credential length')
        self.path = config.with_suffix('.sqlite3')
        self.dummy = credential
        fingerprint = hashlib.sha256(json.dumps(credential, sort_keys=True).encode()).hexdigest()
        with closing(self.connect()) as con, con:
            con.executescript('''
                CREATE TABLE IF NOT EXISTS administrators (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    name TEXT NOT NULL COLLATE NOCASE UNIQUE,
                    credential TEXT NOT NULL,
                    enabled INTEGER NOT NULL DEFAULT 1,
                    protected INTEGER NOT NULL DEFAULT 0,
                    auth_version INTEGER NOT NULL DEFAULT 1,
                    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
                    last_login TEXT
                );
                CREATE UNIQUE INDEX IF NOT EXISTS single_primary ON administrators(protected) WHERE protected=1;
                CREATE TABLE IF NOT EXISTS metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL);
                CREATE TABLE IF NOT EXISTS audit (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    actor TEXT NOT NULL, action TEXT NOT NULL, target TEXT NOT NULL,
                    at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
                );
                CREATE TRIGGER IF NOT EXISTS protect_primary_delete BEFORE DELETE ON administrators
                    WHEN OLD.protected=1 BEGIN SELECT RAISE(ABORT,'protected administrator'); END;
                CREATE TRIGGER IF NOT EXISTS protect_primary_update BEFORE UPDATE ON administrators
                    WHEN OLD.protected=1 AND (NEW.enabled<>1 OR NEW.protected<>1 OR NEW.name<>OLD.name)
                    BEGIN SELECT RAISE(ABORT,'protected administrator'); END;
            ''')
            con.execute('BEGIN IMMEDIATE')
            primary = con.execute('SELECT * FROM administrators WHERE protected=1').fetchone()
            if primary is None:
                con.execute('INSERT INTO administrators(name,credential,protected) VALUES(?,?,1)',(name,json.dumps(credential)))
                con.execute('INSERT INTO audit(actor,action,target) VALUES(?,?,?)',(name,'bootstrap',name))
            else:
                old = con.execute("SELECT value FROM metadata WHERE key='bootstrap' ").fetchone()
                if old is None or old['value'] != fingerprint:
                    # Setup-Admin may reset the existing primary password offline,
                    # but can never silently rename it or replace other admins.
                    if primary['name'].lower() != name.lower():
                        raise ValueError('主要管理員帳號不可變更；請使用原帳號重新設定密碼。')
                    con.execute('UPDATE administrators SET credential=?,auth_version=auth_version+1 WHERE id=?',(json.dumps(credential),primary['id']))
                    con.execute('INSERT INTO audit(actor,action,target) VALUES(?,?,?)',(name,'local-password-reset',name))
            con.execute("INSERT OR REPLACE INTO metadata(key,value) VALUES('bootstrap',?)",(fingerprint,))

    def connect(self):
        con = sqlite3.connect(self.path, timeout=10)
        con.row_factory = sqlite3.Row
        return con

    @staticmethod
    def public(row):
        if row is None: return None
        result = {key:row[key] for key in ('id','name','enabled','protected','auth_version','created_at','last_login')}
        result['enabled'] = bool(result['enabled'])
        result['protected'] = bool(result['protected'])
        return result

    def list(self):
        with closing(self.connect()) as con:
            return [self.public(r) for r in con.execute('SELECT * FROM administrators ORDER BY protected DESC,id')]

    def get(self, aid):
        with closing(self.connect()) as con:
            return self.public(con.execute('SELECT * FROM administrators WHERE id=?',(aid,)).fetchone())

    def login(self, name, password):
        if not isinstance(name,str) or not re.fullmatch(r'[A-Za-z0-9_-]{3,32}',name) or not isinstance(password,str) or len(password)>128:
            raise AccessError('管理員帳號或密碼不正確，或帳號已停用。',401)
        with closing(self.connect()) as con, con:
            row=con.execute('SELECT * FROM administrators WHERE name=?',(name,)).fetchone()
            matches=verify_password(password,json.loads(row['credential']) if row else self.dummy)
            if not matches or row is None or not row['enabled']:
                raise AccessError('管理員帳號或密碼不正確，或帳號已停用。',401)
            con.execute('BEGIN IMMEDIATE')
            current=con.execute('SELECT * FROM administrators WHERE id=?',(row['id'],)).fetchone()
            if current is None or not current['enabled'] or current['credential']!=row['credential'] or current['auth_version']!=row['auth_version']:
                raise AccessError('管理員登入已失效，請重新登入。',401)
            con.execute("UPDATE administrators SET last_login=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?",(row['id'],))
            return self.public(con.execute('SELECT * FROM administrators WHERE id=?',(row['id'],)).fetchone())

    def manage(self, principal, action, body):
        credential = None
        if action == 'create':
            name = validate_account(body.get('username'),body.get('password'))
            credential = hash_password(body['password'])
        try:
            with closing(self.connect()) as con, con:
                con.execute('BEGIN IMMEDIATE')
                actor_id=principal.get('id') if isinstance(principal,dict) else None
                actor=con.execute('SELECT * FROM administrators WHERE id=? AND enabled=1',(actor_id,)).fetchone()
                if actor is None or actor['auth_version']!=principal.get('auth_version'):
                    raise AccessError('管理員登入已失效，請重新登入。',401)
                if action == 'create':
                    if con.execute('SELECT 1 FROM administrators WHERE name=?',(name,)).fetchone():
                        raise AccessError('此管理員帳號已存在，請換一個名稱。',409)
                    row=con.execute('INSERT INTO administrators(name,credential) VALUES(?,?) RETURNING *',(name,json.dumps(credential))).fetchone()
                else:
                    aid=body.get('id')
                    if type(aid) is not int: raise AccessError('管理員編號不正確。')
                    row=con.execute('SELECT * FROM administrators WHERE id=?',(aid,)).fetchone()
                    if row is None: raise AccessError('此管理員已不存在，請重新整理。',404)
                    name=row['name']
                    if row['protected'] or row['id']==actor_id:
                        raise AccessError('不能停用或刪除主要管理員，或目前登入的自己。',403)
                    if action == 'delete':
                        if body.get('name')!=name: raise AccessError('管理員帳號名稱不一致。')
                        con.execute('DELETE FROM administrators WHERE id=?',(aid,))
                    elif action in ('enable','disable'):
                        row=con.execute('UPDATE administrators SET enabled=?,auth_version=auth_version+1 WHERE id=? RETURNING *',(int(action=='enable'),aid)).fetchone()
                    else: raise AccessError('不支援的操作。')
                con.execute('INSERT INTO audit(actor,action,target) VALUES(?,?,?)',(actor['name'],action,name))
                return self.public(row)
        except sqlite3.IntegrityError:
            raise AccessError('管理員資料已變更或受保護，請重新整理。',409) from None

    def audit(self):
        with closing(self.connect()) as con:
            return [dict(r) for r in con.execute('SELECT * FROM audit ORDER BY id DESC LIMIT 200')]

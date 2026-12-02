"""Private entrance credentials and PostgreSQL store, separate from game accounts."""
from collections import OrderedDict, deque
import hashlib
import hmac
import json
from pathlib import Path
import re
import secrets
import threading
import time


class AccessError(ValueError):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.status = status


def hash_password(password):
    salt = secrets.token_bytes(32)
    digest = hashlib.scrypt(password.encode('utf8'), salt=salt, n=131072, r=8, p=1,
                            dklen=64, maxmem=268435456)
    return {'algorithm': 'scrypt', 'n': 131072, 'r': 8, 'p': 1,
            'salt': salt.hex(), 'hash': digest.hex()}


def verify_password(password, record):
    if not isinstance(password, str) or not 1 <= len(password) <= 128:
        return False
    try:
        if (record['algorithm'], record['n'], record['r'], record['p']) != ('scrypt', 131072, 8, 1):
            return False
        salt, expected = bytes.fromhex(record['salt']), bytes.fromhex(record['hash'])
        if len(salt) != 32 or len(expected) != 64: return False
        actual = hashlib.scrypt(password.encode('utf8'), salt=salt, n=131072, r=8, p=1,
                                dklen=64, maxmem=268435456)
        return hmac.compare_digest(actual, expected)
    except (KeyError, TypeError, ValueError):
        return False


def validate_account(name, password):
    name = name.strip() if isinstance(name, str) else ''
    if not re.fullmatch(r'[A-Za-z0-9_-]{3,32}', name):
        raise AccessError('帳號須為 3–32 個英文字母、數字、底線或連字號。')
    if not isinstance(password, str) or not 8 <= len(password) <= 128:
        raise AccessError('新玩家密碼須為 8–128 個字元。')
    return name


class LoginLimiter:
    """Bound expensive scrypt work globally and per name without trusting proxy IPs."""
    def __init__(self, clock=time.monotonic):
        self.clock = clock
        self.names = OrderedDict()
        self.global_attempts = deque()
        self.lock = threading.Lock()

    def allow(self, name):
        key = str(name).lower()[:32]
        with self.lock:
            now = self.clock()
            while self.global_attempts and self.global_attempts[0] <= now - 60:
                self.global_attempts.popleft()
            attempts = self.names.setdefault(key, deque())
            self.names.move_to_end(key)
            while len(self.names) > 1024: self.names.popitem(last=False)
            while attempts and attempts[0] <= now - 60: attempts.popleft()
            if len(attempts) >= 6 or len(self.global_attempts) >= 30: return False
            attempts.append(now)
            self.global_attempts.append(now)
            return True


class AccessStore:
    def __init__(self, connect):
        self.connect = connect
        self.dummy = hash_password(secrets.token_urlsafe(32))

    def initialize(self):
        with self.connect() as con:
            con.execute((Path(__file__).with_name('access-schema.sql')).read_text('utf8'))

    @staticmethod
    def public(row):
        return {key: (value.isoformat() if hasattr(value, 'isoformat') else value)
                for key, value in row.items() if key != 'credential'}

    def list_accounts(self):
        with self.connect() as con:
            rows = con.execute('SELECT id,name,enabled,created_at,last_login FROM local_access.accounts ORDER BY id').fetchall()
            return [self.public(row) for row in rows]

    def create(self, name, password):
        from psycopg.errors import UniqueViolation
        name = validate_account(name, password)
        credential = json.dumps(hash_password(password))
        try:
            with self.connect() as con:
                row = con.execute('INSERT INTO local_access.accounts(name,credential) VALUES(%s,%s) RETURNING id,name,enabled,created_at,last_login', (name, credential)).fetchone()
                return self.public(row)
        except UniqueViolation:
            raise AccessError('這個帳號已存在，請換一個名稱。', 409) from None

    def login(self, name, password):
        if not isinstance(name, str) or not re.fullmatch(r'[A-Za-z0-9_-]{3,32}', name):
            raise AccessError('帳號或密碼不正確，或此帳號目前無法使用。', 401)
        with self.connect() as con:
            row = con.execute('SELECT * FROM local_access.accounts WHERE lower(name)=lower(%s) FOR UPDATE', (name,)).fetchone()
            matches = verify_password(password, json.loads(row['credential']) if row else self.dummy)
            if not matches or not row or not row['enabled']:
                raise AccessError('帳號或密碼不正確，或此帳號目前無法使用。', 401)
            raw = secrets.token_urlsafe(32)
            con.execute('DELETE FROM local_access.sessions WHERE expires<=now() OR account=%s AND token NOT IN (SELECT token FROM local_access.sessions WHERE account=%s ORDER BY expires DESC LIMIT 9)', (row['id'], row['id']))
            con.execute('INSERT INTO local_access.sessions(token,account) VALUES(%s,%s)', (self.digest(raw), row['id']))
            con.execute('UPDATE local_access.accounts SET last_login=now() WHERE id=%s', (row['id'],))
            return raw

    @staticmethod
    def digest(token):
        return hashlib.sha256(token.encode('ascii')).hexdigest()

    def valid_session(self, token):
        if not isinstance(token, str) or not re.fullmatch(r'[A-Za-z0-9_-]{43}', token): return False
        with self.connect() as con:
            row = con.execute('SELECT a.id FROM local_access.sessions s JOIN local_access.accounts a ON a.id=s.account WHERE s.token=%s AND s.expires>now() AND a.enabled', (self.digest(token),)).fetchone()
            return bool(row)

    def logout(self, token):
        if isinstance(token, str) and re.fullmatch(r'[A-Za-z0-9_-]{43}', token):
            with self.connect() as con:
                con.execute('DELETE FROM local_access.sessions WHERE token=%s', (self.digest(token),))

    def set_enabled(self, account_id, enabled):
        if type(account_id) is not int or type(enabled) is not bool: raise AccessError('帳號操作格式不正確。')
        with self.connect() as con:
            row = con.execute('UPDATE local_access.accounts SET enabled=%s WHERE id=%s RETURNING id', (enabled, account_id)).fetchone()
            if not row: raise AccessError('帳號已不存在，請重新整理。', 404)
            if not enabled: con.execute('DELETE FROM local_access.sessions WHERE account=%s', (account_id,))

    def delete(self, account_id, name):
        if type(account_id) is not int or not isinstance(name, str): raise AccessError('帳號操作格式不正確。')
        with self.connect() as con:
            row = con.execute('DELETE FROM local_access.accounts WHERE id=%s AND name=%s RETURNING id', (account_id, name)).fetchone()
            if not row: raise AccessError('帳號名稱不符或已不存在，請重新整理。', 409)

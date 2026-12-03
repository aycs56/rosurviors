"""Independent server-wide Base / Job EXP rates; writes require local admin auth."""
import math
from pathlib import Path
from psycopg.types.json import Jsonb
from access_control import AccessError

DEFAULTS = {'base': 1, 'job': 1}


def validate(values):
    if not isinstance(values, dict) or set(values) != set(DEFAULTS):
        raise AccessError('經驗值設定不完整，請重新載入。')
    for value in values.values():
        if (type(value) not in (int, float) or not math.isfinite(value)
                or not 0 <= value <= 100
                or abs(value * 1000 - round(value * 1000)) > 1e-7):
            raise AccessError('經驗倍率須為 0–100 倍，最多三位小數。')
    return dict(values)


def original_snapshot():
    return {'version': 0, 'values': dict(DEFAULTS)}


def snapshot(con):
    row = con.execute('SELECT version,values FROM localro.experience_settings WHERE singleton=1').fetchone()
    return {'version': row['version'], 'values': validate(row['values'])} if row else original_snapshot()


class ExperienceStore:
    def __init__(self, connect):
        self.connect = connect

    def initialize(self):
        with self.connect() as con:
            con.execute(Path(__file__).with_name('experience-schema.sql').read_text('utf8'))
            con.execute('INSERT INTO localro.experience_settings(singleton,version,values) VALUES(1,0,%s) ON CONFLICT DO NOTHING', (Jsonb(DEFAULTS),))

    @staticmethod
    def response(row):
        return {'ok': True, 'version': row['version'], 'values': validate(row['values']),
                'defaults': dict(DEFAULTS), 'updatedBy': row['updated_by'],
                'updatedAt': row['updated_at'].isoformat() if row['updated_at'] else None}

    def get(self):
        with self.connect() as con:
            return self.response(con.execute('SELECT * FROM localro.experience_settings WHERE singleton=1').fetchone())

    def save(self, actor, body):
        version = body.get('version')
        if type(version) is not int or version < 0:
            raise AccessError('設定版本不正確，請重新載入。', 409)
        values = validate(body.get('values'))
        if not isinstance(actor, dict) or type(actor.get('id')) is not int or not isinstance(actor.get('name'), str):
            raise AccessError('管理員身分無效。', 401)
        with self.connect() as con:
            old = con.execute('SELECT * FROM localro.experience_settings WHERE singleton=1 FOR UPDATE').fetchone()
            if old['version'] != version:
                raise AccessError('其他管理員已更新經驗倍率，請重新載入後再調整。', 409)
            if old['values'] == values:
                return self.response(old)
            row = con.execute('UPDATE localro.experience_settings SET version=version+1,values=%s,updated_by=%s,updated_at=now() WHERE singleton=1 RETURNING *', (Jsonb(values), actor['name'])).fetchone()
            con.execute('INSERT INTO localro.experience_audit(version,actor_id,actor_name,before_values,after_values) VALUES(%s,%s,%s,%s,%s)', (row['version'], actor['id'], actor['name'], Jsonb(old['values']), Jsonb(values)))
            return self.response(row)

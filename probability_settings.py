"""Validated, versioned game probabilities. Only local admin commands may write."""
import json
import math
from pathlib import Path
from copy import deepcopy
from psycopg.types.json import Jsonb
from access_control import AccessError
import experience_settings as experience

ROOT = Path(__file__).resolve().parent
DEFINITION = json.loads((ROOT / 'probability-defaults.json').read_text('utf8'))
DEFAULTS = DEFINITION['values']
POOLS = DEFINITION['pools']


def validate(values):
    if not isinstance(values, dict) or set(values) != set(DEFAULTS):
        raise AccessError('設定項目不完整，請重新載入後再試。')
    for key, value in values.items():
        if type(value) not in (int, float) or not math.isfinite(value):
            raise AccessError('機率及權重必須是有效數字。')
        if key.startswith('gacha.weight.'):
            if value != int(value) or not 0 <= value <= 10000:
                raise AccessError('外觀權重必須是 0–10,000 的整數。')
        elif not 0 <= value <= 100 or abs(value*1000-round(value*1000)) > 1e-7:
            raise AccessError('機率須為 0–100%，最多三位小數。')
    for prefix in ('drop.normalGear', 'drop.bossOtherGear'):
        if values[prefix+'Min'] > values[prefix+'Max']:
            raise AccessError('最低機率不可高於最高機率。')
    for pool in POOLS:
        if sum(values[f'gacha.weight.{pool["ball"]}.{c["id"]}'] for c in pool['cosmetics']) <= 0:
            raise AccessError(pool['name']+'至少一件外觀的權重須大於 0。')
    return dict(values)


def original_snapshot():
    return {'version': 0, 'values': dict(DEFAULTS)}


def snapshot(con):
    row = con.execute('SELECT version,values FROM localro.probability_settings WHERE singleton=1').fetchone()
    if not row:
        return original_snapshot()
    return {'version': row['version'], 'values': validate(row['values']),
            'experience': experience.snapshot(con), 'targetCardCap': 15, 'extendedTalentRules': 1, 'secondTalentRules': 1, 'secondAffixRules': 1}


class ProbabilityStore:
    def __init__(self, connect): self.connect = connect

    def initialize(self):
        experience.ExperienceStore(self.connect).initialize()
        with self.connect() as con:
            con.execute((ROOT/'probability-schema.sql').read_text('utf8'))
            con.execute('INSERT INTO localro.probability_settings(singleton,version,values) VALUES(1,0,%s) ON CONFLICT DO NOTHING', (Jsonb(DEFAULTS),))
            # Pre-upgrade in-flight games used the original rules, never today's edits.
            for table in ('runs', 'tower_runs'):
                con.execute(f'UPDATE localro.{table} SET probabilities=%s WHERE probabilities IS NULL', (Jsonb(original_snapshot()),))

    @staticmethod
    def response(row):
        return {'ok': True, 'version': row['version'], 'values': validate(row['values']),
                'defaults': dict(DEFAULTS), 'pools': deepcopy(POOLS),
                'updatedBy': row['updated_by'],
                'updatedAt': row['updated_at'].isoformat() if row['updated_at'] else None}

    def get(self):
        with self.connect() as con:
            return self.response(con.execute('SELECT * FROM localro.probability_settings WHERE singleton=1').fetchone())

    def save(self, actor, body):
        version = body.get('version')
        if type(version) is not int or version < 0:
            raise AccessError('設定版本不正確，請重新載入。', 409)
        values = validate(body.get('values'))
        if not isinstance(actor, dict) or type(actor.get('id')) is not int or not isinstance(actor.get('name'), str):
            raise AccessError('管理員身分無效。', 401)
        with self.connect() as con:
            old = con.execute('SELECT * FROM localro.probability_settings WHERE singleton=1 FOR UPDATE').fetchone()
            if old['version'] != version:
                raise AccessError('其他管理員已更新設定，本次未儲存。請重新載入最新設定後再調整。', 409)
            if old['values'] == values:
                return self.response(old)
            row = con.execute('UPDATE localro.probability_settings SET version=version+1,values=%s,updated_by=%s,updated_at=now() WHERE singleton=1 RETURNING *', (Jsonb(values),actor['name'])).fetchone()
            con.execute('INSERT INTO localro.probability_audit(version,actor_id,actor_name,before_values,after_values) VALUES(%s,%s,%s,%s,%s)', (row['version'],actor['id'],actor['name'],Jsonb(old['values']),Jsonb(values)))
            return self.response(row)

"""Disposable real QA server for the single-browser party rejoin journey."""
import asyncio
import importlib.util
import json
import os
from pathlib import Path
import secrets
import sys
import psycopg
from psycopg.types.json import Jsonb

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('fixture', ROOT / 'scripts/test-probability-social.py')
fixture = importlib.util.module_from_spec(spec)
spec.loader.exec_module(fixture)


class Journey(fixture.ProbabilitySocial):
    async def make_user(self, label):
        user = await super().make_user(label)
        user['password'] = secrets.token_urlsafe(20)
        with self.backend.connect() as con:
            con.execute('UPDATE localro.accounts SET password_hash=%s WHERE id=%s',
                        (self.backend.password_hash(user['password']), user['id']))
            if label == 'Alpha':
                if os.environ.get('QA_SOURCE_PLAYER'):
                    config = json.loads(Path(os.environ['QA_SOURCE_CONFIG']).read_text('utf8'))
                    with psycopg.connect(config['database_url'], options='-c default_transaction_read_only=on') as source:
                        doc = source.execute('SELECT doc FROM localro.accounts WHERE name=%s', (os.environ['QA_SOURCE_PLAYER'],)).fetchone()[0]
                    chars = json.loads(doc['characters.v1'])
                    for i, char in enumerate(chars):
                        char['name'] = f'QAReplay{i}'
                    doc['characters.v1'] = json.dumps(chars)
                    con.execute('UPDATE localro.accounts SET doc=%s WHERE id=%s', (Jsonb(doc), user['id']))
                    user['character'] = next(c for c in chars if c['job'] == 'archer')
                    user['existing'] = True
                else:
                    con.execute("UPDATE localro.accounts SET doc='{}' WHERE id=%s", (user['id'],))
        return user


async def main():
    journey = Journey()
    try:
        await journey.asyncSetUp()
        settings = {'origin': journey.origin, 'entryToken': journey.entry_token, 'users': journey.users}
        Path(os.environ['QA_REJOIN_CONFIG']).write_text(json.dumps(settings), 'utf8')
        print('QA rejoin server ready', flush=True)
        await asyncio.to_thread(sys.stdin.readline)
    finally:
        await journey.cleanup()
        print('QA rejoin accounts cleaned', flush=True)


if __name__ == '__main__':
    asyncio.run(main())

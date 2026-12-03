"""Disposable admin HTTP host for tooltip QA. Stdout is a private credential pipe."""
import json
from pathlib import Path
import secrets
import sys
import tempfile
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT=Path(__file__).resolve().parents[1]
sys.path[:0]=[str(ROOT),str(ROOT/'scripts')]
from access_control import hash_password, AccessError
from access_admin import AdminServer
from mail_rewards import MailStore

def no_database(): raise RuntimeError('Tooltip QA must not access a database')
store=MailStore(no_database)
def execute(body):
    if body['action']=='mail-catalog': return {'ok':True,'items':store.catalog()}
    if body['action']=='mail-item-info': return store.item_info(body)
    if body['action']=='mail-players': return {'ok':True,'players':[]}
    raise AccessError('QA read-only host',403)

class Preview(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kwargs): super().__init__(*args,directory=str(ROOT),**kwargs)
    def log_message(self,*args): pass
    def do_GET(self):
        target=Path(self.translate_path(self.path)).resolve()
        allowed=[ROOT/'docs/ai-team/design',ROOT/'client/assets',ROOT/'tools/access-admin']
        if not target.is_file() or not any(target.is_relative_to(folder.resolve()) for folder in allowed):
            return self.send_error(404)
        super().do_GET()

with tempfile.TemporaryDirectory(prefix='ro-tooltip-qa-') as temporary:
    password=secrets.token_urlsafe(24);config=Path(temporary)/'auth.json'
    config.write_text(json.dumps({'version':1,'username':'qa_tooltip',**hash_password(password)}),'utf8')
    admin=AdminServer(config=config,executor=execute);preview=ThreadingHTTPServer(('127.0.0.1',0),Preview)
    threads=[threading.Thread(target=s.serve_forever,daemon=True) for s in (admin,preview)]
    for thread in threads: thread.start()
    try:
        print(json.dumps({'origin':admin.origin,'key':admin.key,'username':'qa_tooltip','password':password,
                          'preview':f'http://127.0.0.1:{preview.server_port}/docs/ai-team/design/mail-admin.html'}),flush=True)
        sys.stdin.readline()
    finally:
        for server in (admin,preview): server.shutdown();server.server_close()
        for thread in threads: thread.join()

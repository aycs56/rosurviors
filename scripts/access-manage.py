"""Fixed administrative commands for native or container runtime; JSON from stdin."""
import json
import os
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import psycopg
from psycopg.rows import dict_row
from access_control import AccessError, AccessStore
from mail_rewards import MailStore
from probability_settings import ProbabilityStore
from experience_settings import ExperienceStore


def manage(store, body):
    if not isinstance(body, dict): raise AccessError('操作格式不正確。')
    action = body.get('action')
    if action == 'list': return {'ok': True, 'accounts': store.list_accounts()}
    if action == 'create': store.create(body.get('username'), body.get('password'))
    elif action == 'toggle': store.set_enabled(body.get('id'), body.get('enabled'))
    elif action == 'delete': store.delete(body.get('id'), body.get('name'))
    else: raise AccessError('不支援的操作。')
    return {'ok': True}


if __name__ == '__main__':
    try:
        raw = sys.stdin.buffer.read(65537)
        if len(raw) > 65536: raise AccessError('資料超過大小限制。', 413)
        body = json.loads(raw)
        connect=lambda: psycopg.connect(os.environ['DATABASE_URL'], row_factory=dict_row,connect_timeout=3)
        if isinstance(body,dict) and str(body.get('action','')).startswith('rates-'):
            store=ProbabilityStore(connect)
            if body['action']=='rates-get': result=store.get()
            elif body['action']=='rates-save': result=store.save(body['actor'],body)
            else: raise AccessError('不支援的操作。')
        elif isinstance(body,dict) and str(body.get('action','')).startswith('experience-'):
            store=ExperienceStore(connect)
            if body['action']=='experience-get': result=store.get()
            elif body['action']=='experience-save': result=store.save(body['actor'],body)
            else: raise AccessError('不支援的操作。')
        elif isinstance(body,dict) and str(body.get('action','')).startswith('mail-'):
            store=MailStore(connect)
            action=body['action']; actor=body['actor']
            if action=='mail-players': result={'ok':True,'players':store.players()}
            elif action=='mail-catalog': result={'ok':True,'items':store.catalog()}
            elif action=='mail-item-info': result=store.item_info(body)
            elif action=='mail-preview': result=store.preview(actor,body)
            elif action=='mail-send': result=store.send(actor,body)
            elif action=='mail-history': result={'ok':True,'history':store.history()}
            elif action=='mail-detail': result={'ok':True,'mail':store.detail(body.get('id'))}
            else: raise AccessError('不支援的操作。')
        else: result = manage(AccessStore(connect), body)
        print(json.dumps(result, ensure_ascii=True))
    except AccessError as error:
        print(json.dumps({'ok': False, 'error': str(error), 'status': error.status}, ensure_ascii=True))
        sys.exit(1)
    except Exception:
        print(json.dumps({'ok': False, 'error': '無法完成操作，請確認遊戲服務與資料庫已啟動。', 'status': 503}, ensure_ascii=True))
        sys.exit(1)

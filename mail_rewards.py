"""Local admin mail and player claims, using the original native item rules."""
import hashlib
import json
import re
import secrets
import subprocess
from pathlib import Path

from psycopg.types.json import Jsonb
from access_control import AccessError

ROOT = Path(__file__).resolve().parent


class MailError(Exception):
    pass


def native_mail(doc, command):
    node = ROOT/'var/runtime/node-v24.19.0-win-x64/node.exe'
    result = subprocess.run([str(node) if node.exists() else 'node', str(ROOT/'scripts/native-ledger.mjs')],
                            input=json.dumps({'doc': doc, 'mail': command}), capture_output=True,
                            text=True, encoding='utf8', timeout=25)
    if result.returncode:
        raise MailError(result.stderr if result.stderr in ('bad','mailFull') else 'native')
    return json.loads(result.stdout)


def identifier(value):
    if type(value) is not int or not 0 < value < 2**53:
        raise AccessError('識別碼不正確。')
    return value


def mail_configuration(entries):
    """Compare already validated choices, ignoring editor defaults and row order."""
    result=[]
    for entry in entries:
        value={'key':entry['key'],'count':entry['count']}
        if entry['key'].startswith('gear:'):
            affixes=entry.get('affixes')
            value.update(quality=entry.get('quality',0),refine=entry.get('refine',0),
                         affixes=affixes if affixes and any(x is not None for x in affixes) else None)
        result.append(value)
    return sorted(result,key=lambda value:value['key'])


class MailStore:
    def __init__(self, connect): self.connect = connect

    def initialize(self):
        with self.connect() as con: con.execute((ROOT/'mail-schema.sql').read_text('utf8'))

    @staticmethod
    def roster(con):
        rows = con.execute("SELECT id,name,doc->>'characters.v1' AS characters FROM localro.accounts ORDER BY id").fetchall()
        result=[]
        for row in rows:
            try: chars=json.loads(row['characters'] or '[]')
            except ValueError: chars=[]
            result.append({'id':row['id'],'name':row['name'],'char':'、'.join(c.get('name','') for c in chars if isinstance(c,dict)) or '尚未建立角色'})
        return result

    def players(self):
        with self.connect() as con: return self.roster(con)

    def catalog(self): return native_mail({}, {'action':'catalog'})['items']

    def item_info(self, body):
        try: return {'ok': True, **native_mail({}, {'action':'inspect', 'entry':body.get('entry')})}
        except MailError: raise AccessError('無法查詢此物品，請確認品質、精煉與詞條選擇。') from None

    def preview(self, actor, body):
        identifier(actor['id'])
        title=body.get('title'); content=body.get('body'); mode=body.get('mode'); entries=body.get('entries')
        if not isinstance(title,str) or not 1<=len(title.strip())<=80 or not isinstance(content,str) or not 1<=len(content.strip())<=4000:
            raise AccessError('請填寫 1–80 字標題與 1–4,000 字內容。')
        if mode not in ('selected','everyone'): raise AccessError('請選擇發送對象。')
        try: compiled=native_mail({}, {'action':'compile','entries':entries})
        except MailError: raise AccessError('附件不存在，或數量、品質、精煉與詞條選擇不符合遊戲規則。') from None
        wanted=body.get('recipients')
        if not isinstance(wanted,list) or len(wanted)>10000: raise AccessError('玩家名單不正確。')
        wanted=set(identifier(x) for x in wanted)
        with self.connect() as con:
            copy_info={}
            if 'copyFrom' in body:
                source=con.execute('SELECT entries,selected,attach FROM localro.mail_batches WHERE id=%s',
                                   (identifier(body['copyFrom']),)).fetchone()
                if not source: raise AccessError('找不到發送紀錄，請更新紀錄後再試。',404)
                same=mail_configuration(entries)==mail_configuration(source['entries'])
                frozen=source['attach'] is None or source['attach'].get('schema') in ('mail.v2','mail.v3')
                if same and frozen:compiled={'selected':source['selected'],'attach':source['attach']}
                copy_info={'copyFrom':body['copyFrom'],'copyRewardsPreserved':same and frozen,
                           'copyLegacyRewards':same and not frozen}
            roster=self.roster(con)
            recipients=[p for p in roster if mode=='everyone' or p['id'] in wanted]
            if not recipients or mode=='selected' and len(recipients)!=len(wanted): raise AccessError('請重新選擇有效的遊戲玩家。')
            payload={'title':title.strip(),'body':content.strip(),'mode':mode,'entries':entries,**compiled,**copy_info}
            token=secrets.token_urlsafe(32)
            con.execute('DELETE FROM localro.mail_previews WHERE expires<now() AND sent_batch IS NULL')
            con.execute('INSERT INTO localro.mail_previews(token,actor_id,payload,recipients) VALUES(%s,%s,%s,%s)',
                        (hashlib.sha256(token.encode()).hexdigest(),actor['id'],Jsonb(payload),Jsonb(recipients)))
        return {'ok':True,'token':token,**payload,'recipients':recipients,'count':len(recipients)}

    def send(self,actor,body):
        token=body.get('token')
        if not isinstance(token,str) or not re.fullmatch(r'[A-Za-z0-9_-]{43}',token): raise AccessError('預覽已失效，請重新確認。',409)
        with self.connect() as con:
            preview=con.execute('SELECT *,expires>now() AS valid FROM localro.mail_previews WHERE token=%s AND actor_id=%s FOR UPDATE',
                                (hashlib.sha256(token.encode()).hexdigest(),actor['id'])).fetchone()
            if not preview: raise AccessError('預覽已失效，請重新確認。',409)
            if preview['sent_batch']:
                return {'ok':True,'id':preview['sent_batch'],'delivered':len(preview['recipients']),'again':True}
            if not preview['valid']: raise AccessError('預覽已逾時，請返回上一步重新確認。',409)
            p=preview['payload']; ids=[r['id'] for r in preview['recipients']]
            # This statement defines the delivery audience snapshot. Row key locks
            # protect recipients from deletion without blocking unrelated save updates.
            current=[r['id'] for r in con.execute('SELECT id FROM localro.accounts ORDER BY id FOR KEY SHARE').fetchall()]
            if (p['mode']=='everyone' and ids!=current) or not set(ids)<=set(current):
                raise AccessError('玩家名單已變更，請返回上一步重新預覽。',409)
            batch=con.execute('INSERT INTO localro.mail_batches(actor_id,sender,title,body,entries,selected,attach,mode,recipients) VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s) RETURNING id',
                (actor['id'],actor['name'],p['title'],p['body'],Jsonb(p['entries']),Jsonb(p['selected']),Jsonb(p['attach']) if p['attach'] else None,p['mode'],Jsonb(preview['recipients']))).fetchone()['id']
            con.execute('INSERT INTO localro.mail_deliveries(batch,account) SELECT %s,unnest(%s::bigint[])',(batch,ids))
            con.execute('UPDATE localro.mail_previews SET sent_batch=%s WHERE token=%s',(batch,preview['token']))
        return {'ok':True,'id':batch,'delivered':len(ids)}

    @staticmethod
    def batch_rows(con, bid=None):
        rows=con.execute('SELECT b.*, (SELECT count(*) FROM localro.mail_deliveries d WHERE d.batch=b.id AND d.claimed_at IS NOT NULL) AS claimed FROM localro.mail_batches b '+('WHERE b.id=%s ' if bid else '')+'ORDER BY b.id DESC', (bid,) if bid else ()).fetchall()
        for row in rows:
            row['at']=row.pop('created_at').isoformat();row['attachments']=row.pop('selected');row.pop('attach')
            if bid is None:row.pop('entries')
        return rows

    def history(self):
        with self.connect() as con: return self.batch_rows(con)

    def detail(self,bid):
        with self.connect() as con:
            rows=self.batch_rows(con,identifier(bid))
            if not rows: raise AccessError('找不到發送紀錄。',404)
            return rows[0]


def inbox(con,aid):
    rows=con.execute('SELECT d.*,b.title,b.body,b.attach,b.created_at FROM localro.mail_deliveries d JOIN localro.mail_batches b ON b.id=d.batch WHERE d.account=%s AND d.deleted_at IS NULL ORDER BY d.id DESC',(aid,)).fetchall()
    mail=[{'id':r['id'],'kind':'gift' if r['attach'] else 'notice','at':r['created_at'].isoformat(),
           'title':{lang:r['title'] for lang in ('es','en','zh')},'body':{lang:r['body'] for lang in ('es','en','zh')},
           'attach':r['attach'],'read':bool(r['read_at']),'claimed':bool(r['claimed_at'])} for r in rows]
    return {'mail':mail,'unread':sum(not m['read'] for m in mail),'pending':sum(bool(m['attach']) and not m['claimed'] for m in mail)}


def player_mail(con,aid,action,body):
    if action=='mail/read': con.execute('UPDATE localro.mail_deliveries SET read_at=coalesce(read_at,now()) WHERE account=%s AND deleted_at IS NULL',(aid,))
    elif action=='mail/delete':
        mid=body.get('id')
        if type(mid) is not int: raise MailError('bad')
        row=con.execute('UPDATE localro.mail_deliveries d SET deleted_at=now() FROM localro.mail_batches b WHERE d.batch=b.id AND d.id=%s AND d.account=%s AND (b.attach IS NULL OR d.claimed_at IS NOT NULL) RETURNING d.id',(mid,aid)).fetchone()
        if not row: raise MailError('missing')
    elif action!='mail': raise MailError('bad')
    return inbox(con,aid)


def claim(con,account,mid):
    if type(mid) is not int: raise MailError('bad')
    row=con.execute('SELECT d.*,b.entries,b.attach FROM localro.mail_deliveries d JOIN localro.mail_batches b ON b.id=d.batch WHERE d.id=%s AND d.account=%s AND d.deleted_at IS NULL FOR UPDATE OF d',(mid,account['id'])).fetchone()
    if not row or not row['attach']: raise MailError('missing')
    if row['claimed_at']: return account
    # Old entries-only batches retain their original grant behavior. Versioned
    # batches use the exact preview snapshot, including each rolled affix.
    command={'action':'grant'}
    if isinstance(row['attach'],dict) and 'schema' in row['attach']:
        command['attach']=row['attach']
    else:
        command['entries']=row['entries']
    result=native_mail(account['doc'],command)
    updated=con.execute('UPDATE localro.accounts SET doc=%s,rev=rev+1 WHERE id=%s RETURNING *',(Jsonb(result['doc']),account['id'])).fetchone()
    con.execute('UPDATE localro.mail_deliveries SET claimed_at=now(),read_at=coalesce(read_at,now()) WHERE id=%s',(mid,))
    return updated

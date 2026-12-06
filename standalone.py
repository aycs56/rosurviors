"""Loopback deployment backend for the preserved RO Survivors browser client."""
import asyncio
from collections import defaultdict, deque
import hashlib
import hmac
import json
import math
import os
from pathlib import Path
import re
import secrets
import subprocess
import sys
import time

from aiohttp import web, WSMsgType
import psycopg
import tower
import tower_records
import mail_rewards
import probability_settings as probabilities
import party_loot
from access_web import AccessGate, AccessWebSocket, same_origin
from social import SocialHub, SOCIAL_KEY
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

ROOT=Path(__file__).resolve().parent
DSN=os.environ['DATABASE_URL']
BUILD='9742f92f6'
LOCAL_VERSION='second-jobs-1'
limits=defaultdict(deque)
RULES=json.loads((ROOT/'client/rules.json').read_text('utf8'))

def native(doc,body,run=None):
    result=subprocess.run(['node',str(ROOT/'scripts/native-ledger.mjs')],input=json.dumps({'doc':doc,'body':body,'run':run},default=str),capture_output=True,text=True,encoding='utf8',timeout=20)
    if result.returncode:
        code=result.stderr if result.stderr in ('bad','missing','unsupported') else 'native'
        raise Reject(code,501 if code=='unsupported' else 400)
    return json.loads(result.stdout)

def connect():
    try:
        return psycopg.connect(DSN,row_factory=dict_row,connect_timeout=3)
    except psycopg.OperationalError:
        # Retry a failed connection startup before any transaction has begun.
        return psycopg.connect(DSN,row_factory=dict_row,connect_timeout=3)
def password_hash(password,salt=None):
    salt=salt or secrets.token_hex(16)
    return salt+':'+hashlib.scrypt(password.encode(),salt=bytes.fromhex(salt),n=16384,r=8,p=1).hex()

class Reject(Exception):
    def __init__(self,code,status=400,**extra): self.body={'error':code,**extra}; self.status=status

def bounded(value,depth=0):
    if depth>32: raise Reject('bad')
    if isinstance(value,dict):
        if len(value)>10000: raise Reject('bad')
        for k,v in value.items():
            if not isinstance(k,str) or len(k)>200: raise Reject('bad')
            bounded(v,depth+1)
    elif isinstance(value,list):
        if len(value)>20000: raise Reject('bad')
        for v in value: bounded(v,depth+1)
    elif isinstance(value,str):
        if len(value)>4000000: raise Reject('bad')
    elif isinstance(value,(int,float)) and (not math.isfinite(value) or abs(value)>1e15): raise Reject('bad')
    elif value is not None and not isinstance(value,(bool,int,float)): raise Reject('bad')

def valid_doc(doc):
    if not isinstance(doc,dict) or len(doc)>300: raise Reject('bad')
    for k,v in doc.items():
        if not re.fullmatch(r'[\w.-]{1,160}',k) or not isinstance(v,str): raise Reject('bad')
        try: parsed=json.loads(v)
        except ValueError: raise Reject('bad')
        bounded(parsed)
        if k=='characters.v1':
            if not isinstance(parsed,list) or len(parsed)>15: raise Reject('bad')
            ids=[c.get('id') for c in parsed if isinstance(c,dict)]
            if len(ids)!=len(parsed) or len(set(ids))!=len(ids): raise Reject('bad')
    return doc

def client_reply(value):
    # The equipment UI reads uids even when no trading is available locally.
    return value|{'px':1,'trade':{'uids':[],'bound':[],'cards':{},'ores':{},'kafra':0}}

def save_reply(account):
    return client_reply({k:account[k] for k in ('id','name','rev','doc','recovery')})|{'pending':[]}

def validate_projection(old_doc,new_doc,pet_accessory_cost=0):
    old=json.loads(old_doc.get('account.v1','{}'));new=json.loads(new_doc.get('account.v1','{}'))
    balance=old.get('kafra',0);remaining=new.get('kafra',0)
    if (type(pet_accessory_cost) is not int or pet_accessory_cost<0 or
            type(balance) is not int or type(remaining) is not int or
            balance<pet_accessory_cost or remaining!=balance-pet_accessory_cost):
        raise Reject('authority',403)
    for field,default in [('materials',{}),('jewels',{}),('dust',0),('unlocks',[])]:
        if old.get(field,default)!=new.get(field,default):raise Reject('authority',403)
    before={x['uid']:x for x in old.get('inventory',[])}
    after={x['uid']:x for x in new.get('inventory',[])}
    if len(after)!=len(new.get('inventory',[])):raise Reject('authority',403)
    existing={c['id'] for c in json.loads(old_doc.get('characters.v1','[]'))}
    chars={c['id']:c for c in json.loads(new_doc.get('characters.v1','[]'))}
    deleted=existing-chars.keys()
    for uid in before.keys()-after.keys():
        item=before[uid]
        if item.get('owner') not in deleted or not RULES['items'].get(str(item.get('itemId')),{}).get('starter'):
            raise Reject('authority',403)
    for previous in json.loads(old_doc.get('characters.v1','[]')):
        character=chars.get(previous['id'])
        if not character:continue
        def progress(c):
            p=c.get('endless') or {}
            return {k:p.get(k,v) for k,v in {'reached':1,'best':0,'earned':0,'spent':0,'ups':{},'skills':[]}.items()}
        if progress(previous)!=progress(character):raise Reject('authority',403)
        if previous.get('storyWeapon') and not character.get('storyWeapon'):raise Reject('authority',403)
        if previous.get('storyWeaponIds') and previous['storyWeaponIds']!=character.get('storyWeaponIds'):raise Reject('authority',403)
        completed={stage for stage in previous.get('stagesCleared',[]) if RULES['stages'].get(stage,{}).get('story')}
        if not completed<=set(character.get('stagesCleared',[])):raise Reject('authority',403)
    for uid,item in after.items():
        if uid in before:
            for field in ('itemId','quality','affixes','ilvl','tier','refine','owner'):
                if item.get(field)!=before[uid].get(field):raise Reject('authority',403)
        else:
            definition=RULES['items'].get(str(item.get('itemId')),{})
            owner=item.get('owner')
            # The shipped character creator may supply a starter without an owner field.
            # Shared starter armor has no jobs restriction in the preserved rules.
            candidates=[c for cid,c in chars.items() if cid not in existing and (not definition.get('jobs') or c['job'] in definition['jobs'])]
            if not definition.get('starter') or not candidates or owner is not None and owner not in {c['id'] for c in candidates}:raise Reject('authority',403)
            if item.get('quality',0)!=0 or item.get('affixes',[]):raise Reject('authority',403)
    def total_cards(account):
        counts={}
        for key,count in account.get('cards',{}).items():
            if type(count) is not int or count<0:raise Reject('authority',403)
            counts[str(key)]=count
        for item in account.get('inventory',[]):
            for card in item.get('cards',[]):
                if card:counts[str(card)]=counts.get(str(card),0)+1
        return {k:v for k,v in counts.items() if v}
    if total_cards(old)!=total_cards(new):raise Reject('authority',403)

def authenticate(con,token):
    digest=hashlib.sha256(token.encode()).hexdigest()
    row=con.execute('SELECT a.* FROM localro.accounts a JOIN localro.sessions s ON s.account=a.id WHERE s.token=%s AND s.expires>now() FOR UPDATE OF a',(digest,)).fetchone()
    if not row: raise Reject('session',401)
    return upgrade_second_jobs(con,row)

def upgrade_second_jobs(con,a):
    chars=json.loads(a['doc'].get('characters.v1','[]'))
    if not any(c.get('promotion') and c.get('jobLevel',0)>=50 for c in chars):return a
    result=native(a['doc'],{'op':'secondJobsMigrate'})
    if not result['changed']:return a
    con.execute('INSERT INTO localro.migrations(account,version,before_doc) VALUES(%s,%s,%s) ON CONFLICT DO NOTHING',(a['id'],LOCAL_VERSION,Jsonb(a['doc'])))
    return con.execute('UPDATE localro.accounts SET doc=%s,rev=rev+1 WHERE id=%s RETURNING *',(Jsonb(result['doc']),a['id'])).fetchone()

def dispatch(method,action,b,token):
    with connect() as con:
        if action=='health': return {'ok':True,'build':BUILD,'localVersion':LOCAL_VERSION,'database':'PostgreSQL','version':con.execute('SHOW server_version').fetchone()['server_version']}
        if action in ('register','login'):
            name=b.get('name','');password=b.get('password','')
            if not isinstance(name,str) or not re.fullmatch(r'\w{3,16}',name) or not isinstance(password,str) or not 8<=len(password)<=128: raise Reject('bad')
            if action=='register':
                doc=valid_doc(b.get('doc',{}))
                try: a=con.execute('INSERT INTO localro.accounts(name,password_hash,doc) VALUES(%s,%s,%s) RETURNING *',(name,password_hash(password),Jsonb(doc))).fetchone()
                except psycopg.errors.UniqueViolation: raise Reject('nameTaken',409)
            else:
                a=con.execute('SELECT * FROM localro.accounts WHERE lower(name)=lower(%s) FOR UPDATE',(name,)).fetchone()
                saved=a['password_hash'] if a else '0'*32+':'+'0'*128
                if not hmac.compare_digest(saved,password_hash(password,saved.split(':')[0])) or not a: raise Reject('credentials',401)
            if action=='register':native({}, {'op':'secondJobsValidate','next':doc})
            a=upgrade_second_jobs(con,a)
            raw=secrets.token_urlsafe(32)
            con.execute('INSERT INTO localro.sessions(token,account) VALUES(%s,%s)',(hashlib.sha256(raw.encode()).hexdigest(),a['id']))
            a,pending=party_loot.pending(con,a,sys.modules[__name__])
            return save_reply(a)|{'token':raw,'pending':pending,'probabilities':probabilities.snapshot(con)}
        if action in ('visit','crash'): return {'ok':True}
        a=authenticate(con,token); aid=a['id']
        if action=='logout':
            con.execute('DELETE FROM localro.sessions WHERE token=%s',(hashlib.sha256(token.encode()).hexdigest(),));return {'ok':True}
        if action=='save' and method=='GET':
            a,pending=party_loot.pending(con,a,sys.modules[__name__])
            return save_reply(a)|{'pending':pending,'probabilities':probabilities.snapshot(con)}
        if action=='probabilities':
            if method!='GET':raise Reject('method',405)
            return {'probabilities':probabilities.snapshot(con)}
        if action=='save' and method=='PUT':
            wid=b.get('wid');digest=hashlib.sha256(json.dumps(b,sort_keys=True,separators=(',',':')).encode()).hexdigest()
            if not isinstance(wid,str) or not re.fullmatch('[a-zA-Z0-9_-]{8,80}',wid): raise Reject('bad')
            old=con.execute('SELECT digest,reply FROM localro.writes WHERE account=%s AND wid=%s',(aid,wid)).fetchone()
            if old:
                if old['digest']!=digest: raise Reject('intent',409)
                return client_reply(old['reply'])
            if b.get('rev')!=a['rev']: raise Reject('conflict',409,rev=a['rev'],doc=a['doc'])
            if 'doc' in b: doc=valid_doc(b['doc'])
            else:
                patch=b.get('patch')
                if not isinstance(patch,dict): raise Reject('bad')
                doc=dict(a['doc'])
                for k,v in patch.items():
                    if v is None: doc.pop(k,None)
                    else: doc[k]=v
                valid_doc(doc)
            proof=None
            if b.get('run'):
                if not isinstance(b['run'],str) or not 1<=len(b['run'])<=80:raise Reject('bad')
                proof=con.execute('SELECT * FROM localro.runs WHERE id=%s AND account=%s',(b['run'],aid)).fetchone()
            elif isinstance(b.get('rk'),dict):
                if not isinstance(b['rk'].get('key'),str) or not 1<=len(b['rk']['key'])<=80:raise Reject('bad')
                proof=con.execute('SELECT * FROM localro.runs WHERE key=%s AND account=%s',(b['rk'].get('key'),aid)).fetchone()
            projection_base=a['doc'];story_changed=False
            if proof and RULES['stages'].get(proof['stage'],{}).get('story'):
                claimed=con.execute("SELECT 1 FROM localro.runs WHERE account=%s AND character_id=%s AND stage=%s AND result ? 'storyReward' LIMIT 1",(aid,proof['character_id'],proof['stage'])).fetchone()
                story=native(a['doc'],{'op':'storyRewardSave','next':doc},proof|{'story_reward_claimed':bool(claimed)})
                projection_base=story['baseline'];doc=valid_doc(story['doc']);story_changed=story['changed']
            validation=native(a['doc'],{'op':'secondJobsValidate','next':doc,'purchases':True,'castle':bool(proof and proof['stage']=='prt_castle'),'growth':bool(proof)})
            validate_projection(projection_base,doc,validation['petAccessoryCost'])
            before_chars={c['id']:c for c in json.loads(a['doc'].get('characters.v1','[]'))}
            for character in json.loads(doc.get('characters.v1','[]')):
                before=before_chars.get(character['id'])
                name=character.get('name')
                if before is None and isinstance(name,str) and con.execute(
                    'SELECT 1 FROM localro.names WHERE name=%s AND account=%s AND character_id<>%s',
                    (name.casefold(),aid,character['id']),
                ).fetchone():
                    raise Reject('conflict',409,rev=a['rev'],doc=a['doc'])
                if before and before['job']!=character['job']:
                    con.execute('INSERT INTO localro.migrations(account,version,before_doc) VALUES(%s,%s,%s) ON CONFLICT DO NOTHING',(aid,LOCAL_VERSION+':'+character['id'],Jsonb(a['doc'])))
            if b.get('run'):
                run=con.execute('SELECT * FROM localro.runs WHERE id=%s AND account=%s FOR UPDATE',(b['run'],aid)).fetchone()
                if not run: raise Reject('run',403)
                if story_changed:
                    con.execute("UPDATE localro.runs SET result=coalesce(result,'{}'::jsonb)||%s WHERE id=%s",(Jsonb({'settled':True,'storyReward':story['reward']}),run['id']))
                else:
                    con.execute('UPDATE localro.runs SET result=coalesce(result,%s) WHERE id=%s',(Jsonb({'settled':True}),run['id']))
            elif story_changed:
                # rk is used by an in-flight autosave; preserve the same receipt
                # even if the final explicit run claim follows later.
                con.execute("UPDATE localro.runs SET result=coalesce(result,'{}'::jsonb)||%s WHERE id=%s",(Jsonb({'storyReward':story['reward']}),proof['id']))
            if isinstance(b.get('rk'),dict):party_loot.checkpoint(con,a,b['rk'],sys.modules[__name__])
            row=con.execute('UPDATE localro.accounts SET doc=%s,rev=rev+1 WHERE id=%s RETURNING *',(Jsonb(doc),aid)).fetchone()
            reply=client_reply({'rev':row['rev'],**({'doc':doc} if story_changed else {})})
            con.execute('INSERT INTO localro.writes VALUES(%s,%s,%s,%s)',(aid,wid,digest,Jsonb(reply)))
            return reply
        if action in ('enter','env','questions/decline'):return {'ok':True}
        if action=='name':
            name=b.get('name');cid=b.get('char')
            if not isinstance(name,str) or not 1<=len(name)<=24 or not isinstance(cid,str):raise Reject('bad')
            name=name.casefold()
            reclaim=False
            if b.get('resume') is True:
                saved_ids={character['id'] for character in json.loads(a['doc'].get('characters.v1','[]'))}
                if cid not in saved_ids:
                    reservation=con.execute('SELECT character_id FROM localro.names WHERE name=%s AND account=%s',(name,aid)).fetchone()
                    reclaim=reservation is not None and reservation['character_id'] not in saved_ids|{cid}
            try:
                con.execute('DELETE FROM localro.names WHERE account=%s AND character_id=%s',(aid,cid))
                if reclaim:
                    con.execute('UPDATE localro.names SET character_id=%s WHERE name=%s AND account=%s',(cid,name,aid))
                else:
                    con.execute('INSERT INTO localro.names VALUES(%s,%s,%s)',(name,aid,cid))
            except psycopg.errors.UniqueViolation:raise Reject('nameTaken',409)
            return {'ok':True}
        if action=='run':
            stage=b.get('stage');cid=b.get('char');key=b.get('key') or secrets.token_hex(10)
            if not isinstance(stage,str):raise Reject('bad')
            run_cap(stage,b)
            chars=json.loads(a['doc'].get('characters.v1','[]'))
            if not isinstance(stage,str) or not any(c['id']==cid for c in chars):raise Reject('bad')
            old=con.execute('SELECT * FROM localro.runs WHERE account=%s AND key=%s',(aid,key)).fetchone()
            if old:
                if old['stage']!=stage or old['character_id']!=cid or old['request']!=b:raise Reject('intent',409)
                return party_loot.run_reply(a,old,sys.modules[__name__])
            # Old tabs may finish/retry their existing run. Before a new run,
            # use their existing 426 update prompt: they cannot apply the new
            # authoritative incense document or persist group checkpoints.
            if 'bv' in b and b.get('rewardProtocol')!=1:raise Reject('update',426)
            rid=secrets.token_urlsafe(24)
            rates=probabilities.snapshot(con)
            group=b.get('probabilityGroup')
            if group is not None:
                if not isinstance(group,str) or len(group)>80:raise Reject('bad')
                membership=con.execute('SELECT g.probabilities,m.run_id FROM localro.probability_groups g JOIN localro.probability_group_members m ON m.group_id=g.id WHERE g.id=%s AND m.account=%s AND m.character_id=%s AND NOT m.revoked AND g.stage=%s AND g.expires>now() FOR UPDATE OF m',(group,aid,cid,stage)).fetchone()
                if not membership or membership['run_id'] is not None:raise Reject('party',403)
                rates=membership['probabilities']
                con.execute('UPDATE localro.probability_group_members SET run_id=%s WHERE group_id=%s AND account=%s',(rid,group,aid))
            if b.get('party') is not None and b['party']!=group:raise Reject('party',403)
            # Starting another run relinquishes an unfinished party's allocation;
            # completed pools keep their immutable winners and receipts.
            previous=con.execute("SELECT * FROM localro.runs WHERE account=%s AND probability_group IS NOT NULL AND probability_group IS DISTINCT FROM %s AND NOT reward_state ? 'claimed'",(aid,group)).fetchall()
            for group_key in sorted({r['probability_group'] for r in previous}|({group} if group else set())):
                locked_group=party_loot.locked(con,group_key,sys.modules[__name__])
                if group_key==group and 'pool' in locked_group['loot_state']:raise Reject('partyClosed',409)
            for prior in previous:
                g=party_loot.locked(con,prior['probability_group'],sys.modules[__name__])
                party_loot.advance(con,g,a,sys.modules[__name__])
                if 'pool' not in g['loot_state']:
                    doc,balls=party_loot.personal_reward(a['doc'],prior,sys.modules[__name__])
                    if balls is not None:a=con.execute('UPDATE localro.accounts SET doc=%s,rev=rev+1 WHERE id=%s RETURNING *',(Jsonb(doc),aid)).fetchone()
                    prior['reward_state']['excluded']=True;party_loot.put_run(con,prior)
            run=con.execute('INSERT INTO localro.runs(id,account,key,character_id,stage,request,probabilities,probability_group) VALUES(%s,%s,%s,%s,%s,%s,%s,%s) RETURNING *',(rid,aid,key,cid,stage,Jsonb(b),Jsonb(rates),group)).fetchone()
            a=party_loot.consume_incense(con,a,run,sys.modules[__name__])
            return party_loot.run_reply(a,run,sys.modules[__name__])
        if action=='rare':
            run=con.execute('SELECT * FROM localro.runs WHERE id=%s AND account=%s',(b.get('run'),aid)).fetchone()
            if not run:raise Reject('run',403)
            return party_loot.rare(con,run,sys.modules[__name__])
        if action=='op':
            op=b.get('op')
            if op=='tick':
                if isinstance(b.get('rk'),dict):party_loot.checkpoint(con,a,b['rk'],sys.modules[__name__])
                return {'ok':True}
            if op in ('gloot','gview','gpick','gclaim'):return party_loot.operation(con,a,b,sys.modules[__name__])
            if op=='runstate':
                if b.get('probabilityGroup') is not None:
                    group=b.get('probabilityGroup');cid=b.get('char');stage=b.get('stage')
                    if not isinstance(group,str) or not isinstance(cid,str) or not isinstance(stage,str):raise Reject('bad')
                    joined=con.execute('SELECT m.run_id FROM localro.probability_group_members m JOIN localro.probability_groups g ON g.id=m.group_id WHERE m.group_id=%s AND m.account=%s AND m.character_id=%s AND g.stage=%s AND NOT m.revoked AND (m.run_id IS NOT NULL OR g.expires>now())',(group,aid,cid,stage)).fetchone()
                    if not joined:raise Reject('party',403)
                    if joined['run_id'] is None:return {'s':'new','run':None}
                    r=con.execute('SELECT * FROM localro.runs WHERE id=%s AND account=%s AND character_id=%s AND probability_group=%s',(joined['run_id'],aid,cid,group)).fetchone()
                    if not r:raise Reject('party',403)
                    return {'s':'done' if r['result'] or r['reward_state'].get('done') else 'open','run':r['id'],'key':r['key'],'stage':r['stage'],'gk':r['probability_group'] if r['reward_state'].get('shared') else None,'checkpoint':r['reward_state'].get('checkpoint'),'sl':bool(r['request'].get('sl')),'cap':run_cap(r['stage'],r['request']),'probabilities':r['probabilities']}
                if b.get('probabilitySnapshot') is True:
                    r=con.execute('SELECT result,probabilities,probability_group,reward_state FROM localro.runs WHERE account=%s AND id=%s',(aid,b.get('run'))).fetchone()
                    if not r:raise Reject('run',403)
                else:r=con.execute('SELECT result,probabilities,probability_group,reward_state FROM localro.runs WHERE account=%s AND key=%s',(aid,b.get('key'))).fetchone()
                return {'s':'done' if r and (r['result'] or r['reward_state'].get('done')) else 'open',**({'probabilities':r['probabilities'] or probabilities.original_snapshot(),'gk':r['probability_group'] if r['reward_state'].get('shared') else None,'checkpoint':r['reward_state'].get('checkpoint')} if r else {})}
            if op=='loot':
                r=con.execute('SELECT * FROM localro.runs WHERE account=%s AND key=%s FOR UPDATE',(aid,b.get('key'))).fetchone()
                if not r:raise Reject('run',403)
                if r['reward_state'].get('shared'):
                    if not RULES['stages'][r['stage']].get('season'):raise Reject('party',403)
                    r=party_loot.checkpoint(con,a,b,sys.modules[__name__],final=True)
                    if 'ballsClaimed' in r['reward_state']:return save_reply(a)|{'granted':r['reward_state']['ballsClaimed'],'again':True}
                intent=hashlib.sha256(json.dumps(b,sort_keys=True,separators=(',',':')).encode()).hexdigest()
                if r['result'] and 'granted' in r['result']:
                    if r['result'].get('intent')!=intent:raise Reject('intent',409)
                    return save_reply(a)|{'granted':r['result']['granted'],'again':True}
                r=party_loot.rare_proof(con,r)
                validate_run(r,b)
                result=native(a['doc'],b,r|{'cap':run_cap(r['stage'],r['request']),'balls_only':bool(r['reward_state'].get('shared'))})
                a=con.execute('UPDATE localro.accounts SET doc=%s,rev=rev+1 WHERE id=%s RETURNING *',(Jsonb(result['doc']),aid)).fetchone()
                receipt=(r['result'] or {})|{'granted':result['granted'],'intent':intent}
                con.execute('UPDATE localro.runs SET result=%s WHERE id=%s',(Jsonb(receipt),r['id']))
                return save_reply(a)|{'granted':result['granted']}
            wid=b.get('wid')
            if not isinstance(wid,str) or not re.fullmatch('[a-zA-Z0-9_-]{8,80}',wid):raise Reject('bad')
            digest=hashlib.sha256(json.dumps(b,sort_keys=True,separators=(',',':')).encode()).hexdigest()
            old=con.execute('SELECT digest,reply FROM localro.writes WHERE account=%s AND wid=%s',(aid,wid)).fetchone()
            if old:
                if old['digest']!=digest:raise Reject('intent',409)
                return client_reply(old['reply'])
            if op=='mail':
                try: a=mail_rewards.claim(con,a,b.get('id'))
                except mail_rewards.MailError as error: raise Reject(str(error)) from None
                reply=save_reply(a)
                con.execute('INSERT INTO localro.writes VALUES(%s,%s,%s,%s)',(aid,wid,digest,Jsonb(reply)))
                return reply
            rates=probabilities.snapshot(con)
            result=native(a['doc'],b,{'probabilities':rates})
            a=con.execute('UPDATE localro.accounts SET doc=%s,rev=rev+1 WHERE id=%s RETURNING *',(Jsonb(result.pop('doc')),aid)).fetchone()
            reply=save_reply(a)|result|{'probabilities':rates}
            con.execute('INSERT INTO localro.writes VALUES(%s,%s,%s,%s)',(aid,wid,digest,Jsonb(reply)))
            return reply
        if action=='mail' or action.startswith('mail/'):
            if method!=('GET' if action=='mail' else 'POST'):raise Reject('method',405)
            try: return mail_rewards.player_mail(con,aid,action,b)
            except mail_rewards.MailError as error:raise Reject(str(error)) from None
        if action=='presets' or action.startswith('presets/'):
            cid=b.get('char');chars=json.loads(a['doc'].get('characters.v1','[]'))
            if not any(c['id']==cid for c in chars):raise Reject('missing',404)
            key='presets:'+cid
            row=con.execute('SELECT value FROM localro.services WHERE account=%s AND key=%s',(aid,key)).fetchone()
            slots=row['value'] if row else [None]*10
            if action=='presets':return {'presets':[value|{'slot':slot} for slot,value in enumerate(slots) if value is not None]}
            if action=='presets/forget':slots=[None]*10
            else:
                slot=b.get('slot')
                if type(slot) is not int or not 0<=slot<10:raise Reject('bad')
                if action=='presets/save':
                    value=b.get('data')
                    if value is not None and (not isinstance(value,dict) or len(json.dumps(value))>4096):raise Reject('tooBig')
                    slots[slot]={'data':value,'name':slots[slot].get('name') if slots[slot] else None,'at':int(time.time()*1000)} if value is not None else None
                elif action=='presets/rename':
                    value=b.get('name')
                    if not slots[slot] or value is not None and (not isinstance(value,str) or len(value)>40):raise Reject('bad')
                    slots[slot]['name']=value
                else:raise Reject('bad')
            con.execute('INSERT INTO localro.services VALUES(%s,%s,%s) ON CONFLICT(account,key) DO UPDATE SET value=EXCLUDED.value',(aid,key,Jsonb(slots)))
            return {'ok':True,'name':b.get('name')}
        if action=='endless':
            result={k:v for k,v in native(a['doc'],{'op':'towerInfo','char':b.get('char')}).items() if k!='doc'}
            saved=con.execute("SELECT id,checkpoint FROM localro.tower_runs WHERE account=%s AND character_id=%s AND status IS NULL AND checkpoint->>'suspended'='true'",(aid,b.get('char'))).fetchone()
            if saved and time.time()*1000-saved['checkpoint']['saved']<=7*86400000:
                result['suspended']={k:saved['checkpoint'][k] for k in ('wave','score','saved')}|{'run':saved['id']}
            return save_reply(a)|result|{'bestScore':tower_records.best_score(con,aid,b.get('char')),'floors':tower_records.floor_info(tower_records.floor_state(con,aid,b.get('char')))}
        if action.startswith('endless/'):
            operation={'endless/upgrade':'towerUpgrade','endless/skills':'towerSkills','endless/floors/reset':'towerFloorReset'}.get(action)
            if not operation:raise Reject('bad')
            wid=b.get('wid')
            if not isinstance(wid,str) or not re.fullmatch('[a-zA-Z0-9_-]{8,80}',wid):raise Reject('bad')
            digest=hashlib.sha256(json.dumps({'action':action,**b},sort_keys=True,separators=(',',':')).encode()).hexdigest()
            old=con.execute('SELECT digest,reply FROM localro.writes WHERE account=%s AND wid=%s',(aid,wid)).fetchone()
            if old:
                if old['digest']!=digest:raise Reject('intent',409)
                return old['reply']
            if operation=='towerFloorReset':
                info=native(a['doc'],{'op':'towerInfo','char':b.get('char')})
                if not info['eligible']:raise Reject('missing')
                result={'floors':tower_records.reset_floor(con,aid,b['char'])};row=a
            else:
                result=native(a['doc'],b|{'op':operation})
                row=con.execute('UPDATE localro.accounts SET doc=%s,rev=rev+1 WHERE id=%s RETURNING *',(Jsonb(result.pop('doc')),aid)).fetchone()
            reply=save_reply(row)|result
            con.execute('INSERT INTO localro.writes VALUES(%s,%s,%s,%s)',(aid,wid,digest,Jsonb(reply)))
            return reply
        if action=='ladder':return tower_records.ladder(con,aid,b.get('season','current'),b.get('job','all'),Reject)
        raise Reject('unsupported',501)

def run_cap(stage,request):
    if stage not in RULES['stages']:raise Reject('stage')
    definition=RULES['stages'][stage]
    mult=request.get('mult',1)
    if type(mult) not in (int,float) or not math.isfinite(mult) or not 1<=mult<=20:raise Reject('bad')
    bosses=definition.get('bosses',[])+([definition['rare']] if definition.get('rare') else [])
    return {'mob':max(4,math.ceil(4*mult)),'card':4,'boss':{RULES['monsters'][b['id']].get('group',b['id']):max(1,RULES['monsters'][b['id']].get('lootRolls',1)) for b in bosses}}

# Preserved Sc/WF boss skills create these enemies outside waves.pool. Keep
# this stage-scoped: a valid kill of a summon must not reject the whole reward.
RUN_SUMMONS={
    'prontera':{'chonchon'},  # Sc.dragon_fly / Kt
    'byalan':{'kraken_leg'},  # Sc.kraken and WF.kraken / Kt
    'geffen':{'argiope_egg','argiope_spawn','kobold_banner','kobold_runner'},  # wF/rF/lF
}
RUN_RARE_SUMMONS={'louyang':{'ink_snake','ink_serpent'}}

def validate_run(run,body):
    stage=RULES['stages'].get(run['stage'])
    if not stage:raise Reject('stage')
    seconds=body.get('secs');kills=body.get('kills')
    # runLength starts the meteor phase; it is not a forced end. Late MVP
    # phases also extend play. Bound submitted time by the actual run clock.
    if type(seconds) not in (int,float) or not math.isfinite(seconds) or seconds<0 or not isinstance(kills,dict):raise Reject('bad')
    elapsed=time.time()-run['started'].timestamp()
    speed=run['request'].get('speed',1)
    if type(speed) is not int or speed not in (1,2,3) or seconds>elapsed*speed+10:raise Reject('clock')
    pool={m for w in stage.get('waves',[]) for m in w['pool']}|{b['id'] for b in stage.get('bosses',[])}|RUN_SUMMONS.get(run['stage'],set())
    if run.get('rare') and stage.get('rare'):pool|={stage['rare']['id']}|RUN_RARE_SUMMONS.get(run['stage'],set())
    if any(m not in pool or type(n) is not int or n<0 for m,n in kills.items()):raise Reject('kills')
    if sum(kills.values())>max(100,seconds*100):raise Reject('kills')

async def api(request):
    try:
        if not same_origin(request):raise Reject('origin',403)
        action=request.match_info['action']
        if request.method not in ('GET','POST','PUT'):raise Reject('method',405)
        if action in ('register','login'):
            q=limits[request.remote];now=time.monotonic()
            while q and q[0]<now-60:q.popleft()
            if len(q)>=24:raise Reject('rate',429)
            q.append(now)
        b=dict(request.query) if request.method=='GET' else await request.json()
        if not isinstance(b,dict):raise Reject('bad')
        bounded(b)
        # Server selection precedes game login; AccessGate still requires the
        # invited player's entrance cookie for this population-only summary.
        if action=='lobbies':value=request.app[SOCIAL_KEY].lobbies()
        else:value=await asyncio.to_thread(dispatch,request.method,action,b,request.headers.get('x-session',''))
        return web.json_response(value,headers={'Cache-Control':'no-store'})
    except Reject as e:return web.json_response(e.body,status=e.status)
    except (ValueError,TypeError,KeyError,OverflowError):return web.json_response({'error':'bad'},status=400)
    except Exception as e:
        print(f'api_error stage={request.match_info.get("action")} type={type(e).__name__}',flush=True)
        return web.json_response({'error':'server'},status=500)

async def socket(request):
    if request.query.get('endless')=='1':return await tower.websocket(request,connect,authenticate,Reject)
    return await request.app[SOCIAL_KEY].socket(request)

async def index(request):return web.FileResponse(Path(os.environ.get('COFFEE_CLIENT_ROOT',str(ROOT/'client')))/'index.html')

def create_app():
    with connect() as con:con.execute((ROOT/'standalone-schema.sql').read_text('utf8'))
    mail_rewards.MailStore(connect).initialize()
    probabilities.ProbabilityStore(connect).initialize()
    app=web.Application(client_max_size=8*1024*1024)
    hub=SocialHub(connect,authenticate,Reject,bounded,RULES['stages'])
    app[SOCIAL_KEY]=hub
    app.on_startup.append(hub.start)
    app.on_shutdown.append(hub.shutdown)
    AccessGate(connect,os.environ.get('COFFEE_PUBLIC_ORIGIN','https://rosurviors.desktoppetstudio.com')).install(app)
    app.router.add_route('*','/api/{action:.*}',api)
    app.router.add_get('/ws',socket)
    app.router.add_get('/ws-run',socket)
    app.router.add_get('/',index)
    client_root=Path(os.environ.get('COFFEE_CLIENT_ROOT',str(ROOT/'client')))
    if client_root.resolve()!=(ROOT/'client').resolve():app.router.add_static('/assets/',ROOT/'client/assets',show_index=False)
    app.router.add_static('/',client_root,show_index=False)
    return app

def main():
    app=create_app()
    web.run_app(app,host=os.environ.get('COFFEE_HOST','127.0.0.1'),port=int(os.environ.get('COFFEE_PORT','8786')),access_log=None)

if __name__=='__main__':main()

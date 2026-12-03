"""Persistent cooperative rewards. Callers lock their account before the group.

Never lock another account while holding a group: voting and claims by different
members must not deadlock. Pool/results are frozen under the one group row lock;
only the authenticated account is mutated when claiming.
"""
import json
import math
import secrets
import time

from psycopg.types.json import Jsonb

IDLE_SECONDS = 600


def locked(con, key, api):
    row=con.execute('SELECT * FROM localro.probability_groups WHERE id=%s FOR UPDATE',(key,)).fetchone()
    if not row:raise api.Reject('party',403)
    return row


def put_group(con, group):
    con.execute('UPDATE localro.probability_groups SET loot_state=%s WHERE id=%s',(Jsonb(group['loot_state']),group['id']))


def put_run(con, run):
    con.execute('UPDATE localro.runs SET reward_state=%s WHERE id=%s',(Jsonb(run['reward_state']),run['id']))


def run_reply(account, run, api):
    count=json.loads(account['doc'].get('account.v1','{}')).get('materials',{}).get('7555',0)
    return api.save_reply(account)|{'run':run['id'],'inc':count,'used':run['reward_state'].get('incUsed',0),
        'gk':run['probability_group'] if run['reward_state'].get('shared') else None,'cap':api.run_cap(run['stage'],run['request']),
        'probabilities':run['probabilities'] or api.probabilities.original_snapshot()}


def consume_incense(con, account, run, api):
    group=locked(con,run['probability_group'],api) if run['probability_group'] else None
    state=group['loot_state'] if group else {}
    run['reward_state']['shared']=bool(state.get('enabled'))
    material=json.loads(account['doc'].get('account.v1','{}'))
    count=material.get('materials',{}).get('7555',0)
    used=int(bool(run['request'].get('inc') is True and api.RULES['stages'][run['stage']].get('rare')
                  and count>0 and not state.get('incUsed') and 'rare' not in state))
    if used:
        material['materials']['7555']=count-1
        if count==1:del material['materials']['7555']
        doc=dict(account['doc']);doc['account.v1']=json.dumps(material,separators=(',',':'))
        account=con.execute('UPDATE localro.accounts SET doc=%s,rev=rev+1 WHERE id=%s RETURNING *',(Jsonb(doc),account['id'])).fetchone()
        if group:state['incUsed']=True;put_group(con,group)
    run['reward_state']['incUsed']=used
    # Freeze the character and pet ownership for this departure, not the leader's job.
    run['reward_state']['profile']={'character':next(c for c in json.loads(account['doc']['characters.v1']) if c['id']==run['character_id']),
                                   'pets':json.loads(account['doc'].get('pets.v1','{}'))}
    put_run(con,run)
    return account


def rare(con, run, api):
    definition=api.RULES['stages'][run['stage']].get('rare')
    if not definition:return {'rare':False}
    if run['reward_state'].get('shared'):
        group=locked(con,run['probability_group'],api);state=group['loot_state']
        if 'rare' not in state:
            state['rare']=bool(state.get('incUsed') or secrets.randbelow(1000000)<round(definition['chance']*1000000))
            put_group(con,group)
        return {'rare':state['rare']}
    key='rare:'+run['id']
    old=con.execute('SELECT value FROM localro.services WHERE account=%s AND key=%s',(run['account'],key)).fetchone()
    if old:return old['value']
    if run['result'] and 'granted' in run['result']:raise api.Reject('run',409)
    result={'rare':bool(run['reward_state'].get('incUsed') or secrets.randbelow(1000000)<round(definition['chance']*1000000))}
    con.execute('INSERT INTO localro.services VALUES(%s,%s,%s)',(run['account'],key,Jsonb(result)))
    return result


def rare_proof(con, run):
    if run['reward_state'].get('shared'):
        row=con.execute('SELECT loot_state FROM localro.probability_groups WHERE id=%s',(run['probability_group'],)).fetchone()
        value=(row or {}).get('loot_state',{})
    else:
        row=con.execute('SELECT value FROM localro.services WHERE account=%s AND key=%s',(run['account'],'rare:'+run['id'])).fetchone()
        value=(row or {}).get('value',{})
    return run|{'rare':bool(value.get('rare'))}


def checkpoint(con, account, body, api, final=False):
    run=con.execute('SELECT * FROM localro.runs WHERE account=%s AND key=%s',(account['id'],body.get('key'))).fetchone()
    if not run:raise api.Reject('run',403)
    if not run['reward_state'].get('shared'):return run
    group=locked(con,run['probability_group'],api)
    state=run['reward_state'];old=state.get('checkpoint',{})
    if group['loot_state'].get('pool') is not None or state.get('excluded'):return run
    run=rare_proof(con,run);api.validate_run(run,body)
    # Validate against the same native drop rules, without drawing or granting.
    api.native(account['doc'],body|{'op':'lootCheck'},run|{'cap':api.run_cap(run['stage'],run['request'])})
    trials=body.get('et',{})
    if not isinstance(trials,dict) or any(k not in body['kills'] or not isinstance(v,list) or len(v)!=3 or any(type(n) is not int or n<0 for n in v) or sum(v)>body['kills'][k] for k,v in trials.items()):raise api.Reject('bad')
    merged={'key':run['key'],'secs':max(old.get('secs',0),body['secs']),
            'disc':max(old.get('disc',0),body.get('disc',0))}
    for field in ('kills',):
        values=body.get(field,{})
        merged[field]={k:max(old.get(field,{}).get(k,0),values.get(k,0)) for k in old.get(field,{})|values}
    counts=body.get('dr',{})
    merged['et']={k:[max(old.get('et',{}).get(k,[0,0,0])[i],trials.get(k,[0,0,0])[i]) for i in range(3)] for k in old.get('et',{})|trials}
    merged['dr']={k:[max(old.get('dr',{}).get(k,[0,0])[i],counts.get(k,[0,0])[i]) for i in range(2)] for k in old.get('dr',{})|counts}
    state['checkpoint']=merged;state['seen']=time.time()
    if final or body.get('final') is True:state['done']=True
    put_run(con,run)
    return run


def roster(con, key):
    # Revocation controls room access, not previously earned loot rights.
    return con.execute('SELECT r.* FROM localro.probability_group_members m JOIN localro.runs r ON r.id=m.run_id AND r.account=m.account WHERE m.group_id=%s ORDER BY m.account',(key,)).fetchall()


def advance(con, group, account, api):
    state=group['loot_state'];now=time.time()
    runs=roster(con,group['id'])
    active=[r for r in runs if r['reward_state'].get('shared') and not r['reward_state'].get('excluded')]
    if 'pool' not in state and active:
        ready=all(r['reward_state'].get('done') or now-r['reward_state'].get('seen',r['started'].timestamp())>=IDLE_SECONDS for r in active)
        waiting=con.execute('SELECT 1 FROM localro.probability_group_members m JOIN localro.probability_groups g ON g.id=m.group_id WHERE g.id=%s AND m.run_id IS NULL AND NOT m.revoked AND g.expires>now() LIMIT 1',(group['id'],)).fetchone()
        ready=ready and not waiting
        if ready:
            # Freeze only actual entrants; unseen roster reservations never get loot.
            entrants=[r for r in active if r['reward_state'].get('checkpoint')]
            if not entrants:return runs
            contributors=[r for r in runs if r['reward_state'].get('shared') and r['reward_state'].get('checkpoint')]
            result=api.native(account['doc'],{'op':'groupPool'}, {'group_pool':True,'group_runs':[r|{'cap':api.run_cap(r['stage'],r['request'])} for r in contributors],
                'group_members':[r['reward_state']['profile'] for r in entrants],'probabilities':group['probabilities']})
            state.update(pool=result['pool'],members=[{'account':r['account'],'run':r['id'],'name':r['reward_state']['profile']['character']['name']} for r in entrants],
                         picks={},deadline=now+min(90,30+5*len(result['pool'])))
            # TM always renders Greed unless a choice already exists. Owners of
            # a pet are automatic passes, so they never see a forbidden action.
            for i in range(len(entrants)):
                state['picks'][str(i)]={str(d):'pass' for d,drop in enumerate(result['pool']) if i not in drop['eligible']}
    if 'pool' in state and 'result' not in state:
        pool=state['pool'];members=state['members'];picks=state['picks']
        if now>=state['deadline']:
            for i in range(len(members)):
                choice=picks.setdefault(str(i),{})
                for d,drop in enumerate(pool):choice.setdefault(str(d),'greed' if i in drop['eligible'] else 'pass')
        if all(len(picks.get(str(i),{}))==len(pool) for i in range(len(members))):
            result=[]
            for d,drop in enumerate(pool):
                rolls=[[i,picks[str(i)][str(d)],secrets.randbelow(100)+1] for i in drop['eligible'] if picks[str(i)][str(d)]!='pass']
                candidates=[r for r in rolls if r[1]=='need'] or rolls
                best=max((r[2] for r in candidates),default=0)
                tied=[r[0] for r in candidates if r[2]==best]
                result.append({'win':secrets.choice(tied) if tied else -1,'r':rolls})
            state['result']=result
    put_group(con,group)
    return runs


def view(group, runs, aid):
    state=group['loot_state'];ready='pool' in state
    members=state.get('members',[{'account':r['account'],'name':r['reward_state'].get('profile',{}).get('character',{}).get('name',''),'run':r['id']} for r in runs if not r['reward_state'].get('excluded')])
    mine=next((i for i,m in enumerate(members) if m['account']==aid),-1)
    states={r['id']:r['reward_state'] for r in runs}
    return {'ready':ready,'members':[{'idx':i,'name':m['name'],'me':i==mine,'done':bool(states.get(m['run'],{}).get('done'))} for i,m in enumerate(members)],
            'drops':[{k:v for k,v in drop.items() if k in ('kind','ref','quality')}|{'need':mine in drop['need']} for drop in state.get('pool',[])],
            'picks':state.get('picks',{}),'needsLeft':2-sum(p=='need' for p in state.get('picks',{}).get(str(mine),{}).values()),
            'left':max(0,round((state.get('deadline',time.time()+IDLE_SECONDS)-time.time())*1000)),
            'result':state.get('result')}


def personal_reward(doc, run, api):
    """Personal festival balls survive relinquishing a shared allocation."""
    if api.RULES['stages'][run['stage']].get('season') and run['reward_state'].get('checkpoint') and not (run['result'] or {}).get('granted') and 'ballsClaimed' not in run['reward_state']:
        personal=api.native(doc,run['reward_state']['checkpoint']|{'op':'loot'},run|{'cap':api.run_cap(run['stage'],run['request']),'balls_only':True})
        run['reward_state']['ballsClaimed']=personal['granted']
        return personal['doc'],personal['granted']
    return doc,None


def claim(con, account, group, runs, api):
    state=group['loot_state']
    if 'result' not in state:raise api.Reject('pending',425)
    idx=next((i for i,m in enumerate(state['members']) if m['account']==account['id']),None)
    if idx is None:raise api.Reject('party',403)
    run=next(r for r in runs if r['id']==state['members'][idx]['run'])
    receipt=run['reward_state'].get('claimed')
    if receipt is not None:return account,receipt,True
    drops=[drop for d,drop in enumerate(state['pool']) if state['result'][d]['win']==idx]
    doc,balls=personal_reward(account['doc'],run,api)
    awarded=api.native(doc,{'op':'groupGrant'},run|{'group_award':drops})
    if balls is not None:awarded['granted']['balls']=balls['balls']
    account=con.execute('UPDATE localro.accounts SET doc=%s,rev=rev+1 WHERE id=%s RETURNING *',(Jsonb(awarded['doc']),account['id'])).fetchone()
    receipt=awarded['granted'];run['reward_state']['claimed']=receipt;put_run(con,run)
    return account,receipt,False


def operation(con, account, body, api):
    if body['op']=='gloot':
        run=checkpoint(con,account,body,api,final=True)
        if not run['reward_state'].get('shared'):raise api.Reject('party',403)
        key=run['probability_group']
    else:key=body.get('gk')
    if not isinstance(key,str) or len(key)>80:raise api.Reject('bad')
    group=locked(con,key,api);runs=roster(con,key)
    if not any(r['account']==account['id'] and r['reward_state'].get('shared') and not r['reward_state'].get('excluded') for r in runs):raise api.Reject('party',403)
    runs=advance(con,group,account,api);state=group['loot_state']
    if body['op']=='gpick':
        if 'pool' not in state:raise api.Reject('pending',425)
        idx=next((i for i,m in enumerate(state['members']) if m['account']==account['id']),None)
        if idx is None:raise api.Reject('party',403)
        submitted=body.get('picks')
        if not isinstance(submitted,dict) or len(submitted)>len(state['pool']):raise api.Reject('bad')
        choices=dict(state['picks'].get(str(idx),{}))
        for key,pick in submitted.items():
            if not isinstance(key,str) or not key.isascii() or not key.isdigit() or str(int(key))!=key or int(key)>=len(state['pool']) or pick not in ('need','greed','pass'):raise api.Reject('bad')
            if key in choices:
                if choices[key]!=pick:raise api.Reject('intent',409)
                continue
            if 'result' in state:raise api.Reject('closed',409)
            drop=state['pool'][int(key)]
            if pick!='pass' and idx not in drop['eligible'] or pick=='need' and idx not in drop['need']:raise api.Reject('need',403)
            choices[key]=pick
        if sum(v=='need' for v in choices.values())>2:raise api.Reject('need',403)
        state['picks'][str(idx)]=choices;advance(con,group,account,api)
    if body['op']=='gclaim':
        account,granted,again=claim(con,account,group,runs,api)
        return api.save_reply(account)|{'granted':granted,'again':again,'view':view(group,runs,account['id'])}
    return {'view':view(group,runs,account['id'])}


def pending(con, account, api):
    messages=[]
    keys=con.execute("SELECT DISTINCT probability_group FROM localro.runs WHERE account=%s AND reward_state->>'shared'='true' AND NOT reward_state ? 'claimed' AND NOT coalesce((reward_state->>'excluded')::boolean,false) ORDER BY probability_group",(account['id'],)).fetchall()
    for row in keys:
        group=locked(con,row['probability_group'],api);runs=advance(con,group,account,api)
        if 'result' not in group['loot_state'] or not any(m['account']==account['id'] for m in group['loot_state']['members']):continue
        account,granted,again=claim(con,account,group,runs,api)
        if not again:messages.append({'granted':granted})
    return account,messages

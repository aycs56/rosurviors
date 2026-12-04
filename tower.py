"""Authenticated tower transport backed by the original deterministic engine."""
import asyncio
import json
from pathlib import Path
import secrets
import time
from aiohttp import web,WSMsgType
from access_web import AccessWebSocket, same_origin
from psycopg.types.json import Jsonb
from psycopg.errors import UniqueViolation
from probability_settings import snapshot, original_snapshot
import tower_records

ROOT=Path(__file__).resolve().parent
slots=asyncio.Semaphore(4)

def client_affix_snapshot(rates, hello):
    """Old open tabs may start a tower; their RNG must stay on the old pool."""
    selected=dict(rates)
    if type(hello.get('secondAffixRules')) is not int or hello['secondAffixRules']!=1:
        selected.pop('secondAffixRules',None)
    return selected

def checkpoint_packets(packet,checks=()):
    """Use the existing input limits even for server-created long checkpoints."""
    packets=[];runs=[];at=0;count=0
    for i in range(0,len(packet['runs']),3):
        x,y,n=packet['runs'][i:i+3]
        while n:
            take=min(n,50000);runs.extend((x,y,take));count+=take;n-=take
            if len(runs)==30000:
                packets.append({'op':'in','at':at,'runs':runs,'from':0,'checks':[]})
                at+=count;runs=[];count=0
    if runs or not packets:packets.append({'op':'in','at':at,'runs':runs,'from':0,'checks':[]});at+=count
    packets[0]['picks']=packet.get('picks',[])
    # Verify hashes only after all their corresponding ticks were replayed.
    for offset in range(0,len(checks),10000):
        packets.append({'op':'in','at':at,'runs':[],'from':offset,'checks':list(checks[offset:offset+10000])})
    return packets

class Worker:
    def __init__(self,process):self.process=process
    @classmethod
    async def start(cls):
        return cls(await asyncio.create_subprocess_exec('node','--max-old-space-size=256',str(ROOT/'scripts/native-tower.mjs'),stdin=asyncio.subprocess.PIPE,stdout=asyncio.subprocess.PIPE,stderr=asyncio.subprocess.DEVNULL,limit=8*1024*1024))
    async def call(self,body):
        self.process.stdin.write(json.dumps(body,separators=(',',':')).encode()+b'\n');await self.process.stdin.drain()
        line=await asyncio.wait_for(self.process.stdout.readline(),20)
        if not line:raise RuntimeError('engine_exit')
        value=json.loads(line)
        if not value.get('ok'):raise RuntimeError(value.get('error','engine')[:120])
        return value
    async def close(self):
        if self.process.returncode is None:
            self.process.terminate()
            try:await asyncio.wait_for(self.process.wait(),3)
            except asyncio.TimeoutError:self.process.kill();await self.process.wait()

async def replay_worker(row):
    worker=await Worker.start()
    try:
        initial=await worker.call({'op':'start','doc':row['initial'],'char':row['character_id'],'seed':row['seed'],'wave':row['wave'],'preset':(row.get('config') or {}).get('preset'),'probabilities':row.get('probabilities') or original_snapshot()})
        for packet in row['packets']:await worker.call(packet|{'op':'in'})
        return worker,initial
    except BaseException:
        await worker.close();raise

async def settle_run(connect,worker,row,claim):
    """Commit against the latest account, with the run receipt as the dedupe key."""
    for attempt in range(3):
        def current():
            with connect() as con:return con.execute('SELECT doc,rev FROM localro.accounts WHERE id=%s',(row['account'],)).fetchone()
        saved=await asyncio.to_thread(current)
        final=await worker.call({'op':'finish','doc':saved['doc'],'char':row['character_id'],'claim':claim})
        receipt={'status':'verified' if final['claim']['cleared'] else 'empty',**final['claim']}
        def commit():
            with connect() as con:
                # Same lock order as authenticate/save: account before run.
                a=con.execute('SELECT rev FROM localro.accounts WHERE id=%s FOR UPDATE',(row['account'],)).fetchone()
                r=con.execute('SELECT status,epoch FROM localro.tower_runs WHERE id=%s AND account=%s FOR UPDATE',(row['id'],row['account'])).fetchone()
                if r['status']:return r['status']
                if r['epoch']!=row['epoch']:raise RuntimeError('stale')
                if a['rev']!=saved['rev']:return None
                con.execute('UPDATE localro.accounts SET doc=%s,rev=rev+1 WHERE id=%s',(Jsonb(final['doc']),row['account']))
                con.execute('UPDATE localro.tower_runs SET status=%s WHERE id=%s',(Jsonb(receipt),row['id']))
                tower_records.advance_floor(con,row,final)
                return receipt
        result=await asyncio.to_thread(commit)
        if result is not None:return result
    raise RuntimeError('conflict')

async def websocket(request,connect,authenticate,Reject):
    if not same_origin(request):return web.json_response({'error':'origin'},status=403)
    ws=AccessWebSocket(max_msg_size=256*1024,heartbeat=30)
    await ws.prepare(request)
    worker=None;row=None;aid=None
    async with slots:
        try:
            first=await asyncio.wait_for(ws.receive(),10)
            if first.type!=WSMsgType.TEXT:raise RuntimeError('hello')
            hello=json.loads(first.data)
            def wire_status(status):
                return 'pending' if status=='verified' and hello.get('towerRules')!=1 else status
            def configure(con,account,cid):
                if hello.get('mode') not in (None,'floors'):raise Reject('mode')
                if hello.get('mode')!='floors':
                    if hello['wave']!=1:raise Reject('wave')
                    return 1,None
                if hello.get('rechoose') not in (None,True,False):raise Reject('bad')
                state=tower_records.floor_state(con,account['id'],cid)
                char=next(c for c in json.loads(account['doc']['characters.v1']) if c['id']==cid)
                loadout={k:char.get(k) for k in ('job','talents','equipped','spec')}|{'skills':(char.get('endless') or {}).get('skills',[])}
                rechoose=hello.get('rechoose') is True or state['next']>1 and state.get('loadout')!=loadout
                preset={'rechoose':True} if rechoose else {'deity':state['deity'],'cards':state['cards']}
                return state['next'],{'mode':'floors','preset':preset,'generation':state['generation'],'loadout':loadout}
            def load():
                with connect() as con:
                    account=authenticate(con,hello.get('token',''))
                    if hello.get('t')=='start':
                        cid=hello.get('charId');chars=json.loads(account['doc'].get('characters.v1','[]'))
                        if not any(c['id']==cid for c in chars):raise Reject('missing',403)
                        if type(hello.get('wave')) is not int or not 1<=hello['wave']<=10000:raise Reject('wave')
                        wave,config=configure(con,account,cid)
                        rid=secrets.token_urlsafe(24);seed=secrets.randbelow(2147483646)+1
                        previous=con.execute('UPDATE localro.tower_runs SET epoch=epoch+1 WHERE account=%s AND status IS NULL RETURNING *',(account['id'],)).fetchone()
                        return account,{'id':rid,'account':account['id'],'character_id':cid,'seed':seed,'wave':wave,'config':config,'initial':account['doc'],'packets':[],'status':None,'checkpoint':None,'epoch':1,'probabilities':client_affix_snapshot(snapshot(con),hello)},True,previous
                    if hello.get('t')=='resume':
                        saved=con.execute('SELECT probabilities FROM localro.tower_runs WHERE id=%s AND account=%s FOR UPDATE',(hello.get('run'),account['id'])).fetchone()
                        if saved and (saved['probabilities'] or {}).get('secondAffixRules')==1 and 'secondAffixRules' not in client_affix_snapshot(saved['probabilities'],hello):
                            raise Reject('version',426)
                        r=con.execute('UPDATE localro.tower_runs SET epoch=epoch+1 WHERE id=%s AND account=%s RETURNING *',(hello.get('run'),account['id'])).fetchone()
                        if not r:raise Reject('gone',404)
                        return account,r,False,None
                    raise Reject('hello')
            account,row,new,previous=await asyncio.to_thread(load);aid=account['id']
            if row['status'] is not None:
                await ws.send_json({'t':'saved','status':wire_status(row['status']['status'])});return ws
            # Validate the requested character/wave before settling an old run.
            worker,initial=await replay_worker(row)
            if previous:
                old_worker,_=await replay_worker(previous)
                try:
                    state=await old_worker.call({'op':'state'})
                    await settle_run(connect,old_worker,previous,state['claim'])
                finally:await old_worker.close()
                def refreshed():
                    with connect() as con:
                        current=con.execute('SELECT id,doc FROM localro.accounts WHERE id=%s FOR UPDATE',(aid,)).fetchone()
                        wave,config=configure(con,current,row['character_id'])
                        return current['doc'],wave,config
                row['initial'],row['wave'],row['config']=await asyncio.to_thread(refreshed)
                await worker.close();worker=None
                worker,initial=await replay_worker(row)
            rates=row.get('probabilities') or original_snapshot()
            info=initial['info']
            if new:
                def insert():
                    with connect() as con:
                        con.execute('INSERT INTO localro.tower_runs(id,account,character_id,seed,wave,initial,probabilities,epoch,config) VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s)',(row['id'],aid,row['character_id'],row['seed'],row['wave'],Jsonb(row['initial']),Jsonb(rates),row['epoch'],Jsonb(row['config'])))
                await asyncio.to_thread(insert)
                await ws.send_json({'t':'started','run':row['id'],'char':info['char'],'seed':row['seed'],'wave':row['wave'],'last':info['max'],'best':info['progress']['best'],'preset':(row.get('config') or {}).get('preset'),'probabilities':rates})
            else:
                state=await worker.call({'op':'state'})
                checkpoint=row.get('checkpoint') or {}
                if checkpoint.get('suspended'):
                    if time.time()*1000-checkpoint['saved']>7*86400000:
                        result=await settle_run(connect,worker,row,state['claim'])
                        await ws.send_json({'t':'saved','status':wire_status(result['status'])});return ws
                    if hello.get('restore') is not True:
                        await ws.send_json({'t':'suspended'});return ws
                    checkpoint=checkpoint|{'suspended':False,'resumed':True}
                    def resumed():
                        with connect() as con:
                            return con.execute("UPDATE localro.tower_runs SET checkpoint=%s WHERE id=%s AND account=%s AND epoch=%s AND status IS NULL AND checkpoint->>'suspended'='true' RETURNING id",(Jsonb(checkpoint),row['id'],aid,row['epoch'])).fetchone()
                    if not await asyncio.to_thread(resumed):raise Reject('gone',409)
                    row['checkpoint']=checkpoint
                replay=await worker.call({'op':'restore'})
                restore={'run':row['id'],'char':info['char'],'seed':row['seed'],'wave':row['wave'],'last':info['max'],'best':info['progress']['best'],'runs':replay['runs'],'picks':replay['picks'],'preset':(row.get('config') or {}).get('preset'),'probabilities':rates}
                await ws.send_json({'t':'resumed','ticks':state['ticks'],'checks':state['checks'],'probabilities':rates,'restore':restore})
            packets=list(row['packets'])
            async for message in ws:
                if message.type!=WSMsgType.TEXT:continue
                b=json.loads(message.data)
                if b.get('t')=='ping':await ws.send_json({'t':'pong'});continue
                if b.get('t')=='in':
                    await worker.call(b|{'op':'in'})
                    if len(packets)>=10000 or sum(len(json.dumps(p)) for p in packets)+len(message.data)>8*1024*1024:raise RuntimeError('size')
                    packets.append(b)
                    def checkpoint():
                        with connect() as con:return con.execute('UPDATE localro.tower_runs SET packets=%s WHERE id=%s AND account=%s AND epoch=%s AND status IS NULL RETURNING id',(Jsonb(packets),row['id'],aid,row['epoch'])).fetchone()
                    if not await asyncio.to_thread(checkpoint):raise RuntimeError('stale')
                elif b.get('t')=='suspend' and (row.get('config') or {}).get('mode')!='floors' and not (row.get('checkpoint') or {}).get('resumed'):
                    cut=await worker.call({'op':'suspend','claim':b.get('claim'),'cut':b.get('cut')})
                    truncated=row|{'packets':checkpoint_packets(cut['packet'])}
                    replayed,_=await replay_worker(truncated)
                    try:
                        state=await replayed.call({'op':'state'})
                        replay=await replayed.call({'op':'restore'})
                        # Resume advertises the simulated check count. Keep
                        # those verified hashes too, so the next client packet
                        # can start at that index instead of being rejected.
                        truncated['packets']=checkpoint_packets(cut['packet'],replay['checks'])
                    finally:await replayed.close()
                    checkpoint={'suspended':True,'resumed':False,'saved':int(time.time()*1000),'wave':state['claim']['wave'],'score':state['claim']['score']}
                    def suspend():
                        with connect() as con:
                            return con.execute('UPDATE localro.tower_runs SET packets=%s,checkpoint=%s WHERE id=%s AND account=%s AND epoch=%s AND status IS NULL RETURNING id',(Jsonb(truncated['packets']),Jsonb(checkpoint),row['id'],aid,row['epoch'])).fetchone()
                    if not await asyncio.to_thread(suspend):raise Reject('gone',409)
                    await ws.send_json({'t':'suspended'});break
                elif b.get('t') in ('end','suspend'):
                    result=await settle_run(connect,worker,row,b.get('claim'))
                    await ws.send_json({'t':'saved','status':wire_status(result['status'])});break
                else:raise RuntimeError('message')
        except (Reject,ValueError,RuntimeError,asyncio.TimeoutError,UniqueViolation) as error:
            code=str(error) if isinstance(error,RuntimeError) else 'transport'
            print(f'tower_error stage={code[:100]}',flush=True)
            # Keep the last verified packet checkpoint. A rejected packet or
            # stale socket must not erase a newer connection's saved run.
            why='version' if isinstance(error,Reject) and error.body.get('error')=='version' else 'gone' if row is not None else 'net'
            if not ws.closed:await ws.send_json({'t':'error','why':why})
        finally:
            if worker:await worker.close()
            await ws.close()
    return ws

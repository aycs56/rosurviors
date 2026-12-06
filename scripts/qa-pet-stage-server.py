"""Owned QA server for pending pet saves and sequential all-stage browser acceptance."""
import asyncio
import copy
import importlib.util
import json
import os
from pathlib import Path
import secrets
import sys
from psycopg.types.json import Jsonb

ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('rejoin',ROOT/'scripts/qa-party-rejoin-server.py')
fixture=importlib.util.module_from_spec(spec);spec.loader.exec_module(fixture)
OUT=ROOT/'var/pet-stage-qa';OUT.mkdir(parents=True,exist_ok=True)

async def main():
    j=fixture.Journey()
    async def age_requests():
        while True:
            request=OUT/'age.json'
            if request.exists():
                command=json.loads(request.read_text('utf8'));request.unlink()
                seconds=command['seconds'];assert type(seconds) is int and 0<=seconds<=10000
                with j.backend.connect() as con:
                    con.execute("UPDATE localro.runs SET started=now()-(%s*interval '1 second'),reward_state=jsonb_set(reward_state,'{seen}',to_jsonb(extract(epoch from now()))) WHERE account=ANY(%s)",(seconds,j.ids))
                (OUT/'aged.json').write_text(json.dumps({'id':command['id']}),'utf8')
            await asyncio.sleep(.1)
    watcher=None
    try:
        await j.asyncSetUp()
        def config():
            (OUT/'config.json').write_text(json.dumps({'origin':j.origin,'entryToken':j.entry_token,'users':j.users}),'utf8')
        config()
        watcher=asyncio.create_task(age_requests())
        (OUT/'owned.json').write_text(json.dumps({'accounts':j.ids,'entry':j.entry['id']}),'utf8')
        print(json.dumps({'ready':True}),flush=True)
        while line:=await asyncio.to_thread(sys.stdin.readline):
            command=json.loads(line)
            if command['action']=='stop':break
            if command['action']=='replay':
                payload=json.loads(Path(os.environ['QA_FAILURE_PAYLOAD']).read_text('utf-8-sig'))
                _,current=await j.api('save')
                names={c['id']:c['name'] for c in json.loads(current['doc']['characters.v1'])}
                chars=json.loads(payload['doc']['characters.v1'])
                for c in chars:c['name']=names[c['id']]
                payload['doc']['characters.v1']=json.dumps(chars)
                payload.update(rev=current['rev'],wid=secrets.token_hex(12))
                async def put(body):
                    r=await j.client.put('/api/save',json=body,headers={'Origin':j.origin,'x-session':j.users[0]['token']})
                    return r.status,await r.json()
                status,result=await put(payload)
                again=await put(payload)
                print(json.dumps({'replayStatus':status,'error':result.get('error'),'sameReceipt':again==(status,result)}),flush=True)
            if command['action']=='seed':
                with j.backend.connect() as con:source=con.execute('SELECT doc FROM localro.accounts WHERE id=%s',(j.users[0]['id'],)).fetchone()['doc']
                for i,user in enumerate(j.users):
                    doc=copy.deepcopy(source);c=next(c for c in json.loads(doc['characters.v1']) if c['job']=='wizard')
                    c.update(name='QAStage'+str(i),
                             stagesCleared=list(j.backend.RULES['stages']),mvpsDefeated=list(j.backend.RULES['monsters']))
                    doc['characters.v1']=json.dumps([c])
                    account=json.loads(doc['account.v1']);account['kafra']=2000;doc['account.v1']=json.dumps(account)
                    doc['pets.v1']=json.dumps({'pets':{'rocker':{'intimacy':1000,'at':1},'bon_gun':{'intimacy':1000,'at':1}}})
                    doc.pop('achievements.v1',None)
                    doc=j.backend.native(doc,{'op':'secondJobsMigrate'})['doc']
                    with j.backend.connect() as con:con.execute('UPDATE localro.accounts SET doc=%s,rev=rev+1 WHERE id=%s',(Jsonb(doc),user['id']))
                    user['character']=json.loads(doc['characters.v1'])[0];user['existing']=True
                config();print(json.dumps({'seeded':True}),flush=True)
            if command['action']=='age':
                seconds=command['seconds'];assert type(seconds) is int and 0<=seconds<=10000
                with j.backend.connect() as con:
                    con.execute("UPDATE localro.runs SET started=now()-(%s*interval '1 second') WHERE account=ANY(%s)",(seconds,j.ids))
                print(json.dumps({'aged':seconds}),flush=True)
    finally:
        if watcher:watcher.cancel()
        await j.cleanup();print(json.dumps({'cleaned':True}),flush=True)

if __name__=='__main__':asyncio.run(main())

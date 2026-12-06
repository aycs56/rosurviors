"""Replay a user-supplied save only into an owned disposable QA account."""
import json
import os
from pathlib import Path
import secrets
import urllib.request
import urllib.error

config=json.loads(Path(os.environ['QA_REJOIN_CONFIG']).read_text('utf8'))
origin=config['origin']
assert origin.startswith('http://127.0.0.1:') and not origin.endswith(':8787')
user=config['users'][0]
payload=json.loads(Path(os.environ['QA_DELETION_PAYLOAD']).read_text('utf-8-sig'))

def request(action, body=None, method=None):
    headers={'Origin':origin,'Cookie':'coffee_access='+config['entryToken'],
             'x-session':user['token'],'Content-Type':'application/json'}
    req=urllib.request.Request(origin+'/api/'+action, None if body is None else json.dumps(body).encode(), headers, method=method)
    try:
        with urllib.request.urlopen(req,timeout=30) as response:return response.status,json.load(response)
    except urllib.error.HTTPError as error:return error.code,json.load(error)

status,current=request('save')
assert status==200
names={c['id']:c['name'] for c in json.loads(current['doc']['characters.v1'])}
chars=json.loads(payload['doc']['characters.v1'])
for char in chars:char['name']=names[char['id']]
payload['doc']['characters.v1']=json.dumps(chars)
payload.update(rev=current['rev'],wid=secrets.token_hex(12))
status,result=request('save',payload,'PUT')
summary={'saveStatus':status,'error':result.get('error')}
if status==200:
    replay_status,replay=request('save',payload,'PUT')
    assert replay_status==200 and replay['rev']==result['rev']
    _,saved=request('save')
    assert len(json.loads(saved['doc']['characters.v1']))==len(chars)
    body={'stage':'prontera','char':user['character']['id'],'key':secrets.token_hex(12),
          'mult':1,'bv':'9742f92f6','rewardProtocol':1,'sl':True,'vd':True,'sd':True}
    run_status,run=request('run',body)
    assert run_status==200,run.get('error')
    summary.update(replaySameRevision=True,savedCharacters=len(chars),soloRunStatus=run_status)
print(json.dumps(summary))
assert status==int(os.environ.get('QA_EXPECT_SAVE_STATUS','200'))

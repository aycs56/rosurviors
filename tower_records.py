"""Server-owned floor builds and rankings derived from committed tower receipts."""
from datetime import datetime,timezone
import json
import re
from psycopg.types.json import Jsonb

def floor_state(con,account,cid):
    row=con.execute('SELECT value FROM localro.services WHERE account=%s AND key=%s',(account,'tower-floor:'+cid)).fetchone()
    return row['value'] if row else {'next':1,'cards':[],'deity':None,'generation':0}

def floor_info(state):return {'next':state['next'],'cards':len(state['cards']),'deity':state['deity']}

def put_floor(con,account,cid,state):
    con.execute('INSERT INTO localro.services(account,key,value) VALUES(%s,%s,%s) ON CONFLICT(account,key) DO UPDATE SET value=EXCLUDED.value',(account,'tower-floor:'+cid,Jsonb(state)))

def reset_floor(con,account,cid):
    old=floor_state(con,account,cid)
    state={'next':1,'cards':[],'deity':None,'generation':old['generation']+1}
    put_floor(con,account,cid,state)
    return floor_info(state)

def advance_floor(con,row,final):
    config=row.get('config') or {}
    if config.get('mode')!='floors' or not final.get('floors'):return
    old=floor_state(con,row['account'],row['character_id'])
    if old['generation']!=config['generation'] or old['next']!=row['wave']:return
    put_floor(con,row['account'],row['character_id'],final['floors']|{'generation':old['generation'],'loadout':config['loadout']})

def best_score(con,account,cid):
    return con.execute("SELECT coalesce(max((status->>'score')::bigint),0) AS score FROM localro.tower_runs WHERE account=%s AND character_id=%s AND status IS NOT NULL AND status->>'status' IN ('pending','verified') AND (status->>'cleared')::int>0 AND coalesce(config->>'mode','endless')='endless'",(account,cid)).fetchone()['score']

def ladder(con,account,season,job,Reject):
    if season=='current':season=datetime.now(timezone.utc).strftime('%Y-%m')
    if season!='all' and not re.fullmatch(r'\d{4}-(0[1-9]|1[0-2])',season):raise Reject('bad')
    if not isinstance(job,str) or not re.fullmatch('[a-z_]{1,32}',job):raise Reject('bad')
    # Runs already marked pending by older releases were synchronously settled.
    # Rank one best verified run per character, with deterministic tie-breaking.
    rows=con.execute("""
      WITH runs AS (
        SELECT r.account,r.character_id,r.created_at,r.id,
          (r.status->>'score')::bigint AS score,(r.status->>'bestWave')::int AS wave,
          c->>'name' AS name,
          CASE WHEN c->>'job'='bard' AND c->'look'->>'gender'='f' THEN 'dancer' ELSE c->>'job' END AS job
        FROM localro.tower_runs r
        CROSS JOIN LATERAL jsonb_array_elements((r.initial->>'characters.v1')::jsonb) c
        WHERE c->>'id'=r.character_id AND r.status->>'status' IN ('verified','pending')
          AND (r.status->>'cleared')::int>0 AND coalesce(r.config->>'mode','endless')='endless'
          AND (%s='all' OR to_char(r.created_at AT TIME ZONE 'UTC','YYYY-MM')=%s)
      ), best AS (
        SELECT DISTINCT ON(account,character_id) * FROM runs WHERE (%s='all' OR job=%s)
        ORDER BY account,character_id,score DESC,wave DESC,created_at,id
      ), ranked AS (
        SELECT *,row_number() OVER(ORDER BY score DESC,wave DESC,created_at,id) AS rank FROM best
      ) SELECT rank,name,job,score,wave,account=%s AS mine FROM ranked
        WHERE rank<=100 OR account=%s ORDER BY rank
    """,(season,season,job,job,account,account)).fetchall()
    return {'season':season,'rows':[r for r in rows if r['rank']<=100],'me':[r for r in rows if r['mine']]}

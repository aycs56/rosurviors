"""Open the three preserved first jobs and their previously unassigned gear."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def gear_drops():
    return json.loads((ROOT / 'extended-gear-drops.json').read_text('utf8'))


def write_rules(target):
    # Rebuild from the existing rules metadata without accumulating additions.
    rules = json.loads((ROOT / 'client/rules.json').read_text('utf8'))
    additions = gear_drops()
    ids = {entry['id'] for pool in additions.values() for entry in pool}
    for mob, pool in rules['drops'].items():
        rules['drops'][mob] = [entry for entry in pool if entry['id'] not in ids]
    for mob, pool in additions.items():
        assert mob in rules['monsters'] and mob in rules['drops']
        assert all(entry['id'] in {int(key) for key in rules['items']} for entry in pool)
        rules['drops'][mob].extend(pool)
    (target / 'rules.json').write_text(json.dumps(rules, ensure_ascii=False, separators=(',', ':')), 'utf8')

def replace_once(source, old, new):
    assert source.count(old) == 1, old
    return source.replace(old, new)


def patch_main(source):
    source = replace_once(source, 'function ex(a){if(!(',
                          'function ex(a){if(localExtendedJobEnabled(a))return;if(!(')
    source = replace_once(source, 'P1=a=>a.tier!=="extended"',
                          'P1=a=>a.tier!=="extended"||localExtendedJobEnabled(a.id)')
    source = replace_once(source, 'function ll(){Zu("ok");', 'function ll(){localExtendedTalentPreview();Zu("ok");')
    return source + '\nimport{localExtendedTalentPreview}from"./soul_linker-B1Cg7XXW.js";\nfunction localExtendedJobEnabled(id){return ["gunslinger","taekwon","ninja"].includes(id)}\n'


def patch_shared(source):
    # Versioned fixes: preserve the old upgrade pools and all old run replays.
    # Full Moon's capstone already grants count, but Ao formerly ignored it.
    source = replace_once(source,
        '(o.ticks?n.count:0),u=o.grow',
        '(o.ticks||this.id==="full_moon_kick"&&localSecondTalentVersion()?n.count:0),u=o.grow')
    # These single-target skills have area talents but no base splash. Only
    # a positive area modifier enables an 80px base impact; nearby enemies
    # receive 70% damage, consistent with kt's existing default splash.
    source = replace_once(source,
        'u=((k=s.splash)==null?void 0:k.call(s,n))??0,m=u>0?',
        'u=((k=s.splash)==null?void 0:k.call(s,n))??(this.id==="estun"&&localSecondTalentVersion()&&r.area>0?80:0),m=u>0?')
    source = replace_once(source,
        'e.damageEnemy(n,Do(e,o,58),Wo(e,o,{knock:200,fromX:i,fromY:l,...Ba.FIST})),!0}',
        'e.damageEnemy(n,Do(e,o,58),Wo(e,o,{knock:200,fromX:i,fromY:l,...Ba.FIST})),localSecondTalentVersion()&&o.mod(e).area>0&&XP(e,n,Do(e,o,58)*.7,80*e.stats.areaMult*(1+o.mod(e).area),Wo(e,o,{knock:200,fromX:i,fromY:l,...Ba.FIST})),!0}')
    # Df is the preserved shared drop table used by the live client, Wiki and
    # authoritative native ledger. Existing entries/rates remain untouched.
    registration = 'for(const{id:t}of Object.values(Df).flat())if(im.has(t))'
    additions = 'for(const [mob,pool] of Object.entries(' + json.dumps(gear_drops(), separators=(',', ':')) + ')){if(!Df[mob]||pool.some(entry=>!Lo[entry.id]||Df[mob].some(old=>old.id===entry.id)))throw Error("extended gear source drift");Df[mob].push(...pool);}'
    # Register before the preserved source validation and cosmetic derivation,
    # so weapon appearance metadata sees the same newly reachable weapons.
    source = replace_once(source, registration, additions + registration)
    # Heel Drop is a single melee strike: its targeting reads reach, not area.
    source = replace_once(source, 'Zt("Hacha de talón","heel_drop",.1,2)',
                          'wo("Hacha de talón","tk_downkick","heel_drop",{reach:.1},t=>Zu("reach",.1*Math.max(1,t),Ei("heel_drop")),2)')
    # Huuma already pierces every target and returns. Keep that behavior and
    # give this formerly inert node the existing Huuma damage-node increment.
    source = replace_once(source, 'uf("Huuma perforante","huuma",2)',
                          'la("Huuma perforante","huuma",.08,2)')
    return source + '''
// Old runs keep their original talent modifiers for deterministic replay.
export function localExtendedTalentPreview(){localActiveExtendedTalentRules=1;}
function localExtendedTalentNode(id,original){const node=Js[id],mod=node.mod,desc=node.desc;
  Object.defineProperty(node,"mod",{enumerable:true,get:()=>localExtendedTalentVersion()===0?original.mod:mod});
  node.desc=rank=>localExtendedTalentVersion()===0?ga(original.desc(rank)):desc(rank);
}
localExtendedTalentNode("taekwon.1.heel_area",Zt("Hacha de talón","heel_drop",.1,2));
localExtendedTalentNode("ninja.0.huuma_pierce",uf("Huuma perforante","huuma",2));
'''

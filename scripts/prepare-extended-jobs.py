"""Open the three preserved first jobs; keep account unlocks and other gates intact."""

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

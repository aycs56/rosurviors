"""Pure transformations integrated by prepare-client.py; no generated-file writes."""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def patch_shared(shared):
    return shared + '\n' + (ROOT/'scripts/mail-affixes.js').read_text('utf8')


def patch_main(source):
    def replace(old, new):
        nonlocal source
        if source.count(old) != 1:
            raise ValueError('Preserved mailbox source changed: '+old[:70])
        source = source.replace(old, new)

    replace('data-g="${r}"><img src="${Ee(i.itemId)}" alt="">',
            'data-g="${r}" title="${Vs(wt(i.itemId)+" · "+d(Ue[l].name)+" · +"+(i.refine??0))}"><img src="${Ee(i.itemId)}" alt="${Vs(wt(i.itemId))}">')
    replace('data-card="${i}"><img src="${re.icons.get("card")}" alt="">',
            'data-card="${i}" title="${Vs(jt(Number(i)))}"><img src="assets/${Vs(re.manifest.cards[i]?.icon??"icons/card.png")}" alt="${Vs(jt(Number(i)))}">')
    replace('title="${Vs(d("Huevo de pet"))}"><img src="${Ee(i.item)}" alt="">',
            'title="${Vs(wt(i.item))}"><img src="${Ee(i.item)}" alt="${Vs(wt(i.item))}">')
    replace('const s=e.kafra?`<span class="kafra">',
            'for(const id of e.cosmetics??[])t.push(`<div class="item-cell" data-cosmetic="${id}" title="${Vs(wt(id)+" · 外觀解鎖；已擁有時轉為 1 枚"+wt(vi[Pa[id]?.ball]))}"><img src="${Ee(id)}" alt="${Vs(wt(id))}"><span class="qty">外觀</span></div>`);const s=e.kafra?`<span class="kafra">')
    replace('const i=Object.values(e.ores??{}).reduce((c,u)=>c+u,0);return i&&t.push',
            'for(const id of e.cosmetics??[])t.push(`<b>${Vs(wt(id))}</b>（外觀解鎖／重複轉碎片）`);const i=Object.values(e.ores??{}).reduce((c,u)=>c+u,0);return i&&t.push')
    source += '\nimport {localMailAffixSlots,localMailAffixes,localMailAffixLabels}from"./soul_linker-B1Cg7XXW.js";\n'
    return source

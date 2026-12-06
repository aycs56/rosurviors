"""Apply explicit local/private-domain adaptations to the preserved build."""
from pathlib import Path
from html import escape
import json
import os
import re
import runpy
from urllib.parse import urlsplit

ROOT=Path(__file__).resolve().parents[1]
settings={}
if (ROOT/'.env').exists():
    for line in (ROOT/'.env').read_text('utf-8-sig').splitlines():
        if '=' in line and not line.lstrip().startswith('#'):
            key,value=line.split('=',1);settings[key.strip()]=value.strip().strip('"').strip("'")
public_origin=os.environ.get('COFFEE_PUBLIC_ORIGIN',settings.get('COFFEE_PUBLIC_ORIGIN','https://rosurviors.desktoppetstudio.com'))
parsed=urlsplit(public_origin)
if parsed.scheme!='https' or not parsed.hostname or parsed.username or parsed.path not in ('','/') or parsed.query or parsed.fragment:
    raise ValueError('COFFEE_PUBLIC_ORIGIN must be a complete HTTPS origin')
local_hosts=json.dumps(['127.0.0.1','localhost','[::1]',parsed.hostname.lower()],separators=(',',':'))
TARGET=Path(os.environ.get('COFFEE_BUILD_ROOT',str(ROOT))).resolve()
client=TARGET/'client'
main=client/'build/main-BhDiOjbR.js'
source=(ROOT/'reference/main.js').read_text('utf8')
old='function Yc(){return ly===null&&(ly=o_.includes(i_(location.hostname))),ly}'
assert source.count(old)==1
source=source.replace(old,'function Yc(){return '+local_hosts+'.includes(location.hostname)||o_.includes(i_(location.hostname))}')
def patch_once(old,new):
    global source
    assert source.count(old)==1,old[:100]
    source=source.replace(old,new)
patch_once('function qI(a){const e=', 'function qI(a){a={...a};localActivateSecond(a);const e=')
patch_once('taken:d("Ese usuario ya existe.")', 'mailFull:iq("La cuenta no tiene espacio. Organiza el inventario e inténtalo de nuevo.","Your account is full. Make room and try again.","帳號容量不足，請整理背包後再領取。附件會保留。"),taken:d("Ese usuario ya existe.")')
patch_once('function io(a){const e=', 'function io(a){if((a.stagesCleared??[]).includes("prt_castle"))localActivateSecond(a);const e=')
# A creation retry can reclaim the account's orphaned name with a fresh character ID.
patch_once('async function aT(a,e){', 'async function aT(a,e,resume=false){')
patch_once('et("POST","name",{char:a,name:e})', 'et("POST","name",{char:a,name:e,...(resume?{resume:true}:{})})')
patch_once('try{await aT(q.id,q.name)}', 'try{await aT(q.id,q.name,true)}')
patch_once('function XI(a){const e=Pt();e.inventory=e.inventory.filter(t=>t.owner!==a),Yo(e),ed(Tn().filter(t=>t.id!==a)),DL(a),BB(a)}', '''function XI(a){
  const e=Pt(),characters=Tn(),character=characters.find(c=>c.id===a);
  if(character)character.equipped={};
  e.inventory=e.inventory.filter(item=>{
    if(item.owner!==a||!Ae[item.itemId]?.starter)return true;
    for(const card of item.cards??[])if(card)e.cards[card]=(e.cards[card]??0)+1;
    return false;
  });
  Yo(e);ed(characters.filter(c=>c.id!==a));DL(a);BB(a);
}''')
patch_once('const o=await GR()(VC()+e,{method:a,headers:n,body:t===void 0?void 0:JSON.stringify(t),keepalive:s}),', '''const requestOptions={method:a,headers:n,body:t===void 0?void 0:JSON.stringify(t),keepalive:s};
const request=()=>GR()(VC()+e,requestOptions);
const canRetry=a==="PUT"&&e==="save"||a==="POST"&&e==="op"&&t?.op==="runstate";
const o=await (canRetry?localRetryGameRequest(request):request()),''')
patch_once('ft("loading"),!fe&&await TR(a)', '''ft("loading"),
    !e.dev&&!await localSaveBeforeTown(e)){
      ve("loading");
      if(!Xw){Tc();localReconnectDialog(d("Sin conexión"),d("No se pudo conectar con el servidor."))}
      return;
    }if(!fe&&await TR(a)''')
source+='''
async function localSaveBeforeTown(character){
  const session=se;
  if(!en()||session.guest)return true;
  const saved=()=>{
    const snapshot=JSON.parse(Wt(session.id).sent||"{}");
    return JSON.parse(snapshot["characters.v1"]??"[]").some(c=>c.id===character.id&&c.name===character.name);
  };
  for(let attempt=0;attempt<2&&se===session&&!Xw;attempt++){
    if(saved())return true;
    await Ys(true);
  }
  return se===session&&!Xw&&saved();
}
'''
patch_once('else y.status===401?(Zo(),ku(', 'else y.status===401?!localEntranceRequired(y)&&(Zo(),ku(')
patch_once('e instanceof Ot&&e.status===401?Zo():Oc(e)&&',
           'e instanceof Ot&&e.status===401&&!localEntranceRequired(e)?Zo():Oc(e)&&')
patch_once('se===e&&t instanceof Ot&&(t.status===401||Oc(t))',
           'se===e&&t instanceof Ot&&(t.status===401&&!localEntranceRequired(t)||Oc(t))')
patch_once('if(p instanceof Ot&&p.status===409)break;', 'if(localEntranceRequired(p)||p instanceof Ot&&p.status===409)break;')
offline_run_dialog='Re(d("Sin conexión"),"<p>"+d("Sin conexión con el servidor no se puede empezar una partida. Comprueba tu conexión e inténtalo de nuevo.")+"</p>",[{label:d("Vale"),primary:!0}])'
assert source.count(offline_run_dialog)==2  # new run and resume
source=source.replace(offline_run_dialog,'localReconnectDialog(d("Sin conexión"),d("Sin conexión con el servidor no se puede empezar una partida. Comprueba tu conexión e inténtalo de nuevo."))')
patch_once('Re(d("Saltar historia"),"<p>"+d("No se puede saltar la historia ahora mismo. Prueba dentro de un momento.")+"</p>",[{label:d("Vale"),primary:!0}])',
           'localReconnectDialog(d("Saltar historia"),d("No se puede saltar la historia ahora mismo. Prueba dentro de un momento."))')
patch_once('{label:d("Volver a la plaza"),run:()=>I(!1)},{label:d("Reintentar"),primary:!0,run:()=>I(!0)}',
           '{label:d("Volver a la plaza"),run:()=>I(!1)},{...localReconnectChoice(),primary:!1},{label:d("Reintentar"),primary:!0,run:()=>I(!0)}')
patch_once('const e=(async()=>{for(const t of await navigator.serviceWorker.getRegistrations())await t.unregister().catch(()=>!1);if("caches"in window)for(const t of await caches.keys())t.startsWith("ro-")&&await caches.delete(t).catch(()=>!1)})().catch(()=>{});',
           'const e=localRefreshGameCaches().catch(()=>{});')
source+='\n'+(ROOT/'scripts/reconnect-client.js').read_text('utf8')
patch_once('g.onclick=()=>{const y=g.dataset.acc;if(Ho()<Wn||!N_(y))return;Lw(-Wn),H.ui("ef_coin",.5);const p=Fo.find(b=>b.id===y);t=d("¡{pet} ya lleva su {acc}!",{pet:`<b>${kr(Ca(y))}</b>`,acc:kr(wt(p.acc))}),r()}',
           'g.onclick=async()=>{g.disabled=true;const y=g.dataset.acc;try{if(!await localBuyPetAccessory(y))return;H.ui("ef_coin",.5);const p=Fo.find(b=>b.id===y);t=d("¡{pet} ya lleva su {acc}!",{pet:`<b>${kr(Ca(y))}</b>`,acc:kr(wt(p.acc))})}catch{t=d("No se pudo conectar con el servidor.")}finally{r()}}')
source+='\n'+(ROOT/'scripts/pet-accessory-client.js').read_text('utf8')
patch_once('c=!s.jobLvMin||a.jobLevel>=s.jobLvMin', 'c=!s.jobLvMin||a.jobLevel>=s.jobLvMin||(s.id==="prt_castle"&&Ie(a.job).rank===2)')
patch_once('h=!!s.storyOnly&&(!!a.promotion||', 'h=!!s.storyOnly&&(!!localSecondJobId(a)||')
patch_once('a.flatMap(s=>s.promotion?[s.promotion]:[])', 'a.flatMap(s=>localSecondJobId(s)?[localSecondJobId(s)]:[])')
patch_once('a.filter(s=>s.record.runs>0).map(s=>s.job)', 'a.filter(s=>s.record.runs>0).map(s=>Ie(s.job).base??s.job)')
patch_once('...a.map(s=>s.jobLevel)', '...a.map(s=>Math.max(s.jobLevel,s.localSecondJob?.baseJobLevel??0))')
patch_once('jobLevelsGained:a.jobLevel-r', 'jobLevelsGained:Math.max(0,a.jobLevel-r)')
patch_once('talentPoints:rk(a.jobLevel)-rk(r)', 'talentPoints:Math.max(0,rk(a.jobLevel)-rk(r))')
patch_once('return t!=null&&t.promotion?Ta(Ie(t.promotion),t.look.gender):null', 'const job=t?.promotion??(this.g.classDef.rank===2?this.g.classDef.id:null);return job?Ta(Ie(job),t.look.gender):null')
patch_once('if(t.reward&&!a.promotion&&', 'if(t.reward&&!localSecondJobId(a)&&')
# The tower is deferred, but eligibility still recognizes an actual second job.
patch_once('function Au(a){return!!a.promotion}', 'function Au(a){return!!a.promotion||(Ie(a.job).rank??1)>=2}')
patch_once('()=>{var he;Y&&Lw(-Y);for(const ce of Object.keys(t.talents))((he=It[ce])==null?void 0:he.job)===t.job&&delete t.talents[ce];delete t.spec,n(),Oh={reset:_},H.ui("ef_blessing",.3),Ja()}',
           'async()=>{try{await localResetSpecialization(t);n(),Oh={reset:_},H.ui("ef_blessing",.3),Ja()}catch(error){Re(P,Zs(error),[{label:d("Cerrar")}])}}')
# Remove current Wiki development labels, preserving the real promotion gate
# and the historical changelog.
source,count=re.subn(r'Nf=\(\)=>`<span class="wk-dev">[^`]+`','Nf=()=>""',source)
assert count==1,'Wiki development badge changed'
for marker in ('${s.job.rank===2?" dev":""}','${e.job.rank===2?" dev":""}'):
    patch_once(marker,'')
patch_once('${e.job.rank===2?`<span class="wk-dev-tag">${S("En desarrollo","In development","開發中","Em desenvolvimento","開発中")}</span>`:""}','')
for sentence in (
    ' Los 2nd jobs aún están en desarrollo: sus skills pueden cambiar.',
    ' 2nd jobs are still in development: their skills may change.',
    '二轉仍在開發中：其技能可能會調整。',
    ' As segundas classes ainda estão em desenvolvimento: as habilidades delas podem mudar.',
    '2次職はまだ開発中で、スキルが変わる可能性があります。',
):
    patch_once(sentence,'')
source,count=re.subn(r'Sa\(S\("Los 2nd jobs están en desarrollo:[^\n]+?\),"warn"\)\+','',source)
assert count==1,'Wiki second-job status paragraph changed'
source+='\n'+(ROOT/'scripts/second-jobs.js').read_text('utf8')
source+='\n'+(ROOT/'scripts/loot-recovery.js').read_text('utf8')
# A rejected settlement is pending, not a successful zero-item roll. Preserve
# its complete request for the same server receipt when retrying after reload.
patch_once('async function gB(a){const e=se;', 'async function gB(a){localRememberLoot(a);const e=se;')
patch_once('await Ys();const s=await et("POST","op",{op:"loot",key:a.key,kills:a.kills,secs:a.secs,disc:a.disc,...a.dr?{dr:a.dr}:{},...a.pt?{pt:a.pt}:{},...a.mh?{mh:a.mh}:{},...a.gs?{gs:1}:{},...a.sk?{sk:a.sk}:{}});',
           'await Ys();if(!K4())return null;const s=await et("POST","op",localLootBody(a));')
patch_once('return nh(a.key),mB', 'return null')
patch_once('await Ys();const t=e.rk,s=await et("POST","op",{op:"loot",key:t.key,kills:t.kills,secs:t.secs,disc:t.disc,...t.dr?{dr:t.dr}:{},...t.sk?{sk:t.sk}:{}});',
           'await Ys();if(!K4())return;const t=e.rk,s=await et("POST","op",localLootBody(t));')
patch_once('catch(t){se===a&&t instanceof Ot&&t.status<500&&t.status!==429&&nh(e.rk.key)}', 'catch(t){}')
patch_once('if(Date.now()-e.at>dB)return nh(e.rk.key);', '')
patch_once('!!Wt(se.id).claim}const aB=', '!!Wt(se.id).claim||!!Wt(se.id).late}const aB=')
patch_once('if(ka!=null&&ka.ended||await Ys(!1,!0),!sh())return!0;',
           'if(ka!=null&&ka.ended||await Ys(!1,!0),!sh())return!0;const pending=se&&Wt(se.id);if(pending?.late&&!pending.claim&&!Gb&&!rp){await uB(se,pending.late);if(!sh())return!0;}')
prefix='async function et(a,e,t,s=!1){if(!Yc())throw new Error("host");'
assert source.count(prefix)==1
source=source.replace(prefix,prefix+'let localOperationKey=null;if((e==="op"||e.startsWith("endless/"))&&t&&!["loot","tick","runstate"].includes(t.op)&&'+local_hosts+'.includes(location.hostname)){const k="local-operation:"+e+":"+JSON.stringify(t);localOperationKey=k;let id=sessionStorage.getItem(k);if(!id){id=crypto.randomUUID();sessionStorage.setItem(k,id)}t={...t,wid:id};}')
reply='if(!o.ok)throw new Ot(o.status,i);return i}'
assert source.count(reply)==1
source=source.replace(reply,'if(localOperationKey&&(o.ok||o.status<500))sessionStorage.removeItem(localOperationKey);'+reply)
source+='\nexport const preservedRules={items:Ae,monsters:Xe,stages:St,story:We,prices:cb,weaponPrice:xl,drops:qi,cardDrops:og,petDrops:$n,qualities:Ue,gearCap:Nl(1)};export const preservationFunctions={refine:__.toString(),refineOre:db.toString(),dropRate:sy.toString(),quality:PE.toString(),affixes:wh.toString()};\n'
source+='\nimport{localTalentTier}from"./soul_linker-B1Cg7XXW.js";\n'
patch_once('>=E*xi;return E>0?', '>=localTalentTier(s,l,E);return E>0?')
patch_once('<span>${E*xi}</span>', '<span>${localTalentTier(s,l,E)}</span>')
patch_once('n:e.row*xi,branch:mc[e.job]', 'n:localTalentTier(e.job,e.branch,e.row),branch:mc[e.job]')
shared=(ROOT/'reference/shared.js').read_text('utf8')
for old,new in (
    ('>=t.row*$T}', '>=localTalentTier(t.job,t.branch,t.row)}'),
    ('>=o.row*$T&&U1(o,a)', '>=localTalentTier(o.job,o.branch,o.row)&&U1(o,a)'),
):
    assert shared.count(old)==1,old
    shared=shared.replace(old,new)
shared+='\n'+(ROOT/'scripts/talent-tier.js').read_text('utf8')
# Bound the startup burst and retry only recoverable asset failures. Preserve
# the original per-job decoding, texture settings, maps and progress callback.
load_start=shared.index('async load(e){const a=typeof mx')
load_end=shared.index('loadMap(e){',load_start)
load_original=shared[load_start:load_end]
load=load_original
for old,new,count in (
    ('this.manifest=await(await fetch(`${Ys}manifest.json${a}`)).json();',
     'this.manifest=await localAssetRetry(()=>localAssetJSON(`${Ys}manifest.json${a}`));const localTask=localAssetTasks();',1),
    ('await(await fetch(h)).json()', 'await localAssetJSON(h)',1),
    ('await(await fetch(m)).json()', 'await localAssetJSON(m)',1),
    ('.map(async', '.map(localTask(async',5),
    (',c()})', ',c()}))',5),
):
    assert load.count(old)==count,old
    load=load.replace(old,new)
shared=shared[:load_start]+load+shared[load_end:]
shared+='\n'+(ROOT/'scripts/asset-loading.js').read_text('utf8')
probability_patches=runpy.run_path(str(ROOT/'scripts/prepare-probability-client.py'))
shared=probability_patches['patch_shared'](shared)
source=probability_patches['patch_main'](source)
progression_patches=runpy.run_path(str(ROOT/'scripts/prepare-progression-client.py'))
shared=progression_patches['patch_shared'](shared)
source=progression_patches['patch_main'](source)
mail_patches=runpy.run_path(str(ROOT/'scripts/prepare-mail-client.py'))
shared=mail_patches['patch_shared'](shared)
source=mail_patches['patch_main'](source)
party_patches=runpy.run_path(str(ROOT/'scripts/prepare-party-client.py'))
source=party_patches['patch_main'](source)
extended_patches=runpy.run_path(str(ROOT/'scripts/prepare-extended-jobs.py'))
source=extended_patches['patch_main'](source)
shared=extended_patches['patch_shared'](shared)
affix_patches=runpy.run_path(str(ROOT/'scripts/prepare-second-affixes.py'))
shared=affix_patches['patch_shared'](shared)
source=affix_patches['patch_main'](source)
tower_patches=runpy.run_path(str(ROOT/'scripts/prepare-tower-client.py'))
source=tower_patches['patch_main'](source)
options_logout_patches=runpy.run_path(str(ROOT/'scripts/prepare-options-logout.py'))
source=options_logout_patches['patch_main'](source)
extended_patches['write_rules'](client)
main.parent.mkdir(exist_ok=True)
(client/'build/soul_linker-B1Cg7XXW.js').write_text(shared,'utf8',newline='\n')
main.write_text(source,'utf8',newline='\n')
start=source.rindex('$V().catch(')
end=source.index(';export{',start)
native=(source[:start]+'Promise.resolve()'+source[end:]).replace('from"./','from"./client/build/')
native+='\n'+(ROOT/'scripts/native-api.js').read_text('utf8')
native=native.replace('this.world3d=new OE(this.map,document.getElementById("stage"))','this.world3d=new NativeWorld(this.map)')
native=native.replace('this.ambient=new LT(this.map),this.mapEffects=new hN(this.map)','this.ambient=new NativeWorld(this.map),this.mapEffects=new NativeWorld(this.map)')
native=native.replace('this.player=new Hu(t,s)','this.player=new NativeAvatar(t,s)')
# STR textures are intentionally absent on the replay worker. Their real
# factories return null; skip only that visual result, after argument evaluation.
assert native.count('addFx(e,t=!1){this.fx.push(e),')==1
native=native.replace('addFx(e,t=!1){this.fx.push(e),','addFx(e,t=!1){if(e==null)return;this.fx.push(e),')
native+='\n'+(ROOT/'scripts/native-simulation-api.js').read_text('utf8')
native+='\n'+(ROOT/'scripts/mail-rules.js').read_text('utf8')
(TARGET/'native-engine.mjs').write_text(native,'utf8')
html=(ROOT/'reference/index.html').read_text('utf8')
html=options_logout_patches['patch_html'](html)
domain_badge='<span class="sp-tag light">ro-survivors.com</span>'
assert html.count(domain_badge)==1, 'Login domain badge changed'
html=html.replace(domain_badge,f'<span class="sp-tag light">{escape(parsed.netloc.lower())}</span>')
html=re.sub(r'<link[^>]*href="https://fonts\.[^"]*"[^>]*>','',html)
html=re.sub(r'<link[^>]*rel="canonical"[^>]*>','',html)
html=re.sub(r'<meta[^>]*(?:property="og:[^"]+"|name="twitter:[^"]+")[^>]*>','',html)
html=re.sub(r'<title>.*?</title>','<title>堯 の RO</title>',html)
html=html.replace('<title>','<meta name="robots" content="noindex,nofollow,noarchive"><meta name="local-build" content="9742f92f6"><title>')
html=html.replace('</head>','<style id="local-login-links">.sp-links .x,.sp-links .discord{display:none!important}</style></head>')
html=re.sub(r'(?m)^[ \t]+$','',html)
(client/'index.html').write_text(html,'utf8')
(client/'status.json').write_text('{"state":"ok"}','utf8')
(client/'sw.js').write_text("self.addEventListener('install',()=>self.skipWaiting());self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));",'utf8')
# The original sandbox allocator already enforces point budgets, prerequisites,
# specialization exclusivity, dependency-aware refunds, and reset.
talent=(ROOT/'reference/talents.js').read_text('utf8')
for old,new in (
    ('n:s.row*y,branch:h[s.job]', 'n:localTalentTier(s.job,s.branch,s.row),branch:h[s.job]'),
    ('f>=(p+1)*y?', 'f>=localTalentTier(s,a,p+1)?'),
    ('<span>${(p+1)*y}</span>', '<span>${localTalentTier(s,a,p+1)}</span>'),
    ('t("Cada clase tiene 3 ramas; las filas se abren cada {n} puntos puestos en la rama.",{n:y})','localPlannerFooter()'),
):
    assert talent.count(old)==1,old
    talent=talent.replace(old,new)
talent+='\nimport{localTalentTier}from"./soul_linker-B1Cg7XXW.js";\n'
footer={
    'es':'Cada clase tiene 3 ramas. El requisito de puntos de cada fila se muestra en el árbol.',
    'en':'Each class has 3 branches. Each row shows its required points in the tree.',
    'zh-TW':'每個職業有 3 個分支，各層所需點數標示在天賦樹上。',
    'pt-BR':'Cada classe tem 3 ramos. A árvore mostra os pontos necessários para cada linha.',
    'ja':'各職業に3つのツリーがあります。各段階の必要ポイントはツリーに表示されます。',
}
talent+='\nfunction localPlannerFooter(){const text='+json.dumps(footer,ensure_ascii=False)+';return text[I.lang]??text.en}\n'
badge='${a?`<span class="tag dev">${t("En desarrollo")}</span>`:""}'
assert talent.count(badge)==1
talent=talent.replace(badge,'')
rule=re.search(r't\("Viene de \{base\}[^\n]+?\{base:l\(g\(s.base\?\?""\).name\)\}\)',talent)
assert rule,'Talent simulator second-job explanation changed'
talent=talent[:rule.start()]+'localTalentRule('+rule.group()+')'+talent[rule.end():]
suffixes=[
    ' Cada clase de 2nd job está aún en desarrollo y puede cambiar.',
    ' Every 2nd job class is still in development and may change.',
    '所有二轉職業仍在開發中，可能會變動。',
    ' Cada segunda classe ainda está em desenvolvimento e pode mudar.',
    '2次職はどれもまだ開発中で、変更される可能性があります。',
]
talent+='\nfunction localTalentRule(text){for(const suffix of '+json.dumps(suffixes,ensure_ascii=False)+'){if(text.endsWith(suffix))return text.slice(0,-suffix.length)}return text}\n'
talent=talent.replace(' · RO Survivors`',' · 堯 の RO`')
(client/'build/talents-DiDeCrXP.js').write_text(talent,'utf8')
talent_html=(ROOT/'reference/talents.html').read_text('utf8')
talent_html=re.sub(r'<link[^>]*href="https://fonts\.[^"]*"[^>]*>','',talent_html)
talent_html=re.sub(r'<link[^>]*rel="canonical"[^>]*>','',talent_html)
talent_html=re.sub(r'<title>.*?</title>','<title>天賦配點 · 堯 の RO</title>',talent_html)
talent_html=talent_html.replace('<title>','<meta name="robots" content="noindex,nofollow,noarchive"><title>')
talent_html=re.sub(r'(?m)^[ \t]+$','',talent_html)
(client/'talents.html').write_text(talent_html,'utf8')
print('Prepared official build 9742f92f6 for private deployment')

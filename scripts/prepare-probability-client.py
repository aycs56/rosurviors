"""Explicit probability hooks into the preserved source; fail on source drift."""
from pathlib import Path
import json

ROOT=Path(__file__).resolve().parents[1]


def replace_once(source, old, new):
    assert source.count(old)==1, old[:100]
    return source.replace(old,new)


def patch_shared(source):
    old='function OX(t,e,a){const o=Lo[t]?.base;'
    # The original build uses optional chaining in this exact location.
    start=source.index('function OX(t,e,a){')
    end=source.index('}',start)+1
    original=source[start:end]
    assert '15e-5' in original and 'VO' in original, original
    replacement='function OX(t,e,a,values){const o=Lo[t]?.base;if(a&&o&&(o.atk||o.matk))return localRunProbability("drop.bossAttackGear",values);const s=Math.max(0,Math.min(1,(Math.log(e)-lw)/(OO-lw))),p=a?"drop.bossOtherGear":"drop.normalGear",lo=localRunProbability(p+"Min",values),hi=localRunProbability(p+"Max",values);return lo+(hi-lo)*s}'
    source=source[:start]+replacement+source[end:]
    defaults=json.loads((ROOT/'probability-defaults.json').read_text('utf8'))['values']
    helper=(ROOT/'scripts/probability-rules.js').read_text('utf8').replace('__PROBABILITY_DEFAULTS__',json.dumps(defaults,separators=(',',':')))
    return source+'\n'+helper


def patch_main(source):
    source+='\nimport{localSetProbabilities,localCurrentProbability,localRunProbability,localProbabilitySnapshot,localWeightedCosmetic}from"./soul_linker-B1Cg7XXW.js";\nexport{localSetProbabilities,localProbabilitySnapshot};\n'
    source+='\nlet localPendingProbabilityTrip=null;\n'
    source=replace_once(source,'w(this,"gearOdds",new Map);','w(this,"gearOdds",new Map);w(this,"probabilities",localProbabilitySnapshot());')
    for call in ('sy(k.id,k.rate,f)','sy(g.id,g.rate,i)','sy(y.id,y.rate,h)'):
        source=replace_once(source,call,call[:-1]+',this.probabilities.values)')
    source=replace_once(source,'function nc(a){return L5[a-1]??0}','function nc(a){return localCurrentProbability("refine."+a)??0}')
    source=replace_once(source,'function C_(){return L5.lastIndexOf(100)+1}','function C_(){let n=0;while(n<10&&nc(n+1)===100)n++;return n}')
    source=replace_once(source,'function VU(a,e){let t=it(a)', 'async function VU(a,e){try{await et("GET","probabilities")}catch{e();Re(d("Refinar"),"<p>無法讀取目前鍛造機率，請稍後重試。</p>",[{label:d("Vale"),primary:!0}]);return}let t=it(a)')
    source=replace_once(source,'<div class="gc-ball-info"><b>${d(Xs[D])}</b></div>','<div class="gc-ball-info"><b>${d(Xs[D])}</b><small>卡片 ${localCurrentProbability("gacha."+D)}% · 外觀 ${Number((100-localCurrentProbability("gacha."+D)).toFixed(3))}%</small></div>')
    source=replace_once(source,'Cada bola da un cosmético de su colección y, muy pocas veces, la carta de un jefe del Festival. Un cosmético repetido da un fragmento de esa bola, que sirve para craftear incienso.','每顆扭蛋依目前機率抽出卡片或外觀。各外觀依權重抽取；重複外觀會轉為該種扭蛋的一枚碎片，可用來製作薰香。')
    source=replace_once(source,'if(!o.ok)throw new Ot(o.status,i);return i}', 'if(!o.ok)throw new Ot(o.status,i);if(i.probabilities)localSetProbabilities(i.probabilities,e==="run"||e==="op"&&t?.op==="runstate"?"run":"current");return i}')
    old='if(e&&u.run&&(u.runStage??a)===a)return{ok:!0,sl:!!u.sl&&!!u.runKey,cap:u.cap??null,seed:u.seed??null};'
    new='if(e&&u.run&&(u.runStage??a)===a){try{await et("POST","op",{op:"runstate",run:u.run,key:u.runKey,probabilitySnapshot:true})}catch{return{ok:!1,sl:!1}}return{ok:!0,sl:!!u.sl&&!!u.runKey,cap:u.cap??null,seed:u.seed??null};}'
    source=replace_once(source,old,new)
    source=replace_once(source,'run:p.run,runStage:a,cap:b??void 0,seed:v??void 0','run:p.run,runStage:a,cap:b??void 0,seed:v??void 0,rateSnapshot:p.probabilities')
    for boss in ('e.def.boss','i'):
        old=f'({boss}?.001:this.difficulty.easy===1?1e-4*$k:1e-4)'
        new=f'({boss}?localRunProbability("drop.bossCard",this.probabilities.values):localRunProbability("drop.normalCard",this.probabilities.values)*(this.difficulty.easy===1?$k:1))'
        source=replace_once(source,old,new)
    source=replace_once(source,'m.t==="started"?(u=!0,c.run=m.run,i({net:c,started:m}))','m.t==="started"?(m.probabilities&&localSetProbabilities(m.probabilities,"run"),u=!0,c.run=m.run,i({net:c,started:m}))')
    source=replace_once(source,'e.t==="resumed"?(this.sentMoves=', 'e.t==="resumed"?(e.probabilities&&localSetProbabilities(e.probabilities,"run"),this.sentMoves=')
    source=replace_once(source,'case"partyStart":this.on.partyStart(s.trip);', 'case"partyStart":localPendingProbabilityTrip=s.trip;s.trip.probabilities&&localSetProbabilities(s.trip.probabilities,"run");this.on.partyStart(s.trip);')
    source=replace_once(source,'async function X4(a,e=!1,t=1,s=0,n="",o=!1,i="",r=!1,l=1,c=0)', 'async function X4(a,e=!1,t=1,s=0,n="",o=!1,i="",r=!1,l=1,c=0,probabilityGroup="")')
    source=replace_once(source,'const u=Wt(se.id);if(e&&u.run&&(u.runStage??a)===a)', 'const u=Wt(se.id);if(probabilityGroup){try{const saved=await et("POST","op",{op:"runstate",probabilityGroup,char:n,stage:a});if(saved.s==="done")return{ok:!1,sl:!1};if(saved.run){Object.assign(u,{run:saved.run,runKey:saved.key,runStage:saved.stage,sl:saved.sl,cap:saved.cap,rateSnapshot:saved.probabilities});Ua(se.id,u);e=!0}}catch{return{ok:!1,sl:!1}}}if(e&&u.run&&(u.runStage??a)===a)')
    source=replace_once(source,'function OV(a,e){const t=it(a);','function OV(a,e){localPendingProbabilityTrip=e.trip;const t=it(a);')
    source=replace_once(source,'await et("POST","run",{stage:a,mult:t,key:f,bv:Rb.date,','await et("POST","run",{stage:a,mult:t,key:f,bv:Rb.date,...probabilityGroup?{probabilityGroup}:{},')
    source=replace_once(source,'gN(Sn((e==null?void 0:e.difficulty)??t,!n))):{ok:!0,sl:!1}', 'gN(Sn((e==null?void 0:e.difficulty)??t,!n)),n&&localPendingProbabilityTrip?.stage===s?localPendingProbabilityTrip.probabilityGroup:""):{ok:!0,sl:!1}')
    source=replace_once(source,'const p=y.sl;!a.dev','localPendingProbabilityTrip=null;const p=y.sl;!a.dev')
    source=replace_once(source,'const o=t;this.link=new GG(DG(),()=>({name:o,look:s})','const o=t,localRunId=se?Wt(se.id).run:"";this.link=new GG(DG(),()=>({name:o,look:s,runId:localRunId})')
    source=replace_once(source,'u={run:h.run,seed:h.seed,wave:h.wave,last:h.last,char:h.char,best:h.best}','u={run:h.run,seed:h.seed,wave:h.wave,last:h.last,char:h.char,best:h.best,probabilities:h.probabilities}')
    source=replace_once(source,'hE=u?{char:a,wave:u.wave,seed:u.seed,preset:u.preset??null}', 'hE=u?{char:a,wave:u.wave,seed:u.seed,preset:u.preset??null,probabilities:u.probabilities}')
    source=replace_once(source,'function e9(a,e,t,s,n){const o=s.char;', 'function e9(a,e,t,s,n){s.probabilities&&localSetProbabilities(s.probabilities,"run");const o=s.char;')
    return source

"""Minimal hooks into preserved cooperative rewards and save lifecycle."""
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]


def patch_main(source):
    def change(old,new,count=1):
        nonlocal source
        assert source.count(old)==count,old[:100]
        source=source.replace(old,new)
    change('const u=Wt(se.id);if(probabilityGroup)', 'if(!await localSaveBeforeRun())return{ok:!1,sl:!1};const u=Wt(se.id);if(probabilityGroup)')
    # Start encrypted persistence at this task's end, batching an atomic edit.
    change('let wu=0;function JC(){wu||!se||Tt()||(wu=window.setTimeout(()=>{wu=0,Kw()},250))}',
           'let wu=0;let localVaultQueued=false,localVaultSerial=0;function JC(){if(localVaultQueued||!se||Tt())return;localVaultQueued=true;queueMicrotask(()=>{localVaultQueued=false;void Kw()})}')
    change('async function Kw(){const a=se;if(!(!a||!crypto.subtle))try{',
           'async function Kw(){const a=se,serial=++localVaultSerial;if(!(!a||!crypto.subtle))try{')
    change('se===a&&Fc(Bb(a.id),`${Fx(e)}.${Fx(s)}`)',
           'se===a&&serial===localVaultSerial&&Fc(Bb(a.id),`${Fx(e)}.${Fx(s)}`)')
    change('window.addEventListener("pagehide",()=>void Ys(!0)),document.addEventListener("visibilitychange",()=>{document.hidden&&Ys(!0)})',
           'window.addEventListener("pagehide",()=>{void Kw();void Ys(!0)}),document.addEventListener("visibilitychange",()=>{if(document.hidden){void Kw();void Ys(!0)}})')
    # A new tab has no sessionStorage; use the existing encrypted account vault
    # for party checkpoints, retaining legacy tabs and explicit clear markers.
    change('function O1(){try{const a=sessionStorage.getItem(_v);return a?JSON.parse(a):null}catch{return null}}',
           'function O1(){try{if(se&&!Tt()&&Wt().partyResume!==undefined)return Wt().partyResume===null?null:JSON.parse(JSON.stringify(Wt().partyResume));const a=sessionStorage.getItem(_v);return a?JSON.parse(a):null}catch{return null}}')
    change('function Rh(a){try{a?sessionStorage.setItem(_v,JSON.stringify(a)):sessionStorage.removeItem(_v)}catch{}}',
           'function Rh(a){try{const encoded=a?JSON.stringify(a):null;if(se&&!Tt())Ua(se.id,{...Wt(),partyResume:encoded?JSON.parse(encoded):null});encoded?sessionStorage.setItem(_v,encoded):sessionStorage.removeItem(_v)}catch{}}')
    change('bv:Rb.date,...probabilityGroup?', 'bv:Rb.date,rewardProtocol:1,...probabilityGroup?')
    change('if(probabilityGroup){try{const saved=await et("POST","op",{op:"runstate",probabilityGroup,char:n,stage:a});if(saved.s==="done")return{ok:!1,sl:!1};if(saved.run){Object.assign(u,{run:saved.run,runKey:saved.key,runStage:saved.stage,sl:saved.sl,cap:saved.cap,rateSnapshot:saved.probabilities});Ua(se.id,u);e=!0}}catch{return{ok:!1,sl:!1}}}', '''if(probabilityGroup){
      const session=se;
      try{
        const saved=await et("POST","op",{op:"runstate",probabilityGroup,char:n,stage:a});
        if(se!==session||saved.s==="done")return{ok:!1,sl:!1};
        if(saved.run){
          const seed=u.run===saved.run?u.seed:null;
          Ua(session.id,{...Wt(session.id),run:saved.run,runKey:saved.key,runStage:saved.stage,
            sl:saved.sl,gk:saved.gk,rewardCheckpoint:saved.checkpoint,cap:saved.cap,rateSnapshot:saved.probabilities,seed});
          return{ok:!0,sl:!!saved.sl&&!!saved.key,cap:saved.cap??null,seed:seed??null};
        }
        e=false;
      }catch{return{ok:!1,sl:!1}}
    }''')
    change('await et("POST","op",{op:"runstate",run:u.run,key:u.runKey,probabilitySnapshot:true})', 'const restored=await et("POST","op",{op:"runstate",run:u.run,key:u.runKey,probabilitySnapshot:true});if(restored.s==="done")return{ok:!1,sl:!1};Ua(se.id,{...Wt(se.id),gk:restored.gk??u.gk,rewardCheckpoint:restored.checkpoint??u.rewardCheckpoint})')
    change('if(ka!==g||se!==m)return{ok:!1,sl:!1};ka=null,','if(ka!==g||se!==m)return{ok:!1,sl:!1};p.doc&&Qo(m.id,p.rev,p.doc);ka=null,')
    change('run:p.run,runStage:a,cap:', 'run:p.run,runStage:a,gk:p.gk??void 0,rewardCheckpoint:void 0,cap:')
    change('const p=y.sl;!a.dev', 'a=it(a.id)??a;const p=y.sl;!a.dev')
    change('e&&X.restore(e),e&&X.serverDrops', 'e&&X.restore(e),localRestoreGroupCounters(X),e&&X.serverDrops')
    change('w(this,"killsBy",new Map);', 'w(this,"killsBy",new Map);w(this,"localEggTrials",{});')
    change('killsBy:[...this.killsBy],perks:', 'killsBy:[...this.killsBy],localEggTrials:this.localEggTrials,perks:')
    change('this.killsBy=new Map(e.killsBy??[]),e.perks&&', 'this.killsBy=new Map(e.killsBy??[]),this.localEggTrials=e.localEggTrials??{},e.perks&&')
    change('this.discKills++;const c=i*(this.coop&&!e.elite&&!e.def.boss?1/this.coop.partyScale().count:1)', 'this.discKills++;localRecordEggTrial(this,e);const c=i*(this.coop&&!e.elite&&!e.def.boss?1/this.coop.partyScale().count:1)')
    change('this.link.send({k:"mobs",n:t,u:s,d:n,g:o,pn:m,pg:f,e:y,', 'this.link.send({k:"mobs",n:t,u:s,d:n,g:o,pn:m,pg:f,e:y,lc:localGroupCaps(e),')
    change('e.e&&t.netEcon(...e.e),typeof e.t=="number"', 'e.e&&t.netEcon(...e.e),localMergeGroupCaps(t,e.lc),typeof e.t=="number"')
    change('kills:Object.fromEntries(X.killsBy),secs:X.time,disc:X.lootDisc(),', 'kills:Object.fromEntries(X.killsBy),et:localGroupTrials(),secs:X.time,disc:X.lootDisc(),')
    change('key:a.runKey,kills:e.kills,secs:', 'key:a.runKey,kills:e.kills,et:e.et??{},secs:')
    change('key:r.runKey,stage:a,kills:e,secs:', 'key:r.runKey,stage:a,kills:e,et:localGroupTrials(),secs:')
    change('cap:void 0,late:c}),l}', 'cap:void 0,late:c}),r.gk&&localQueueGroupCheckpoint(l),l}')
    change('op:"gloot",key:a.key,kills:a.kills,', 'op:"gloot",key:a.key,kills:a.kills,et:a.et??{},')
    change('async function ml(){if(!se)return;const a=se,e=await et("GET","save");', '''async function ml(){
      if(!se)return;const a=se;
      await localFlushGroupCheckpoints().catch(()=>{});
      if(se!==a)return;
      if(Wc()["account.v1"]&&!K4()){
        await Ys(true);
        if(se!==a)return;
        if(Xw||!K4())throw Error(d("No se pudo conectar con el servidor."));
      }
      const e=await et("GET","save");''')
    change('const e=se;try{await Ys();const t=await et("POST","op",{op:"gclaim",gk:a});',
           'const e=se;try{await Ys(true);if(se!==e||Xw||!K4())return null;const t=await et("POST","op",{op:"gclaim",gk:a});')
    change('const t=se;await Ys();try{const s=await et("POST","op",a);',
           'const t=se;await Ys(true);if(se!==t||Xw||!K4())throw Error(d("No se pudo conectar con el servidor."));try{const s=await et("POST","op",a);')
    change('w(this,"knownPk",new Set);', 'w(this,"knownPk",new Set);w(this,"localWorldSync",true);')
    change('this.known.clear(),this.knownPk.clear()', 'this.known.clear(),this.knownPk.clear(),this.localWorldSync=true', 2)
    change('takeOver(){', 'takeOver(){this.localWorldSync=true;')
    change('for(const r of e.pg??[])t.netPickupGone(r);e.e&&',
           'for(const r of e.pg??[])t.netPickupGone(r);localReconcileReplicaWorld(t,e.sync);e.e&&')
    change('this.link.send({k:"mobs",n:t,u:s,d:n,g:o,pn:m,pg:f,e:y,lc:localGroupCaps(e),...p!==void 0?{t:p}:{tu:b}})',
           'this.link.send({k:"mobs",n:t,u:s,d:n,g:o,pn:m,pg:f,e:y,lc:localGroupCaps(e),...this.localWorldSync?{sync:{m:e.enemies.filter(v=>!v.dead&&!v.removed).map(v=>v.nid),p:[...g]}}:{},...p!==void 0?{t:p}:{tu:b}})&&(this.localWorldSync=false)')
    change('this.link.send({k:"take",nid:s,...n.length?{more:n}:{}}),this.takes=[]',
           'this.link.send({k:"take",nid:s,...n.length?{more:n}:{}})&&(this.takes=[])')
    # The live version refreshes saves periodically, which also delivers pending receipts.
    source+='\n'+(ROOT/'scripts/party-loot-client.js').read_text('utf8')
    return source

// Runs only in the server-side Node process, using the preserved build's rules.
export function nativeSetManifest(manifest) {
  // Loadout affix descriptions use the same item metadata as the browser.
  // Set the resource instance belonging to this engine (including staged builds).
  re.manifest=manifest;
}
export function nativeSecondJobLoadout(doc,id) {
  ng(1);Fu(doc);
  const c=js().find(c=>c.id===id);if(!c)throw new Error('missing');
  const loadout=hg(c);
  return {job:c.job,classId:Bc(c).id,rank:Bc(c).rank,learned:loadout.learned,starts:loadout.starts,jobLevel:c.jobLevel,castle:Km(c,We.findIndex(s=>s.id==='prt_castle'),1e6)};
}
export function nativeSecondJobCastleSettlement(doc,id,job) {
  ng(1);Fu(doc);const c=js().find(c=>c.id===id);
  if(!Ew(c,job)||c.job!==Ie(job).base)throw new Error('bad');
  const result=qw(c,{stage:'prt_castle',win:true,mvps:['high_orc'],time:90,kills:1,level:1,baseExp:0,jobExp:100,loot:[],cards:[],eggs:[]});
  return {doc:Wc(),result};
}
export function nativeTransaction(doc, b, run=null) {
  if(run?.probabilities){localSetProbabilities(run.probabilities,'current');localSetProbabilities(run.probabilities,'run');}
  if(b.op==='groupPool') {
    if(run?.group_pool!==true||!Array.isArray(run.group_runs))throw new Error('bad');
    return nativeGroupPool(doc,run);
  }
  if(b.op==='storyRewardSave') {
    // Only the save endpoint supplies an account-owned run. Never trust an
    // inventory addition merely because the client calls it a story reward.
    const stage=St[run?.stage],fail=()=>{throw new Error('bad')};
    if(!stage?.story||typeof run.id!=='string')fail();
    const next=structuredClone(b.next),before=JSON.parse(doc['account.v1']??'{}'),after=JSON.parse(next['account.v1']??'{}');
    const old=JSON.parse(doc['characters.v1']??'[]').find(c=>c.id===run.character_id);
    const character=JSON.parse(next['characters.v1']??'[]').find(c=>c.id===run.character_id);
    if(!old||!character)fail();
    const existing=new Set((before.inventory??[]).map(item=>item.uid));
    const added=(after.inventory??[]).filter(item=>!existing.has(item.uid));
    if(!added.length)return {baseline:doc,doc:next,changed:false};
    if(run.story_reward_claimed||added.length!==1||!character.stagesCleared?.includes(run.stage))fail();
    const base=Ie(old.job).base??old.job;
    const eligible=stage.jobWeapon&&!old.storyWeapon&&!old.storyWeaponIds?.length
      ?TE[base]??[]:stage.reward&&!localSecondJobId(old)&&!old.stagesCleared?.includes(run.stage)?[stage.reward]:[];
    const item=added[0],tier=xn(run.stage);
    if(!eligible.includes(item.itemId)||typeof item.uid!=='string'||!item.uid||item.uid.length>80||
      item.quality!==Or||item.ilvl!==Mh(run.stage)||item.tier!==tier||
      !Array.isArray(item.cards)||item.cards.length!==tg(item.itemId,Or)||item.cards.some(Boolean)||
      Object.keys(item).some(key=>!['uid','itemId','cards','quality','affixes','ilvl','tier','unid','isNew'].includes(key)))fail();
    if(stage.jobWeapon&&(!character.storyWeapon||JSON.stringify(character.storyWeaponIds)!==JSON.stringify([item.itemId])))fail();
    // Attribute values are generated here, including the old client's automatic
    // missing-story-weapon repair. The submitted affixes never grant value.
    const reward={uid:item.uid,itemId:item.itemId,cards:item.cards,quality:Or,
      affixes:wh(Or,tier,item.itemId,old.job),ilvl:Mh(run.stage),tier,isNew:true};
    after.inventory=after.inventory.map(value=>value.uid===item.uid?reward:value);
    next['account.v1']=JSON.stringify(after);
    const baseline={...doc,'account.v1':JSON.stringify({...before,inventory:[...(before.inventory??[]),reward]})};
    return {baseline,doc:next,changed:true,reward:{uid:reward.uid,itemId:reward.itemId}};
  }
  if(b.op==='secondJobsMigrate') {
    const next=structuredClone(doc),chars=JSON.parse(next['characters.v1']??'[]'),changed=[];
    for(const c of chars)if(localActivateSecond(c))changed.push(c.id);
    if(changed.length)next['characters.v1']=JSON.stringify(chars);
    return {doc:next,changed};
  }
  if(b.op==='secondJobsValidate') {
    const before=new Map(JSON.parse(doc['characters.v1']??'[]').map(c=>[c.id,c]));
    const canonical=v=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):Array.isArray(v)?v.map(canonical):v;
    const same=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
    const fail=()=>{throw new Error('bad')};
    for(const c of JSON.parse(b.next['characters.v1']??'[]')) {
      const old=before.get(c.id),definition=Ie(c.job);
      if(definition.id!==c.job)fail();
      // First-job pages stay locked until an actual promotion. Enforce that
      // boundary for both registration and saves, not only in the UI.
      if((definition.rank??1)<2) {
        if(c.spec!==undefined)fail();
        for(const id of Object.keys(c.talents??{})) {
          const t=It[id];
          if(!t||!ao(c.job).includes(t.job))fail();
        }
      }
      if(!old){
        const initialTower={reached:1,best:0,earned:0,spent:0,ups:{},skills:[]};
        if(definition.rank>=2||c.promotion||c.localSecondJob||!same({...initialTower,...c.endless},initialTower))fail();
        continue;
      }
      if(c.job!==old.job) {
        const expected=structuredClone(old);
        if(!expected.promotion){
          if(!b.castle||definition.base!==old.job||!c.stagesCleared?.includes('prt_castle'))fail();
          expected.promotion=c.job;
        }
        if(!localActivateSecond(expected)||!same(c.localSecondJob,expected.localSecondJob)||c.job!==expected.job||c.jobLevel!==1||c.jobExp!==0||!same(c.talents,old.talents))fail();
      }else if(!same(c.localSecondJob,old.localSecondJob))fail();
      if(c.promotion!==old.promotion&&c.promotion)fail();
      if(definition.rank>=2) {
        if(c.promotion||!Number.isInteger(c.jobLevel)||c.jobLevel<1||c.jobLevel>Wi(c.job)||!Number.isFinite(c.jobExp)||c.jobExp<0)fail();
        if(c.job===old.job&&!b.growth&&(c.jobLevel!==old.jobLevel||c.jobExp!==old.jobExp))fail();
        if(c.spec!==undefined&&(!Number.isInteger(c.spec)||c.spec<0||c.spec>2))fail();
        // Changing a selected specialization requires the paid authoritative op.
        if(old.spec!==undefined&&c.spec!==old.spec)fail();
        for(const [id,rank] of Object.entries(c.talents??{})) {
          const t=It[id];
          if(!t||!ao(c.job).includes(t.job)||!Number.isInteger(rank)||rank<1||rank>t.maxRank||(t.job===c.job&&(c.spec===undefined||c.spec!==t.branch)))fail();
        }
        const baseTalents=talents=>Object.fromEntries(Object.entries(talents??{}).filter(([id])=>It[id]?.job!==c.job));
        // Captured first-job saves may contain legacy prerequisites that the
        // current build no longer accepts. Preserve unchanged inherited nodes;
        // validate all newly allocated second-job nodes under current rules.
        const dependencies=same(baseTalents(c.talents),baseTalents(old.talents))
          ?qL(Object.fromEntries(Object.entries(c.talents).filter(([id])=>It[id]?.job===c.job)))
          :qL(c.talents);
        if(PL(c.job,c.jobLevel,c.talents)||!dependencies)fail();
      }
    }
    return {ok:true,...b.purchases?{petAccessoryCost:nativePetAccessoryCost(doc,b.next)}:{}};
  }
  ng(1);Fu(doc);
  const a=Pt(), chars=js();
  const fail=(code='bad')=>{throw new Error(code)};
  const integer=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max?v:fail();
  const character=id=>chars.find(c=>c.id===id)||fail('missing');
  const item=uid=>a.inventory.find(x=>x.uid===uid)||fail('missing');
  const pay=amount=>{if(!Number.isSafeInteger(amount)||amount<0||a.kafra<amount)fail('missing');a.kafra-=amount;};
  let result={};
  switch(b.op){
    case 'secondSpecReset': {
      const c=character(b.char);
      if(Ie(c.job).rank!==2||c.spec===undefined)fail('missing');
      pay(wb);
      for(const id of Object.keys(c.talents))if(It[id]?.job===c.job)delete c.talents[id];
      delete c.spec;io(c);break;
    }
    case 'towerInfo': {
      const c=character(b.char);result={progress:Xn(c),max:Uc(c),eligible:Au(c),verified:{level:c.level,jobLevel:c.jobLevel,mvps:c.mvpsDefeated??[],promotion:c.promotion??null}};break;
    }
    case 'towerUpgrade':case 'towerSkills':case 'towerReset': {
      // The guardian lets first jobs prepare a loadout before they can enter.
      // Entry eligibility still gates paid progression operations.
      const c=character(b.char);if(b.op!=='towerSkills'&&!Au(c))fail('missing');const p=Xn(c);
      if(b.op==='towerUpgrade'){
        const definition=jf.find(x=>x.id===b.id);if(!definition)fail();const level=p.ups[b.id]??0,cost=tS(definition,level);
        if(level>=mv(b.id)||Ep(p)<cost)fail('missing');p.ups[b.id]=level+1;p.spent+=cost;
      }else if(b.op==='towerSkills'){
        const loadout=hg(c),pool=zE(Bc(c).id,loadout.learned).filter(({id})=>{const skill=we[id];return (!skill.needsShield||loadout.shield)&&(!skill.weapons||skill.weapons.includes(loadout.weapon?.wtype??''));}).map(x=>x.id),fixed=[...new Set(loadout.starts.map(x=>x.skill))].filter(id=>we[id]?.create);
        if(!Array.isArray(b.skills)||new Set(b.skills).size!==b.skills.length||b.skills.length+fixed.length>NE(Bc(c).rank)||b.skills.some(x=>!pool.includes(x)||fixed.includes(x)))fail();p.skills=b.skills;
      }else{pay(Cl);p.ups={};p.spent=0;}
      c.endless=p;io(c);result={progress:p};break;
    }
    case 'buy': {
      const ore=integer(b.ore,1,1000000),count=integer(b.count,1,100);
      if(!Object.hasOwn(cb,ore))fail();
      pay(cb[ore]*count);a.materials[ore]=(a.materials[ore]??0)+count;break;
    }
    case 'buyWeapon': {
      const c=character(b.char),id=integer(b.id,1,1000000),def=Ae[id];
      if(!def?.starter||def.slot!=='weapon'||!Ao(c,def))fail();
      pay(xl);a.inventory.push({...Eh(id,def.cardSlots),owner:c.id,isNew:true});break;
    }
    case 'refine': {
      const x=item(b.uid),type=Zd(Ae[x.itemId]);
      if(!type||(x.refine??0)>=zs)fail();
      const ore=db(type,(x.refine??0)+1);
      if(!(a.materials[ore]>0))fail('missing');
      if(--a.materials[ore]===0)delete a.materials[ore];
      const ok=__(x);result={ok};
      if(!ok){
        a.inventory=a.inventory.filter(y=>y.uid!==x.uid);
        for(const c of chars){for(const [slot,uid] of Object.entries(c.equipped))if(uid===x.uid)delete c.equipped[slot];io(c);}
      }
      break;
    }
    case 'sell': {
      if(!Array.isArray(b.uids)||!Array.isArray(b.cards)||b.uids.length>500||b.cards.length>500)fail();
      const selected=new Set(b.uids),equipped=Xm();let gained=0;
      if(selected.size!==b.uids.length)fail();
      for(const uid of selected){const x=item(uid);if(equipped.has(uid)||x.safe)fail('missing');}
      a.inventory=a.inventory.filter(x=>{
        if(!selected.has(x.uid))return true;
        gained+=Hd(x);for(const card of x.cards)if(card)a.cards[card]=(a.cards[card]??0)+1;
        return false;
      });
      const seen=new Set;
      for(const pair of b.cards){
        if(!Array.isArray(pair)||pair.length!==2||seen.has(pair[0]))fail();
        const id=integer(Number(pair[0]),1,1000000),count=integer(pair[1],1,1000000);seen.add(pair[0]);
        if((a.cards[id]??0)<count)fail('missing');
        gained+=Gd(id)*count;a.cards[id]-=count;if(!a.cards[id])delete a.cards[id];
      }
      a.kafra+=gained;result={gained};break;
    }
    case 'jcraft': {
      if(typeof b.spec!=='string'||!na(b.spec+'.0'))fail();
      if((a.dust??0)<Tr)fail('missing');pay(Ar);a.dust-=Tr;
      let n=Math.random()*M5.reduce((s,v)=>s+v,0),quality=0;
      while(quality<M5.length-1&&(n-=M5[quality])>=0)quality++;
      const key=b.spec+'.'+quality;if(!na(key))fail();
      a.jewels??={};a.jewels[key]=(a.jewels[key]??0)+1;result={key};break;
    }
    case 'jbreak': {
      if(!Array.isArray(b.jewels)||b.jewels.length>1000)fail();
      a.jewels??={};let dust=0;const seen=new Set;
      for(const [key,count] of b.jewels){const j=na(key);if(!j||seen.has(key))fail();seen.add(key);integer(count,1,1000000);if((a.jewels[key]??0)<count)fail('missing');dust+=Hl[j.quality]*count;a.jewels[key]-=count;if(!a.jewels[key])delete a.jewels[key];}
      a.dust=(a.dust??0)+dust;result={dust};break;
    }
    case 'jset':case 'junset': {
      const x=item(b.uid),def=Ae[x.itemId],holes=lb(x.tier,x.quality),hole=integer(b.hole,0,Math.max(0,holes-1));
      if(!holes||x.unid||x.owner||!def)fail();
      const slots=Array.from({length:holes},(_,i)=>x.jewels?.[i]??null);
      if(b.op==='jset'){
        const j=na(b.key);if(!j||!(a.jewels?.[b.key]>0)||l_[j.color]&&!l_[j.color].includes(def.slot))fail('missing');
        if(--a.jewels[b.key]===0)delete a.jewels[b.key];slots[hole]=b.key;
      }else{if(!slots[hole])fail('missing');slots[hole]=null;}
      x.jewels=slots;break;
    }
    case 'gacha': {
      const status=()=>({balls:Dc.map(id=>a.materials[id]??0),incense:a.materials[bu]??0});
      if(b.ball===undefined){result={gacha:status()};break;}
      character(b.char);const ball=integer(b.ball,0,2),count=integer(b.count??1,1,100),currency=Dc[ball];
      if((a.materials[currency]??0)<count)fail('missing');a.materials[currency]-=count;
      if(!a.materials[currency])delete a.materials[currency];
      const got=[],owned=Wv(),pool=ox(ball);
      for(let i=0;i<count;i++){
        if(Math.random()<localCurrentProbability('gacha.'+ball)/100){const card=tR[ball][Math.floor(Math.random()*tR[ball].length)];a.cards[card]=(a.cards[card]??0)+1;got.push({kind:'card',id:card});}
        else{
          const id=localWeightedCosmetic(ball,pool),dup=owned.has(id);
          if(dup)a.materials[vi[ball]]=(a.materials[vi[ball]]??0)+1;
          else owned.add(id);
          got.push({kind:'cosmetic',id,dup});
        }
      }
      const cosmetic=JSON.parse(Wc()['cosmetics.v1']??'{"owned":[],"worn":{}}');cosmetic.owned=[...owned];ds.setItem(xa('ro-survivors.cosmetics.v1'),JSON.stringify(cosmetic));
      result={...status(),frags:vi.map(id=>a.materials[id]??0),got};break;
    }
    case 'incense': {
      const ball=integer(b.ball,0,2),count=integer(b.count??1,1,100),cost=xb.incense[ball]*count,id=vi[ball];
      if((a.materials[id]??0)<cost)fail('missing');a.materials[id]-=cost;if(!a.materials[id])delete a.materials[id];
      a.materials[bu]=(a.materials[bu]??0)+count;result={incense:a.materials[bu],frags:vi.map(id=>a.materials[id]??0)};break;
    }
    case 'groupGrant': {
      if(!run?.id||!Array.isArray(run.group_award))fail();
      const c=run.reward_state?.profile?.character??character(run.character_id),granted={gear:[],cards:[],eggs:[]};
      for(const drop of run.group_award){
        if(drop.kind==='gear'){
          const gear={...Eh(drop.ref,tg(drop.ref,drop.quality)),quality:drop.quality,
            affixes:wh(drop.quality,drop.tier,drop.ref,c.job),ilvl:drop.ilvl,tier:drop.tier,isNew:true};
          a.inventory.push(gear);granted.gear.push(gear);
        }else if(drop.kind==='card'){
          a.cards[drop.ref]=(a.cards[drop.ref]??0)+1;granted.cards.push(drop.ref);
        }else if(drop.kind==='egg'&&!F_().some(id=>$n[id]?.egg===drop.ref))granted.eggs.push(drop.ref);
      }
      if(granted.eggs.length)D_(null,0,granted.eggs);
      result={granted};break;
    }
    case 'lootCheck':case 'loot': {
      if(!run)fail();const stage=St[run.stage],c=run.balls_only||b.op==='lootCheck'?null:character(run.character_id);
      const check=b.op==='lootCheck',kills=b.kills??{},counts=b.dr??{},granted={gear:[],cards:[],eggs:[]};
      if(!counts||typeof counts!=='object'||Array.isArray(counts)||!run.cap)fail();
      let normal=0,cards=0;
      const cap=run.cap;
      const discovery=b.disc??0,mask=integer(run.request.t3??0,0,15),tier3=xn(run.stage)>=Oi;
      if(typeof discovery!=='number'||!Number.isFinite(discovery)||discovery<0)fail();
      const t3Count=tier3?[1,2,4,8].filter(bit=>mask&bit).length:0;
      for(const [mob,values] of Object.entries(counts)){
        if(!Xe[mob]||!Array.isArray(values)||values.length!==2)fail();
        const n=integer(values[0],0,100),ncard=integer(values[1],0,100),k=integer(kills[mob]??0,0,100000);
        if(n>k*Math.max(1,Xe[mob].lootRolls??1)||ncard>k)fail();
        const boss=!!Xe[mob].boss;
        if(boss){if(n>(cap.boss[Xe[mob].group??mob]??0))fail();}
        else normal+=n;
        cards+=ncard;
        const pool=(qi[mob]??[]).filter(x=>!Iu(x.id));
        const card=og[mob];if(ncard&&(!card||localRunProbability(boss?'drop.bossCard':'drop.normalCard')<=0))fail();
        if(n&&(!pool.length||pool.every(x=>sy(x.id,x.rate,boss)<=0)))fail();
        if(check||run.balls_only)continue;
        for(let i=0;i<n;i++){
          if(!pool.length)fail();
          const weights=pool.map(x=>sy(x.id,x.rate,boss)),total=weights.reduce((p,v)=>p+v,0);if(total<=0)fail();
          let roll=Math.random()*total,index=0;
          while(index<weights.length-1&&(!weights[index]||(roll-=weights[index])>=0))index++;
          const id=pool[index].id,quality=Ek(Math.random(),NS,Xe[mob].boss==='mvp'?Or:Xe[mob].boss==='mini'?ay:0,discovery,!!run.request.easy,t3Count,tier3);
          const tier=xn(run.stage),gear={...Eh(id,tg(id,quality)),quality,affixes:wh(quality,tier,id,c.job),ilvl:Mh(run.stage),tier,isNew:true};
          a.inventory.push(gear);granted.gear.push(gear);
        }
        if(ncard){a.cards[card]=(a.cards[card]??0)+ncard;for(let i=0;i<ncard;i++)granted.cards.push(card);}
      }
      if(normal>cap.mob||cards>cap.card)fail();
      if(check)return {ok:true};
      // Online play suppresses local eggs. Roll them here with the preserved
      // per-kill odds and persist ownership in the same transaction as loot.
      if(!stage.story&&!stage.season&&!run.shared_pool){
        const owned=new Set(F_()),mult=(run.request.mult??1)/(run.request.speed??1);
        for(const [mob,k] of Object.entries(kills)){
          const pet=$n[mob];
          if(!pet||pet.from||pet.secret||owned.has(mob)||k<=0)continue;
          const chance=Math.min(1,un(!!Xe[mob]?.boss)*mult);
          if(Math.random() < -Math.expm1(k*Math.log1p(-chance))){granted.eggs.push(pet.egg);owned.add(mob);}
        }
        if(granted.eggs.length)D_(null,0,granted.eggs);
      }
      if(stage.season&&!run.shared_pool){
        granted.balls=[];const groups=new Set;
        for(const [mob,n] of Object.entries(kills))if(n>0&&ZI[mob]!==undefined){
          const group=Xe[mob]?.group;if(group&&groups.has(group))continue;if(group)groups.add(group);
          const ball=ZI[mob],count=group?1:n;a.materials[Dc[ball]]=(a.materials[Dc[ball]]??0)+count;
          for(let i=0;i<count;i++)granted.balls.push(ball);
        }
      }
      result={granted};break;
    }
    default:fail('unsupported');
  }
  Yo(a);
  return {doc:Wc(),...result};
}

// The existing save transaction owns the debit and accessory grant together.
// Read eligibility from the persisted document, never the submitted intimacy.
function nativePetAccessoryCost(before,after) {
  const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
  const read=doc=>{
    const value=JSON.parse(doc['pets.v1']??'{}');
    if(!object(value)||!object(value.pets??{}))return null;
    const pets=value.pets??{};
    if(Object.values(pets).some(p=>!object(p)||(p.acc!==undefined&&typeof p.acc!=='boolean')))return null;
    return pets;
  };
  const old=read(before),next=read(after);if(!old||!next)return -1;
  if(Object.entries(old).some(([id,p])=>p.acc===true&&next[id]?.acc!==true))return -1;
  let cost=0;
  for(const [id,p] of Object.entries(next))if(p.acc===true&&old[id]?.acc!==true){
    if(!$n[id]?.acc||!old[id]||!Number.isFinite(old[id].intimacy)||old[id].intimacy<pb)return -1;
    cost+=Wn;
  }
  return cost;
}

function nativeGroupPool(doc,run){
  const rows=run.group_runs,profiles=run.group_members??rows.map(r=>r.reward_state.profile),pool=[],kills={},trials={};
  const budget={mob:0,card:0,boss:{}};
  for(const row of rows){
    const cp=row.reward_state.checkpoint,counts={};
    for(const [mob,n] of Object.entries(cp.kills))kills[mob]=Math.max(kills[mob]??0,n);
    for(const [mob,buckets] of Object.entries(cp.et??{})){
      const total=trials[mob]??=[0,0,0];buckets.forEach((n,i)=>total[i]+=n);
    }
    for(const [mob,[gear,cards]] of Object.entries(cp.dr)){
      const boss=Xe[mob].boss,group=Xe[mob].group??mob;
      const n=Math.min(gear,Math.max(0,boss?(row.cap.boss[group]??0)-(budget.boss[group]??0):row.cap.mob-budget.mob));
      const c=Math.min(cards,Math.max(0,row.cap.card-budget.card));
      if(boss)budget.boss[group]=(budget.boss[group]??0)+n;else budget.mob+=n;budget.card+=c;
      counts[mob]=[n,c];
    }
    const profile=row.reward_state.profile,base={...doc,'characters.v1':JSON.stringify([profile.character]),'pets.v1':JSON.stringify(profile.pets)};
    const reward=nativeTransaction(base,{...cp,dr:counts,op:'loot'},{...row,shared_pool:true,probabilities:run.probabilities}).granted;
    for(const gear of reward.gear)pool.push({kind:'gear',ref:gear.itemId,quality:gear.quality,tier:gear.tier,ilvl:gear.ilvl});
    for(const ref of reward.cards)pool.push({kind:'card',ref,quality:Gn});
  }
  const first=rows[0],stage=St[first.stage],mult=(first.request.mult??1)/(first.request.speed??1);
  if(!stage.story&&!stage.season)for(const [mob,n] of Object.entries(kills)){
    const pet=$n[mob];if(!pet||pet.from||pet.secret||profiles.every(p=>p.pets?.pets?.[mob]))continue;
    const buckets=trials[mob]??(Xe[mob]?.boss?[n,0,0]:rows.length===3?[0,0,n]:rows.length===2?[0,n,0]:[n,0,0]);
    const p=Math.min(1,un(!!Xe[mob]?.boss)*mult),scales=[1,2,2.75];
    const log=buckets.reduce((v,k,i)=>v+(k?Math.log1p(-p/scales[i])*k:0),0);
    if(Math.random() < -Math.expm1(log))pool.push({kind:'egg',ref:pet.egg,quality:Gn,pet:mob});
  }
  pool.sort((a,b)=>{
    const rank=d=>d.kind==='gear'&&d.quality>=ay?-10-d.quality:d.kind==='gear'?2:1;
    return rank(a)-rank(b);
  });
  for(const drop of pool){
    drop.eligible=profiles.flatMap((p,i)=>drop.kind==='egg'&&p.pets?.pets?.[drop.pet]?[]:[i]);
    drop.need=drop.eligible.filter(i=>drop.kind!=='gear'||Ao(profiles[i].character,Ae[drop.ref]));
  }
  return {pool};
}

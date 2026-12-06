// Account-scoped outbox: a lost final checkpoint must survive reload and retry.
function localReconcileReplicaWorld(game,sync){
  if(!Array.isArray(sync?.m)||!Array.isArray(sync?.p))return;
  // Reconcile after this host snapshot's death events, never on welcome.
  const mobs=new Set(sync.m),pickups=new Set(sync.p);
  for(const enemy of game.enemies)
    if(enemy.nid&&!enemy.dead&&!enemy.removed&&!mobs.has(enemy.nid))game.vanishEnemy(enemy);
  for(const pickup of game.pickups){
    if(!pickup.nid||pickup.dead||pickup.kind==="drop"||pickup.kind==="ball")continue;
    if(!pickups.has(pickup.nid))pickup.dead=true;
    else{pickup.magnet=false;pickup.view.visible=true;}
  }
  game.sweepPickups();
}
let localGroupFlush=null;
function localGroupTrials(){return X?.localEggTrials?structuredClone(X.localEggTrials):{};}
function localQueueGroupCheckpoint(payload){
  if(!se)return;
  const meta=Wt(se.id),pending=(meta.groupPending??[]).filter(p=>p.key!==payload.key);
  pending.push({...payload,final:true});Ua(se.id,{...meta,groupPending:pending});
  localFlushGroupCheckpoints().catch(()=>{});
}
async function localFlushGroupCheckpoints(){
  if(localGroupFlush)return localGroupFlush;
  if(!se)return;
  const account=se;
  localGroupFlush=(async()=>{
    for(const checkpoint of Wt(account.id).groupPending??[]){
      await et('POST','op',{op:'tick',rk:checkpoint});
      if(se!==account)return;
      const meta=Wt(account.id);
      Ua(account.id,{...meta,groupPending:(meta.groupPending??[]).filter(p=>p.key!==checkpoint.key)});
    }
  })();
  try{await localGroupFlush;}finally{localGroupFlush=null;}
}
async function localSaveBeforeRun(){
  const account=se;
  try{await localFlushGroupCheckpoints();await Ys(true);return se===account&&K4();}catch{return false;}
}
function localRecordEggTrial(game,enemy){
  if(enemy.def.t3||!$n[enemy.def.id])return;
  const scale=game.coop&&!enemy.elite&&!enemy.def.boss?game.coop.partyScale().count:1;
  const buckets=game.localEggTrials[enemy.def.id]??=[0,0,0];
  buckets[scale>=2.75?2:scale>=2?1:0]++;
}
function localGroupCaps(game){return {mob:game.mobLoot,cards:game.mysteryCards,boss:Object.fromEntries(game.bossDrops)};}
function localMergeGroupCaps(game,value){
  if(!value)return;
  const finite=n=>Number.isSafeInteger(n)&&n>=0&&n<=1000;
  if(finite(value.mob))game.mobLoot=Math.max(game.mobLoot,value.mob);
  if(finite(value.cards))game.mysteryCards=Math.max(game.mysteryCards,value.cards);
  for(const [mob,n] of Object.entries(value.boss??{}))if(finite(n))game.bossDrops.set(mob,Math.max(game.bossDrops.get(mob)??0,n));
}
function localRestoreGroupCounters(game){
  const cp=se?Wt(se.id).rewardCheckpoint:null;if(!cp)return;
  for(const [mob,n] of Object.entries(cp.kills??{}))game.killsBy.set(mob,Math.max(game.killsBy.get(mob)??0,n));
  for(const [mob,values] of Object.entries(cp.dr??{})){
    const old=game.dropsBy.get(mob)??[0,0];game.dropsBy.set(mob,values.map((n,i)=>Math.max(n,old[i])));
  }
  for(const [mob,values] of Object.entries(cp.et??{})){
    const old=game.localEggTrials[mob]??[0,0,0];game.localEggTrials[mob]=values.map((n,i)=>Math.max(n,old[i]));
  }
  const caps={mob:0,cards:0,boss:{}};
  for(const [mob,[gear,cards]] of game.dropsBy){
    caps.cards+=cards;
    if(Xe[mob]?.boss){const key=Xe[mob].group??mob;caps.boss[key]=(caps.boss[key]??0)+gear;}else caps.mob+=gear;
  }
  localMergeGroupCaps(game,caps);
}

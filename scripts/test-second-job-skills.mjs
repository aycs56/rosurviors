import './native-host.mjs';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
process.on('uncaughtException',e=>{console.error(e.message);console.error(e.stack?.split('\n').filter(s=>s.length<350).slice(1,7).join('\n'));process.exit(1)});
const work=resolve('var/extended-stage-test'),mod=await import(pathToFileURL(resolve(work,'engine.mjs'))),p=mod.stageQA,docs=JSON.parse(readFileSync(resolve(work,'docs.json'),'utf8'));
const shared=await import(pathToFileURL(resolve(dirname(process.env.COFFEE_ENGINE_PATH??resolve('native-engine.mjs')),'client/build/soul_linker-B1Cg7XXW.js')));
const mode=process.env.QA_SECOND_MODE??'new';
if(mode==='legacy'){const rates=mod.localProbabilitySnapshot();delete rates.secondTalentRules;mod.localSetProbabilities(rates,'run');}
if(mode==='new'){const rates=mod.localProbabilitySnapshot();assert.equal(rates.secondTalentRules,1);for(const value of [0,2,true,'1',null])assert.throws(()=>mod.localSetProbabilities({...rates,secondTalentRules:value},'run'),/bad/);mod.localSetProbabilities(rates,'run');}
p.Mn.from=()=>p.Mn.EMPTY;
const meta=JSON.parse(readFileSync('client/assets/maps/prt_fild08/map.json','utf8')),map={...meta,walk:{w:meta.collision.w,h:meta.collision.h,mask:new Uint8Array(readFileSync('client/assets/maps/prt_fild08/'+meta.collision.file))},warps:meta.warps??[],fires:meta.fires??[],lights:meta.lights??[],name:'prt_fild08',ambient:null};
function game(job,node){const g=mod.qaStage(docs[job],'stages-'+job,12345,map,'prontera'),decal=()=>({dispose(){},setTint(){},setColor(){},position:{set(){}},scale:{set(){}}});g.groundSprite=decal;g.zoneDecal=decal;g.atmosphere=null;g.gloom=null;g.hall=null;g.player.view.addChild(new p.be);const add=g.addFx.bind(g);g.addFx=fx=>{if(fx)add(fx)};g.script={...g.script,waves:[],bosses:[],runLength:1e9};g.closeAt=1e9;g.god=false;
 if(node){const c=p.js()[0];c.talents={[node]:p.It[node].maxRank};g.loadout=p.hg(c);g.recomputeStats();assert.ok(Object.values(g.skillMod(p.It[node].mod.skill)).some(v=>typeof v==='number'&&v>0),'isolated node must be active');}
 g.weapons=[];return g;}
function enemy(g,x,y=0){const e=g.spawnEnemy('pupa',1,false,{x:g.player.x+x,y:g.player.y+y});e.hp=e.maxHp=1e7;e.qaAnchor={x:e.x,y:e.y};g.rebuildGrid();return e;}
function tick(g,seconds){for(let i=0;i<Math.ceil(seconds*60);i++){for(const e of g.enemies)if(e.qaAnchor){e.x=e.qaAnchor.x;e.y=e.qaAnchor.y;}g.tick(1/60);}}
const nodes=[['star_gladiator','full_moon_kick','star_gladiator.1.s1bf'],['star_gladiator','new_moon_kick','star_gladiator.1.s2b3'],['star_gladiator','new_moon_kick','star_gladiator.1.s2bf'],['soul_linker','estun','soul_linker.1.s1bf']];
const effects=[];
for(const [job,id,node] of nodes){const g=game(job,node);g.addWeapon(id);const w=g.weapons[0],main=enemy(g,40),near=enemy(g,45,55),far=enemy(g,45,240);let hits=0;const hit=g.damageEnemy.bind(g);g.damageEnemy=(e,n,opt)=>{if(e===main)hits++;return hit(e,n,opt)};assert.equal(w.release(g),true);g.weapons=[];tick(g,.6);effects.push({job,id,node,mod:g.skillMod(id),hits,damage:1e7-main.hp,near:1e7-near.hp,far:1e7-far.hp,checks:g.checks,hash:g.stateHash()});g.destroy();}
writeFileSync(resolve(work,'second-effects-'+mode+'.json'),JSON.stringify(effects,null,2));
if(mode==='baseline'){console.log(JSON.stringify({mode,effects}));process.exit(0)}
if(mode==='legacy'){assert.deepEqual(effects,JSON.parse(readFileSync(resolve(work,'second-effects-baseline.json'),'utf8')));console.log('PASS: old rules preserve all four effect hashes');process.exit(0)}
assert.ok(effects[0].hits>=2,'Full Moon capstone must deliver the extra pulse');
for(const row of effects.slice(1)){assert.ok(row.near>0,row.node+' must damage nearby enemies');assert.equal(row.far,0,row.node+' must not damage enemies outside its splash radius');}
const combat=[];
for(const job of ['star_gladiator','soul_linker']){
 const skills=[...new Set(Object.values(p.It).filter(n=>n.job===job).map(n=>n.learn).filter(Boolean))];
 const base=game(job);const basic=base.basicAttack;assert.ok(!base.loadout.missingWeapon);base.destroy();
 for(const id of [basic,...skills])for(const upgrades of [0,9]){
  const g=game(job);g.addWeapon(id);const w=g.weapons[0];for(let i=0;i<upgrades;i++){const choice=w.rollUpgrade(g);assert.ok(choice,id+' upgrade');w.applyUpgrade(choice);}tick(g,1);assert.equal(w.casts,0,id+' must wait for targets');const target=enemy(g,40),other=enemy(g,65,20);let support=false;
  if(['kaizel','kaahi','kaupe','union'].includes(id)){assert.ok(w.release(g));g.god=false;g.weapons=[];
   if(id==='kaizel'){g.hp=10;g.hurtPlayer(100,target,true);assert.ok(g.hp>10&&g.hp<=g.stats.maxHp);assert.equal(g.buffValue('kaizel'),0);}
   if(id==='kaahi'){g.hp=g.stats.maxHp*.4;const hp=g.hp;g.hurtPlayer(1,target,true);assert.ok(g.hp>hp);}
   if(id==='kaupe'){const hp=g.hp;for(let n=0;n<3;n++)g.hurtPlayer(1,target,true);assert.equal(g.hp,hp);g.hurtPlayer(1,target,true);assert.ok(g.hp<hp);}
   if(id==='union'){assert.ok(g.buffValue('damage')>0&&g.buffValue('haste')>0&&g.buffValue('speed')>0);g.time=g.buffs.get('damage').until+.1;assert.equal(g.buffValue('damage'),0);}support=true;
  }else{tick(g,Math.max(16,2*w.finalCooldown(g)+2*w.finalCastTime(g)+3));assert.ok(w.casts>=2,id+' casts repeatedly');assert.ok(target.hp<1e7||other.hp<1e7,id+' real damage');}
  combat.push({job,id,upgrades,rank:w.rank,casts:w.casts,damage:2e7-target.hp-other.hp,support});g.destroy();
 }
}
const promotions=[],builds=[];
p.Fu(docs.taekwon);const original=p.js()[0],oldNodes=Object.values(p.It).filter(t=>t.job==='taekwon').sort((a,b)=>a.branch-b.branch||a.row-b.row);
for(let i=0;i<50;i++){const node=oldNodes.find(t=>shared.w(t,'taekwon',50,original.talents));assert.ok(node);original.talents[node.id]=(original.talents[node.id]??0)+1;}p.io(original);const before=p.Wc(),oldTalents=structuredClone(original.talents);
for(const job of ['star_gladiator','soul_linker']){
 p.Fu(before);const c=p.js()[0];assert.ok(p.Ew(c,job));p.qw(c,{stage:'prt_castle',win:true,time:100,level:1,kills:1,bossKills:1,mvps:['high_orc'],killsBy:{high_orc:1},baseExp:0,jobExp:0,loot:[],cards:[],eggs:[]});p.io(c);const next=p.Wc();
 assert.ok(mod.nativeTransaction(before,{op:'secondJobsValidate',next,castle:true,growth:true}).ok);p.Fu(next);const fresh=p.js()[0];assert.equal(fresh.job,job);assert.equal(fresh.jobLevel,1);assert.equal(fresh.jobExp,0);assert.deepEqual(fresh.talents,oldTalents);assert.equal(fresh.localSecondJob.baseJobLevel,50);assert.ok(p.Au(fresh));
 promotions.push({job,jobLevel:fresh.jobLevel,jobExp:fresh.jobExp,baseJobLevel:fresh.localSecondJob.baseJobLevel,inheritedPoints:Object.values(fresh.talents).reduce((a,b)=>a+b,0),towerEligible:p.Au(fresh)});
 fresh.jobLevel=50;p.io(fresh);const qualified=p.Wc(),base=JSON.parse(qualified['characters.v1'])[0],targets=Object.values(p.It).filter(t=>t.job===job);
 for(const wanted of targets){const talents={...oldTalents},nodes=targets.filter(t=>t.branch===wanted.branch).filter(t=>{if(!t.path)return true;const skill=t.path.slice(0,t.path.lastIndexOf('.'));return wanted.path?.startsWith(skill+'.')?t.path===wanted.path:t.path.endsWith('.a')}).sort((a,b)=>a.row-b.row);
  for(let i=0;i<50;i++){const node=shared.w(wanted,job,50,talents,wanted.branch)?wanted:nodes.find(t=>shared.w(t,job,50,talents,wanted.branch));if(!node)break;talents[node.id]=(talents[node.id]??0)+1;}
  assert.equal(talents[wanted.id],wanted.maxRank);assert.ok(shared.co(talents));const build={...qualified,'characters.v1':JSON.stringify([{...base,spec:wanted.branch,talents}])};assert.ok(mod.nativeTransaction(qualified,{op:'secondJobsValidate',next:build}).ok);p.Fu(build);assert.deepEqual(p.js()[0].talents,talents);builds.push({job,target:wanted.id,rank:talents[wanted.id],newPoints:Object.entries(talents).filter(([id])=>id.startsWith(job+'.')).reduce((n,[,rank])=>n+rank,0),saved:true});
 }
}
writeFileSync(resolve(work,'second-skills.json'),JSON.stringify({ok:true,effects,combat,promotions,builds,scope:'12 second-job active skills and two equipped basic attacks at base and nine legal card upgrades; original damage, cooldown and support hooks; isolated single-node effect probes distinct from 150 legal talent saves; two original promotion/migration/serialization paths preserve 50 first-job points'},null,2));console.log(JSON.stringify({ok:true,cases:combat.length,effects:effects.length,promotions:promotions.length,builds:builds.length}));process.exit(0);

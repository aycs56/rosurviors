import './native-host.mjs';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
process.on('uncaughtException',error=>{console.error(error.message);console.error(error.stack?.split('\n').filter(line=>line.length<350).slice(1,7).join('\n'));process.exit(1);});
const engine=resolve(process.env.COFFEE_ENGINE_PATH||'native-engine.mjs');
const work=resolve('var/extended-jobs-test');mkdirSync(work,{recursive:true});
const build=resolve(dirname(engine),'client/build');
let source=readFileSync(engine,'utf8').replaceAll('from"./client/build/','from"'+pathToFileURL(build).href+'/');
source+='\nexport const extendedQA={ex,P1,RI,ng,Fu,Wc,js,io,Ie,It,we,Mn,qc,ig};\n';
writeFileSync(resolve(work,'engine.mjs'),source);
const module=await import(pathToFileURL(resolve(work,'engine.mjs'))),p=module.extendedQA;
// GPU-generated decorative canvases use an empty texture in this Node test;
// all targeting, collision, damage, status and cooldown logic stays original.
p.Mn.from=()=>p.Mn.EMPTY;
const shared=await import(pathToFileURL(resolve(build,'soul_linker-B1Cg7XXW.js')));
const jobs=['gunslinger','taekwon','ninja'],report=[];
for(const job of jobs){
 p.ng(1);p.Fu({});
 const definition=p.Ie(job),talents=Object.values(p.It).filter(t=>t.job===job);
 const skills=[...new Set([definition.start,...(p.qc[job]??p.ig[job]??[]),...talents.map(t=>t.learn).filter(Boolean)])];
 report.push({job,locked:p.ex(job)!==undefined,wiki:p.P1(definition),start:definition.start,skills:skills.map(id=>({id,kind:p.we[id]?.kind,create:typeof p.we[id]?.create})),talents:talents.length});
}
console.log(JSON.stringify(report));
const meta=JSON.parse(readFileSync('client/assets/maps/endless/map.json','utf8'));
const map={...meta,walk:{w:meta.collision.w,h:meta.collision.h,mask:new Uint8Array(readFileSync('client/assets/maps/endless/'+meta.collision.file))},warps:meta.warps??[],fires:meta.fires??[],lights:meta.lights??[],name:'endless',ambient:null};
function character(job,talents={},spec){
 p.ng(1);p.Fu({});const initial={...p.RI(job,false),id:'extended-qa',name:'QA',job,slot:0,look:{gender:'m',hair:1,hairColor:0,cloth:0},record:{runs:0,wins:0,totalKills:0,bestTime:0,bestLevel:0,bestKills:0,totalTime:0},talents,jobLevel:50,...spec===undefined?{}:{spec}};
 p.Fu({'characters.v1':JSON.stringify([initial]),'account.v1':JSON.stringify({inventory:[],cards:{},materials:{},kafra:0,unlocks:[]})});const c=p.js()[0];p.io(c);return {c,doc:p.Wc()};
}
function gameFor(job,talents={},spec){const {c,doc}=character(job,talents,spec);const g=module.nativeTower(doc,c.id,12345,map);g.endless.state='done';g.groundSprite=()=>({dispose(){}});g.addFx=()=>{};return g;}
if(process.env.QA_EXTENDED_REPLAY){
 const mode=process.env.QA_EXTENDED_REPLAY,values=JSON.parse(readFileSync('probability-defaults.json','utf8')).values;
 const snapshot={version:0,values,targetCardCap:15,...mode==='new'?{extendedTalentRules:1}:{}};module.localSetProbabilities(snapshot,'run');
 const rows=[];
 for(const promotion of ['star_gladiator','soul_linker']){
  const nodes=Object.values(p.It).filter(t=>t.job==='taekwon'&&t.branch===1).sort((a,b)=>a.row-b.row),talents={};
  for(let n=0;n<50;n++){const node=nodes.find(t=>shared.w(t,'taekwon',50,talents,1));if(!node)break;talents[node.id]=(talents[node.id]??0)+1;}
  const {c,doc}=character('taekwon',talents,1);c.promotion=promotion;doc['characters.v1']=JSON.stringify([c]);
  const g=module.nativeTower(doc,c.id,12345,map);g.endless.state='done';g.groundSprite=()=>({dispose(){}});g.addFx=()=>{};g.weapons=[];g.addWeapon('heel_drop');const w=g.weapons[0];
  assert.equal(g.classDef.id,promotion);const e=enemy(g,185);advance(g,w,12);rows.push({job:promotion,hash:g.stateHash(),checks:g.checks,hp:e.hp,mod:g.skillMod('heel_drop')});
 }
 if(mode==='legacy')assert.deepEqual(rows,JSON.parse(readFileSync(resolve(work,'replay-baseline.json'),'utf8')),'all legacy replay checkpoints must match the previous engine');
 if(mode==='new')assert.ok(rows.every(row=>row.hp<1e6&&row.mod.reach===.2&&row.mod.area===0));
 writeFileSync(resolve(work,'replay-'+mode+'.json'),JSON.stringify(rows,null,2));console.log(JSON.stringify({mode,checks:rows.reduce((n,row)=>n+row.checks.length,0),ok:true}));process.exit(0);
}
if(process.env.QA_COMBAT_ONLY!=='1')for(const entry of report){assert.equal(entry.locked,false,entry.job+' must be selectable without account unlocks');assert.equal(entry.wiki,true,entry.job+' skills must be discoverable in the existing library');}
const combat=[];
function advance(g,w,seconds){for(let i=0;i<Math.ceil(seconds*60);i++){
 for(const e of g.enemies)if(e.qaAnchor){e.x=e.qaAnchor.x;e.y=e.qaAnchor.y;}
 g.tick(1/60);g.qaMaxSpeed=Math.max(g.qaMaxSpeed??0,g.buffValue('speed'));
}}
function enemy(g,x=40,y=0){const e=g.spawnEnemy('pupa',1,false,{x:g.player.x+x,y:g.player.y+y});e.qaAnchor={x:e.x,y:e.y};e.hp=e.maxHp=1e6;g.rebuildGrid();return e;}
for(const entry of report){
 const base=gameFor(entry.job);assert.equal(base.basicAttack,{gunslinger:'atk_gun',taekwon:'atk_fist',ninja:'atk_dagger'}[entry.job]);assert.equal(!!base.loadout.missingWeapon,false);
 for(const id of [base.basicAttack,...entry.skills.map(s=>s.id)])for(const upgrades of [0,9]){
  const g=gameFor(entry.job);g.weapons=[];g.addWeapon(id);const w=g.weapons[0];for(let i=0;i<upgrades;i++){const card=w.rollUpgrade(g);assert.ok(card);w.applyUpgrade(card);}
  advance(g,w,1);assert.equal(w.casts,0,id+' no targets must not consume a cast');assert.equal(g.projectiles.length,0);
  const e=enemy(g),other=enemy(g,60,5);let hits=0,backHits=0;const damage=g.damageEnemy.bind(g);g.damageEnemy=(target,n,opt)=>{hits++;if(g.projectiles.some(p=>p.returning))backHits++;damage(target,n,opt)};
  if(id==='counter_kick'){
   g.hurtPlayer(1,e,true);assert.ok(e.hp<1e6&&other.hp<1e6);const once=e.hp;g.hurtPlayer(1,e,true);assert.equal(e.hp,once,'counter cooldown blocks repeat');advance(g,w,w.finalCooldown(g)+.1);g.hurtPlayer(1,e,true);assert.ok(e.hp<once);
  }else{
   advance(g,w,Math.max(12,2*w.finalCooldown(g)+2*w.finalCastTime(g)+2));assert.ok(w.casts>=2,id+' must cast again after cooldown');
   if(id==='sprint'){assert.ok(g.qaMaxSpeed>0,'sprint applies movement speed');g.time+=10;assert.equal(g.buffValue('speed'),0,'sprint buff expires');}
   else assert.ok(e.hp<1e6||other.hp<1e6,id+' must cause damage through real targeting and collisions');
  }
  if(id==='huuma')assert.ok(backHits>0,'Huuma return must hit again');
  if(id==='heel_drop')assert.ok(e.stunUntil>0||other.stunUntil>0,'Heel Drop must stun');
  combat.push({job:entry.job,id,rank:w.rank,upgrades,casts:w.casts,hits,backHits,damage:2e6-e.hp-other.hp});
 }
}
const branches=[];
for(const job of jobs)for(const branch of [0,1,2]){
 const nodes=Object.values(p.It).filter(t=>t.job===job&&t.branch===branch).sort((a,b)=>a.row-b.row),talents={};let spent=0;
 while(spent<50){const next=nodes.find(t=>shared.w(t,job,50,talents,branch));if(!next)break;talents[next.id]=(talents[next.id]??0)+1;spent++;assert.ok(shared.co(talents));}
 assert.equal(spent,Math.min(50,nodes.reduce((n,t)=>n+t.maxRank,0)),job+' branch '+branch+' must reach all nodes within the point budget');
 const {c,doc}=character(job,talents,branch);assert.ok(module.nativeTransaction(doc,{op:'secondJobsValidate',next:doc}).ok);p.Fu(doc);assert.deepEqual(p.js()[0].talents,talents);branches.push({job,branch,spent,talents});
}
// The two previously inert talents must change the actual skill behavior.
const heel=gameFor('taekwon',branches.find(b=>b.job==='taekwon'&&b.branch===1).talents,1),plainHeel=gameFor('taekwon');
for(const g of [heel,plainHeel]){g.weapons=[];g.addWeapon('heel_drop');enemy(g,185);}
assert.equal(plainHeel.weapons[0].pick(plainHeel,1).length,0);assert.equal(heel.weapons[0].pick(heel,1).length,1,'Heel reach talent must reach a previously unreachable enemy');
const ninjaTalents=branches.find(b=>b.job==='ninja'&&b.branch===0).talents;
const huuma=gameFor('ninja',ninjaTalents,0),withoutHuuma=gameFor('ninja',{...ninjaTalents,'ninja.0.huuma_pierce':0},0);assert.ok(Math.abs(huuma.skillMod('huuma').dmg-withoutHuuma.skillMod('huuma').dmg-.16)<1e-8,'Huuma talent must grant damage while keeping all-piercing');assert.equal(p.we.huuma.create().piercesAll(),true);
const solo=gameFor('ninja');solo.weapons=[];solo.addWeapon('huuma');const disc=solo.weapons[0],target=enemy(solo,100);assert.equal(disc.release(solo),true);assert.equal(solo.projectiles.length,1);const projectile=solo.projectiles[0];solo.weapons=[];
const impact=[];const realDamage=solo.damageEnemy.bind(solo);solo.damageEnemy=(e,n,opt)=>{const before=e.hp;realDamage(e,n,opt);if(e===target&&opt.src==='huuma'&&e.hp<before)impact.push({returning:projectile.returning,damage:before-e.hp});};advance(solo,disc,4);
assert.ok(impact.some(h=>!h.returning)&&impact.some(h=>h.returning),'one Huuma projectile must hit the same target outbound and returning');
const rates=module.localProbabilitySnapshot();assert.equal(rates.extendedTalentRules,1);
for(const invalid of [0,2,true,'1',null])assert.throws(()=>module.localSetProbabilities({...rates,extendedTalentRules:invalid},'run'),/bad/);
const legacyRates={...rates};delete legacyRates.extendedTalentRules;module.localSetProbabilities(legacyRates,'run');assert.equal(module.localProbabilitySnapshot().extendedTalentRules,undefined);
assert.equal(p.It['taekwon.1.heel_area'].mod.per.area,.1);assert.equal(p.It['ninja.0.huuma_pierce'].mod.per.pierce,.1);
shared.localExtendedTalentPreview();assert.equal(p.It['taekwon.1.heel_area'].mod.per.reach,.1,'leaving an old run resets town descriptions');module.localSetProbabilities(legacyRates,'run');assert.equal(p.It['taekwon.1.heel_area'].mod.per.area,.1,'resuming an old run restores old behavior');
module.localSetProbabilities(rates,'run');assert.equal(p.It['taekwon.1.heel_area'].mod.per.reach,.1);assert.equal(p.It['ninja.0.huuma_pierce'].mod.per.dmg,.08);
writeFileSync(resolve(work,'native.json'),JSON.stringify({ok:true,report,combat,branches,huumaSingleCast:impact},null,2));
console.log('PASS: 38 skill/basic attack cases, nine saved talent builds, two formerly inert talents');
process.exit(0);

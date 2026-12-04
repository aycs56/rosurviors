import './native-host.mjs';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
process.on('uncaughtException',e=>{console.error(e.message);console.error(e.stack?.split('\n').filter(s=>s.length<400).slice(1,9).join('\n'));process.exit(1)});
const work=resolve(process.env.TOWER_QA_REPORT_ROOT||'var/tower-guardian-test');mkdirSync(work,{recursive:true});
const engine=resolve(process.env.COFFEE_ENGINE_PATH||'native-engine.mjs');
let src=readFileSync(engine,'utf8').replaceAll('from"./client/build/','from"'+pathToFileURL(resolve(dirname(engine),'client/build')).href+'/');
src+='\nexport const towerQA={RI,ng,Fu,Wc,js,io,hg,zE,NE,Bc,we,It,Ps,Tu,Xn,Ae,Eh,tg,G5,Ie,ao,Ao,hu,jf,mv,ew,j1,Q5,wq,Pa,Wv};';
writeFileSync(resolve(work,'engine.mjs'),src);
const mod=await import(pathToFileURL(resolve(work,'engine.mjs'))),p=mod.towerQA;
const shared=await import(pathToFileURL(resolve(dirname(engine),'client/build/soul_linker-B1Cg7XXW.js')));
const meta=JSON.parse(readFileSync('client/assets/maps/endless/map.json','utf8'));
const map={...meta,walk:{w:meta.collision.w,h:meta.collision.h,mask:new Uint8Array(readFileSync('client/assets/maps/endless/'+meta.collision.file))},warps:meta.warps??[],fires:meta.fires??[],lights:meta.lights??[],name:'endless',ambient:null};
const sheets={},manifest=JSON.parse(readFileSync('client/assets/manifest.json','utf8'));
for(const [key,path] of Object.entries(manifest.sprites))sheets[key]=JSON.parse(readFileSync('client/assets/'+path,'utf8'));
function fixture(job){
 p.ng(1);p.Fu({});const c={...p.RI(job,false),id:'tower-'+job,name:'Tower QA',job,slot:0,level:99,jobLevel:50,starterGiven:true,
  look:{gender:'m',hair:1,hairColor:0,cloth:0},stats:{str:99,agi:99,vit:99,int:99,dex:99,luk:99},mvpsDefeated:p.Ps.map(s=>s.mvp.id),
  record:{runs:0,wins:0,totalKills:0,bestTime:0,bestLevel:0,bestKills:0,totalTime:0},endless:{reached:1,best:0,earned:0,spent:0,ups:{},skills:[]}};
 p.Fu({'characters.v1':JSON.stringify([c]),'account.v1':JSON.stringify({inventory:[],materials:{},cards:{},kafra:10000,unlocks:[]})});return p.Wc();
}
const mode=process.env.TOWER_QA_MODE||'inspect';
if(mode==='rewards'){
 const rows=[];
 for(const job of shared.c){
  p.Fu(fixture(job.id));const earned=[];
  for(let floor=1;floor<=60;floor++){
   // Original L3/JV reward order: a dye reveal takes precedence that floor.
   const dye=p.j1(floor),cosmetic=dye?undefined:p.wq(floor),saved=p.Wc();p.Fu(saved);
   if(dye){assert.ok(p.Q5().includes(dye.name));assert.equal(p.j1(floor),undefined);earned.push({floor,dye:dye.name});}
   if(cosmetic){assert.ok(p.Wv().has(cosmetic));assert.equal(p.wq(floor),undefined);earned.push({floor,cosmetic});}
  }
  const expected=Object.values(p.Pa).filter(item=>item.tower&&item.tower<=60);
  for(const item of expected)assert.ok(p.Wv().has(item.id),'Missing tower cosmetic '+item.id);
  assert.ok(p.Q5().length>0);rows.push({job:job.id,earned,cosmetics:expected.length,serialized:true});
 }
 writeFileSync(resolve(work,'rewards.json'),JSON.stringify(rows,null,2));console.log(JSON.stringify({jobs:rows.length,rewards:rows[0].earned}));process.exit(0);
}
if(mode==='selection'){
 const docs=JSON.parse(readFileSync(resolve(work,'docs.json'),'utf8')),cases=JSON.parse(readFileSync(resolve(work,'skills.json'),'utf8')),rows=[];
 for(const row of cases){const doc=docs[row.job+(row.branch===null?'':':'+row.branch)],cid='tower-'+row.job,info=mod.nativeTowerInfo(doc,cid);
  if(!info.eligible){
   const selected=row.pool.filter(id=>!row.fixed.includes(id)).slice(0,p.NE(p.Bc(info.char).rank)-row.fixed.length);
   const result=mod.nativeTransaction(doc,{op:'towerSkills',char:cid,skills:selected});assert.deepEqual(result.progress.skills,selected);
   assert.equal(mod.nativeTowerInfo(result.doc,cid).eligible,false);rows.push({job:row.job,eligible:false,selected});continue;
  }
  let count=0;for(const skill of row.pool.filter(id=>!row.fixed.includes(id))){
   const result=mod.nativeTransaction(doc,{op:'towerSkills',char:cid,skills:[skill]});assert.deepEqual(result.progress.skills,[skill]);
   const g=mod.nativeTower(result.doc,cid,123,map,1,sheets);assert.ok(g.skillLevel(skill)>0,skill+' selected and granted');for(const fixed of row.fixed)assert.ok(g.skillLevel(fixed)>0);g.destroy();count++;
  }
  const max=p.NE(p.Bc(info.char).rank),valid=row.pool.filter(id=>!row.fixed.includes(id)).slice(0,max-row.fixed.length);
  const result=mod.nativeTransaction(doc,{op:'towerSkills',char:cid,skills:valid});assert.deepEqual(result.progress.skills,valid);
  const g=mod.nativeTower(result.doc,cid,123,map,1,sheets);for(const skill of valid)assert.ok(g.skillLevel(skill)>0);g.destroy();
  for(const bad of [[...valid,valid[0]],['unknown_skill'],row.fixed.length?[row.fixed[0]]:['asura_strike','earth_spike','esma']])assert.throws(()=>mod.nativeTransaction(doc,{op:'towerSkills',char:cid,skills:bad}));
  rows.push({job:row.job,branch:row.branch,eligible:true,count,cap:max,fixed:row.fixed,selected:valid});
 }
 writeFileSync(resolve(work,'selection.json'),JSON.stringify(rows,null,2));console.log(JSON.stringify({builds:rows.length,choices:rows.reduce((n,r)=>n+(r.count??0),0)}));process.exit(0);
}
if(mode==='bosses'){
 const bosses=new Map,rows=[],failures=[];for(let floor=1;floor<=60;floor++)for(const boss of p.Tu(floor).bosses)if(!bosses.has(boss.id))bosses.set(boss.id,{...boss,floor});
 for(const boss of bosses.values())for(const fraction of [1,.5,.15]){let g;try{
  g=mod.nativeTower(fixture('sage'),'tower-sage',61204,map,boss.floor,sheets);g.endless.state='done';g.god=true;g.weapons=[];
  const e=g.endlessBoss(boss.id,0,boss.mvp,1,1);assert.ok(e);e.x=g.player.x+140;e.y=g.player.y;e.maxHp=1e9;e.hp=e.maxHp*fraction;g.rebuildGrid();
  for(let tick=0;tick<90*60;tick++)g.tick(1/60);
  assert.ok(Number.isFinite(e.x)&&Number.isFinite(e.y)&&Number.isFinite(g.hp));rows.push({id:boss.id,floor:boss.floor,fraction,ticks:g.ticks});
 }catch(e){failures.push({id:boss.id,fraction,error:e.message,stack:e.stack?.split('\n').filter(x=>x.length<350).slice(0,6)});}finally{g?.destroy();}}
 writeFileSync(resolve(work,'bosses.json'),JSON.stringify({rows,failures},null,2));console.log(JSON.stringify({cases:rows.length,failures}));assert.equal(failures.length,0);process.exit(0);
}
if(mode==='floors'){
 const docs=JSON.parse(readFileSync(resolve(work,'docs.json'),'utf8')),rows=[],failures=[];
 for(const job of shared.c){
  for(let floor=1;floor<=p.Ps.length*10;floor++){
   let g;
   try{
    g=mod.nativeTower(docs[job.id+':0'],'tower-'+job.id,61204,map,floor,sheets);g.god=true;g.endless.autoPicks=true;g.endless.lastWave=floor;
    const mobs=new Set(),bosses=new Set();let kills=0;
    for(let tick=0;tick<126*60&&g.endless.state!=='done';tick++){
     g.tick(1/60);
     // Controlled lethal damage exercises real deaths, score/quota and floor
     // transitions. No spawn, timer, RNG, render adapter or wave is replaced.
     if(tick%12===0)for(const enemy of [...g.enemies])if(!enemy.dead){mobs.add(enemy.def.id);if(enemy.def.boss)bosses.add(enemy.def.id);g.damageEnemy(enemy,1e12,{src:g.basicAttack});kills++;}
    }
    const claim=mod.nativeTowerClaim(g),expected=p.Tu(floor);
    assert.equal(g.endless.failed,null);assert.equal(claim.cleared,1);assert.equal(claim.bestWave,floor);assert.ok(claim.points>0);assert.ok(kills>0);for(const boss of expected.bosses)assert.ok(bosses.has(boss.id),'Missing boss '+boss.id);
    assert.ok(Number.isFinite(g.hp)&&Number.isFinite(g.time));
    const final=mod.nativeTowerFinish(g,docs[job.id+':0'],'tower-'+job.id);assert.equal(final.progress.best,floor);assert.equal(final.progress.earned,claim.points);
    p.Fu(final.doc);assert.equal(p.Xn(p.js()[0]).earned,claim.points);assert.equal(p.Xn(p.js()[0]).best,floor);
    const dye=p.j1(floor);if(floor===49)assert.equal(dye,undefined);if(floor===50){assert.ok(dye);const saved=p.Wc();p.Fu(saved);assert.ok(p.Q5().includes(dye.name));assert.equal(p.j1(50),undefined,'Dye is unlocked once');}
    rows.push({job:job.id,floor,ticks:g.ticks,kills,mobs:[...mobs],bosses:[...bosses],claim,saved:true,dye:dye?.name??null});
   }catch(e){failures.push({job:job.id,floor,error:e.message,stack:e.stack?.split('\n').filter(x=>x.length<350).slice(0,5)});}
   finally{g?.destroy();}
  }
  console.log(job.id+': '+rows.filter(r=>r.job===job.id).length+'/60 floors');
 }
 writeFileSync(resolve(work,'floors.json'),JSON.stringify({rows,failures,scope:'14 jobs x 60 single-floor starts, original 60Hz time, waves and bosses. QA invulnerability and lethal damage; not a balance test.'},null,2));
 console.log(JSON.stringify({cases:rows.length,failures}));assert.equal(failures.length,0);process.exit(0);
}
if(mode==='skills'){
 const docs=JSON.parse(readFileSync(resolve(work,'docs.json'),'utf8')),skillRows=JSON.parse(readFileSync(resolve(work,'skills.json'),'utf8')),rows=[],failures=[];
 for(const job of shared.c){
  const all=[...new Set(skillRows.filter(r=>r.job===job.id).flatMap(r=>[...r.pool,...r.learned,...r.fixed]))].filter(id=>p.we[id]?.create);
  for(const skill of all){let g;try{
   g=mod.nativeTower(docs[job.id+':0'],'tower-'+job.id,61204,map,1,sheets);g.endless.state='done';g.god=true;g.weapons=[];g.addWeapon(skill);
   const w=g.weapons.find(w=>w.id===skill);assert.ok(w,'Skill exists');if(p.hu(skill))g.setTowerDeity(skill);
   assert.ok([g.world3d.perspective.fov,...g.world3d.perspective.position.toArray()].every(Number.isFinite));
   const targets=[];for(const [x,y] of [[30,0],[65,25],[-50,0],[0,90],[150,0]]){const e=g.spawnEnemy('pupa',1,false,{x:g.player.x+x,y:g.player.y+y});e.hp=e.maxHp=1e10;targets.push(e);}g.rebuildGrid();
   for(let t=0;t<65*60;t++){
    if(t%120===0){g.hp=g.stats.maxHp*.15;g.god=false;g.hurtPlayer(1,targets[0],true);g.god=true;}
    g.tick(1/60);
    if(t%30===0)g.world3d.scene.traverse(node=>{const vertices=node.geometry?.getAttribute('position')?.array;if(vertices)assert.ok(vertices.every(Number.isFinite),skill+' finite rendered geometry');});
   }
   assert.ok(Number.isFinite(g.hp)&&Number.isFinite(g.time));assert.ok(!g.ended);assert.ok(w.casts>0,skill+' must actually activate');rows.push({job:job.id,skill,casts:w.casts,deity:p.hu(skill),damage:targets.reduce((v,e)=>v+1e10-e.hp,0),ticks:g.ticks});
  }catch(e){failures.push({job:job.id,skill,error:e.message,stack:e.stack?.split('\n').filter(x=>x.length<350).slice(0,6)});}finally{g?.destroy();}}
  console.log(job.id+': '+all.length+' skills');
 }
 writeFileSync(resolve(work,'combat-skills.json'),JSON.stringify({rows,failures,scope:'65 seconds per skill with real deity effects, production native adapters, stationary QA targets and invulnerability.'},null,2));console.log(JSON.stringify({cases:rows.length,failures}));assert.equal(failures.length,0);process.exit(0);
}
if(mode==='fixtures'){
 const docs={},rows=[];
 for(const job of [...shared.J,...shared.c])for(const branch of (job.rank===2?[0,1,2]:[null])){
  const doc=fixture(job.id),c=JSON.parse(doc['characters.v1'])[0];
  if(branch!==null){
   const nodes=Object.values(shared.d).filter(t=>t.job===job.id&&t.branch===branch).sort((a,b)=>a.row-b.row),ranks={};
   for(let n=0;n<50;n++){const next=nodes.find(t=>shared.w(t,job.id,50,ranks,branch));if(!next)break;ranks[next.id]=(ranks[next.id]??0)+1;assert.ok(shared.co(ranks));}
   c.talents=ranks;c.spec=branch;
   assert.ok(mod.nativeTransaction(doc,{op:'secondJobsValidate',next:{...doc,'characters.v1':JSON.stringify([c])}}).ok);
  }
  doc['characters.v1']=JSON.stringify([c]);p.Fu(doc);
  const gear=Object.values(p.Ae).find(item=>item.slot==='weapon'&&item.starter&&p.Ao(c,item));
  if(gear){const a=JSON.parse(doc['account.v1']),item={...p.Eh(gear.id,p.tg(gear.id,0)),quality:0,affixes:[],owner:c.id};a.inventory=[item];doc['account.v1']=JSON.stringify(a);p.Fu(doc);const active=p.js()[0];p.G5(active,item.uid);p.io(active);}
  const saved=p.Wc(),char=p.js()[0],l=p.hg(char);
  const pool=p.zE(p.Bc(char).id,l.learned).filter(({id})=>{const s=p.we[id];return (!s.needsShield||l.shield)&&(!s.weapons||s.weapons.includes(l.weapon?.wtype??''))}).map(x=>x.id);
  const fixed=[...new Set(l.starts.map(s=>s.skill))].filter(id=>p.we[id]?.create);
  docs[job.id+(branch===null?'':':'+branch)]=saved;rows.push({job:job.id,branch,pool,fixed,learned:l.learned,max:p.NE(p.Bc(char).rank)});
 }
 writeFileSync(resolve(work,'docs.json'),JSON.stringify(docs,null,2));writeFileSync(resolve(work,'skills.json'),JSON.stringify(rows,null,2));console.log('Legal fixtures: '+rows.length);process.exit(0);
}
if(mode==='effects'){
 const canvas=document.createElement('canvas');assert.ok(canvas instanceof HTMLCanvasElement);
 assert.ok(canvas.getContext('2d'));canvas.getContext('2d').createRadialGradient(0,0,0,0,0,1).addColorStop(0,'#fff');
 const rows=[];
 for(const name of ['bastion','yggdrasil','holy-trail']){
  const doc=fixture('sage'),g=mod.nativeTower(doc,'tower-sage',123,map,1,sheets);
  try{
   const target=g.spawnEnemy('pupa',1,false,{x:g.player.x+30,y:g.player.y});target.hp=target.maxHp=1e9;g.rebuildGrid();
   if(name==='bastion')g.raiseBastion(1,10);
   if(name==='yggdrasil')g.plantYggdrasil(10);
   if(name==='holy-trail')g.growHolyTrail({x:g.player.x,y:g.player.y,vx:20,vy:0,radius:20,damage:100,holy:1,hitOpts:{src:'holy_light'}},1/60);
   for(let i=0;i<700;i++)g.tick(1/60);
   rows.push({name,ok:true});
  }catch(e){rows.push({name,ok:false,error:e.message,stack:e.stack?.split('\n').filter(x=>x.length<400).slice(0,7)})}
 }
 writeFileSync(resolve(work,'effects.json'),JSON.stringify(rows,null,2));console.log(JSON.stringify(rows,null,2));assert.ok(rows.every(r=>r.ok),'Production native effects must not crash');process.exit(0);
}
if(mode==='inspect'){
 const rows=[];for(const job of [...shared.J,...shared.c]){const doc=fixture(job.id),c=p.js()[0],l=p.hg(c);rows.push({job:job.id,rank:p.Bc(c).rank,info:mod.nativeTowerInfo(doc,c.id),pool:p.zE(p.Bc(c).id,l.learned).map(x=>x.id),learned:l.learned,starts:l.starts});}
 writeFileSync(resolve(work,'inspect.json'),JSON.stringify({floors:p.Ps.length*10,blocks:p.Ps.map(s=>({id:s.id,mvp:s.mvp.id})),rows},null,2));
 console.log(JSON.stringify({floors:p.Ps.length*10,rows:rows.map(r=>({job:r.job,rank:r.rank,eligible:r.info.eligible,pool:r.pool}))},null,2));process.exit(0);
}
if(mode==='sage-crash'){
 const docs=JSON.parse(readFileSync(resolve(work,'docs.json'),'utf8')),doc=docs['sage:1'],c=JSON.parse(doc['characters.v1'])[0];c.endless.skills=['fire_wall','earth_spike','heavens_drive','firebolt','coldbolt'].slice(0,p.NE(p.Bc(c).rank));
 c.endless.ups={damage:100,crit:100,critDmg:100,hp:100,haste:100,cast:100,area:15,targets:3,proj:5,regen:12,guard:40};c.endless.earned=100000000;c.endless.spent=1000000;doc['characters.v1']=JSON.stringify([c]);
 const account=JSON.parse(doc['account.v1']);for(const item of account.inventory){item.quality=5;item.tier=3;item.ilvl=99;item.refine=15;}doc['account.v1']=JSON.stringify(account);
 const floors=process.env.TOWER_QA_PRESET==='floors',game=mod.nativeTower(doc,c.id,123,map,1,sheets,floors?{cards:[],deity:null}:null);game.endless.autoPicks=true;
 let failure=null;
 try{for(let i=0;i<200*60;i++)game.tick(1/60);}catch(e){failure={time:game.time,tick:game.ticks,wave:game.endless.wave.n,error:e.message,stack:e.stack?.split('\n').filter(x=>x.length<400).slice(0,8)}}
 const claim=mod.nativeTowerClaim(game),report={failure,time:game.time,claim,state:game.endless.state,failed:game.endless.failed,ended:game.ended,casts:game.weapons.map(w=>({id:w.id,casts:w.casts}))};
 writeFileSync(resolve(work,'sage-crash.json'),JSON.stringify(report,null,2));
 writeFileSync(resolve(work,floors?'floors-replay.json':'sage-replay.json'),JSON.stringify({doc,seed:123,packet:{op:'in',at:0,runs:[0,0,game.moveTicks],from:0,checks:game.checks,picks:game.endless.picks},claim,cut:game.endless.resumeTick()},null,2));
 assert.equal(failure,null,JSON.stringify(failure));assert.ok(!game.ended);assert.equal(game.endless.failed,null);assert.ok(claim.cleared>=3);console.log(JSON.stringify(report));process.exit(0);
}

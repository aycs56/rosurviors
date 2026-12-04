// Real generated pools/loadouts; test-only exports stay in this task's scratch.
import './native-host.mjs';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync,cpSync,existsSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
process.on('uncaughtException',e=>{console.error(e.message);console.error(e.stack?.split('\n').filter(s=>s.length<350).slice(1,8).join('\n'));process.exit(1)});
document.documentElement.style.removeProperty=()=>{};
const work=resolve('var/second-affix-test');mkdirSync(work,{recursive:true});
const engine=resolve(process.env.COFFEE_ENGINE_PATH??'native-engine.mjs'),build=resolve(dirname(engine),'client/build');
const testBuild=resolve(work,'build');cpSync(build,testBuild,{recursive:true});
let shared=readFileSync(resolve(build,'soul_linker-B1Cg7XXW.js'),'utf8');
shared+='\nexport const affixQA={ay,nk,Ub,Lo,rt,CP,wP,Iw,IJ};';
writeFileSync(resolve(testBuild,'soul_linker-B1Cg7XXW.js'),shared);
let source=readFileSync(engine,'utf8').replaceAll('from"./client/build/','from"'+pathToFileURL(testBuild).href+'/');
source=source.replace('constructor(){return new Proxy(this,{get:(o,k)=>k in o?o[k]:(...args)=>undefined});}', 'constructor(){this.renderer={domElement:{height:720},setClearColor(){}};this.scene={add(){},remove(){}};this.perspective={fov:60};return new Proxy(this,{get:(o,k)=>k in o?o[k]:(...args)=>undefined});}');
source+='\nexport const affixEngineQA={RI,ng,Fu,Wc,js,io,hg,G5,Eh,tg,ew,Mn,be,It,Ie,we};';
writeFileSync(resolve(work,'engine.mjs'),source);
const s=await import(pathToFileURL(resolve(testBuild,'soul_linker-B1Cg7XXW.js'))),mod=await import(pathToFileURL(resolve(work,'engine.mjs'))),p=mod.affixEngineQA,q=s.affixQA;
const mode=process.env.QA_AFFIX_MODE??'rules',items=Object.values(q.Lo),first=s.J,second=s.c;
const baseline=resolve(work,'baseline.json'),report={};
function seeded(seed){let state=seed;return()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};}
function sequence(jobs){const hash=createHash('sha256'),random=Math.random;Math.random=seeded(61204);try{for(const job of jobs)for(const item of items)for(const tier of [1,2,3])for(const quality of [0,1,2,3,4,5])hash.update(JSON.stringify(s.cu(quality,tier,item.id,job)));}finally{Math.random=random;}return hash.digest('hex');}
const current=mod.localProbabilitySnapshot(),legacy={...current};delete legacy.secondAffixRules;
if(mode==='baseline'){writeFileSync(baseline,JSON.stringify({all:sequence([undefined,...first.map(j=>j.id),...second.map(j=>j.id)]),first:sequence(first.map(j=>j.id))},null,2));console.log('Saved original seeded affix baseline');process.exit(0);}
if(mode==='rules'){
 // These fail on the old T4-only pool, before any implementation is applied.
 assert.ok(q.ay(2301,'knight',1).includes('bowling_bash'),'T1 knight gear must roll Bowling Bash');
 assert.ok(s.localMailAffixSlots(2301,4).at(-1).options.some(o=>o.id==='skill:esma'),'Mail must offer compatible second-job skills');
 assert.equal(current.secondAffixRules,1);
 for(const value of [0,2,true,'1',null])assert.throws(()=>mod.localSetProbabilities({...current,secondAffixRules:value},'run'),/bad/);
 const old=JSON.parse(readFileSync(existsSync(baseline)?baseline:'docs/ai-team/evidence/second-affixes/baseline.json','utf8'));
 assert.equal(sequence(first.map(j=>j.id)),old.first,'Every first-job item/tier/quality roll must remain byte-identical');
 mod.localSetProbabilities(legacy,'run');assert.equal(sequence([undefined,...first.map(j=>j.id),...second.map(j=>j.id)]),old.all,'Old run RNG and pools must remain byte-identical');
 assert.ok(s.localMailAffixSlots(2301,4).at(-1).options.some(o=>o.id==='skill:esma'),'Mail choices must not inherit an old active run');
 mod.localSetProbabilities(current,'run');
 const rows=[];let combinations=0;
 for(const job of second){const inherited=s.bH(job.base),own=s.bH(job.id).filter(id=>!inherited.includes(id));for(const tier of [1,2,3]){
   const armor=q.ay(2301,job.id,tier);assert.deepEqual(new Set(armor),new Set([...inherited,...own]));
   for(const item of items){const pool=q.ay(item.id,job.id,tier);assert.equal(new Set(pool).size,pool.length);for(const id of pool){const skill=q.rt[id],weapons=skill.weapons??q.Iw[id];assert.notEqual(skill.type,'buff');assert.notEqual(skill.type,'control');if(item.slot==='weapon'){if(weapons)assert.ok(weapons.includes(item.wtype),`${item.id}/${id} weapon restriction`);if(q.wP(item))assert.ok(!skill.needsShield,`${item.id}/${id} shield restriction`);}}combinations++;}
 }rows.push({job:job.id,own,inherited});}
 // Exercise the real equipment roll entry point, not only its candidate lists.
 const rolled=[];const random=Math.random;Math.random=seeded(61204);
 try{for(const row of rows)for(const tier of [1,2,3])for(const quality of [4,5]){
   const found=new Set();for(let i=0;i<600;i++)for(const a of s.cu(quality,tier,2306,row.job))if(a.stat==='skill')found.add(a.skill);
   for(const id of row.own)assert.ok(found.has(id),`${row.job}/T${tier}/Q${quality} must generate ${id}`);
   rolled.push({job:row.job,tier,quality,skills:[...found]});
 }}finally{Math.random=random;}
 let mail=0;
 for(const item of items)for(const quality of [0,1,2,3,4,5]){const slots=s.localMailAffixSlots(item.id,quality);assert.equal(slots.length,[0,1,2,4,5,5][quality]);if(quality<4)continue;for(const option of slots.at(-1).options.filter(o=>o.id.startsWith('skill:'))){const choices=slots.map(()=>null);choices[choices.length-1]=option.id;const affix=s.localMailAffixes(item.id,quality,choices).at(-1);assert.equal(affix.skill,option.id.slice(6));assert.ok(affix.value>=.1&&affix.value<=.2);mail++;}}
 assert.throws(()=>s.localMailAffixes(1104,4,['str','agi','crit','hp','skill:pierce']),/bad/,'Swords cannot roll spear-only Pierce');
 report.rules={ok:true,combinations,mail,rows,rolled,legacyHash:old.all,firstJobHash:old.first};
 writeFileSync(resolve(work,'rules.json'),JSON.stringify(report.rules,null,2));console.log(JSON.stringify({ok:true,combinations,mail,jobs:rows.length,skills:rows.reduce((n,r)=>n+r.own.length,0)}));process.exit(0);
}
if(mode==='rewards'){
 const docs=JSON.parse(readFileSync(resolve(work,'docs.json'),'utf8')),rows=[];
 const random=Math.random;Math.random=seeded(61204);
 try{for(const job of second)for(const tier of [1,2,3])for(const quality of [4,5]){
   const own=s.bH(job.id).filter(id=>!s.bH(job.base).includes(id));
   const doc=docs[job.id],c=JSON.parse(doc['characters.v1'])[0];
   const result=mod.nativeTransaction(doc,{op:'groupGrant'},{id:'affix-reward-qa',character_id:c.id,probabilities:current,
     group_award:Array.from({length:600},()=>({kind:'gear',ref:2306,tier,quality,ilvl:1}))});
   const found=new Set(result.granted.gear.flatMap(g=>g.affixes.filter(a=>a.stat==='skill').map(a=>a.skill)));
   for(const id of own)assert.ok(found.has(id),`${job.id}/T${tier}/Q${quality} server reward ${id}`);
   const saved=JSON.parse(result.doc['account.v1']).inventory;for(const gear of result.granted.gear)assert.ok(saved.some(g=>g.uid===gear.uid));
   rows.push({job:job.id,tier,quality,rewards:result.granted.gear.length,ownSkills:own.length,saved:true});
 }}finally{Math.random=random;}
 writeFileSync(resolve(work,'rewards.json'),JSON.stringify({ok:true,rows},null,2));console.log(JSON.stringify({ok:true,serverRewardCases:rows.length}));process.exit(0);
}
if(mode==='combat'){
 p.Mn.from=()=>p.Mn.EMPTY;
 const meta=JSON.parse(readFileSync('client/assets/maps/endless/map.json','utf8'));
 const map={...meta,walk:{w:meta.collision.w,h:meta.collision.h,mask:new Uint8Array(readFileSync('client/assets/maps/endless/'+meta.collision.file))},warps:[],fires:[],lights:[],name:'endless',ambient:null};
 const docs={},cases=[],failures=[];
 function document(job,skill,value=0,refine=0){
   p.ng(1);p.Fu({});const weapon=items.find(item=>item.slot==='weapon'&&!item.starter&&(q.CP(item)??[]).includes(job)&&q.ay(item.id,job,1).includes(skill));assert.ok(weapon,job+'/'+skill+' compatible weapon');
   const c={...p.RI(job,false),id:'affix-'+job,name:'QA '+job,job,slot:0,level:99,jobLevel:50,look:{gender:'m',hair:1,hairColor:0,cloth:0},record:{runs:0,wins:0,totalKills:0,bestTime:0,bestLevel:0,bestKills:0,totalTime:0},starterGiven:true};
   const gear={...p.Eh(weapon.id,p.tg(weapon.id,4)),quality:4,tier:1,ilvl:1,refine:0,affixes:[]};
   const armor={...p.Eh(2301,p.tg(2301,4)),quality:4,tier:1,ilvl:1,refine,affixes:value?[{stat:'skill',skill,value}]:[]};
   p.Fu({'characters.v1':JSON.stringify([c]),'account.v1':JSON.stringify({inventory:[gear,armor],cards:{},materials:{},kafra:0,unlocks:[]})});const active=p.js()[0];p.G5(active,gear.uid);p.G5(active,armor.uid);p.io(active);return p.Wc();
 }
 function run(job,skill,value,upgrades,refine=0){
   const doc=document(job,skill,value,refine),g=mod.nativeTower(doc,'affix-'+job,12345,map);g.endless.state='done';g.weapons=[];
   const decal=()=>({dispose(){},setTint(){},setColor(){},position:{set(){}},scale:{set(){}}});g.groundSprite=decal;g.zoneDecal=decal;g.atmosphere=null;g.player.view.addChild(new p.be);const addFx=g.addFx.bind(g);g.addFx=fx=>{if(fx)addFx(fx)};
   g.addWeapon(skill);const w=g.weapons[0];for(let i=0;i<upgrades;i++){const upgrade=w.rollUpgrade(g);assert.ok(upgrade);w.applyUpgrade(upgrade);}
   const enemies=[];for(const [x,y] of [[35,0],[75,10],[130,0],[-35,0],[0,35],[230,0]]){const e=g.spawnEnemy('pupa',1,false,{x:g.player.x+x,y:g.player.y+y});e.hp=e.maxHp=1e9;e.qaAnchor={x:e.x,y:e.y};enemies.push(e);}g.rebuildGrid();
   const hits=[];const damage=g.damageEnemy.bind(g);g.damageEnemy=(e,n,opt)=>{hits.push({raw:n,src:opt?.src});return damage(e,n,opt)};
   if(skill==='venom_dust'){const status=g.applyStatus.bind(g);g.applyStatus=(e,opt)=>{if(opt.src===skill&&opt.poison>0)hits.push({raw:opt.poison*opt.power,src:skill});return status(e,opt)};}
   p.ew(81204);const seconds=Math.max(25,3*w.finalCooldown(g)+2*w.finalCastTime(g)+5);
   for(let tick=0;tick<Math.ceil(seconds*60);tick++){
     for(const e of enemies){e.x=e.qaAnchor.x;e.y=e.qaAnchor.y;}
     if(skill==='auto_counter'&&tick%120===0)g.hurtPlayer(1,enemies[0],true);
     g.tick(1/60);
   }
   const row={job,skill,upgrades,upgradeDamage:w.up.dmg,refine,value,seconds,casts:w.casts,hits:hits.length,first: hits[0],raw:hits.reduce((n,h)=>n+h.raw,0),damage:enemies.reduce((n,e)=>n+1e9-e.hp,0),mod:g.skillMod(skill).dmg,other:g.skillMod(s.bH(job).find(id=>id!==skill)).dmg,finite:Number.isFinite(g.hp)&&Number.isFinite(g.time),ended:g.ended};
   g.destroy();return {row,doc};
 }
 for(const job of second){const own=s.bH(job.id).filter(id=>!s.bH(job.base).includes(id));for(const skill of own)for(const upgrades of [0,9]){
   try{const base=run(job.id,skill,0,upgrades),bonus=run(job.id,skill,.2,upgrades);const a=base.row,b=bonus.row;const row={job:job.id,skill,upgrades,base:a,bonus:b,ratio:b.raw/a.raw};cases.push(row);if(!docs[job.id])docs[job.id]=bonus.doc;
     const expected=1+.2/(1+a.upgradeDamage); // Affixes add to existing skill upgrade damage.
     assert.ok(a.hits>0&&b.hits>0,skill+' must actually hit');assert.ok(a.damage>0&&b.damage>a.damage,skill+' real HP damage increases');assert.equal(a.hits,b.hits,skill+' equal hit counts');assert.ok(Math.abs(row.ratio-expected)<1e-8,skill+' raw damage ratio '+row.ratio);assert.equal(b.other,0,skill+' unrelated skill unchanged');assert.ok(a.finite&&b.finite&&!a.ended&&!b.ended,skill+' continuous simulation');
   }catch(error){failures.push({job:job.id,skill,upgrades,error:error.message});}
 }}
 writeFileSync(resolve(work,'combat.json'),JSON.stringify({ok:failures.length===0,cases,failures,scope:'Real hit callbacks, HP changes and repeated 60Hz ticks; stationary QA targets and rendering adapters, no damage mocks.'},null,2));
 writeFileSync(resolve(work,'docs.json'),JSON.stringify(docs,null,2));
 console.log(JSON.stringify({cases:cases.length,failures},null,2));assert.equal(failures.length,0);process.exit(0);
}

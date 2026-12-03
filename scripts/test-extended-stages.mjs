// Run the actual stage simulation with isolated rendering adapters and QA actors.
import './native-host.mjs';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
process.on('uncaughtException',e=>{console.error(e.message);console.error(e.stack?.split('\n').filter(s=>s.length<350).slice(1,8).join('\n'));process.exit(1)});
const work=resolve('var/extended-stage-test');mkdirSync(work,{recursive:true});
const engine=resolve(process.env.COFFEE_ENGINE_PATH||'native-engine.mjs'),build=resolve(dirname(engine),'client/build');
let source=readFileSync(engine,'utf8').replaceAll('from"./client/build/','from"'+pathToFileURL(build).href+'/');
source=source.replace('constructor(){return new Proxy(this,{get:(o,k)=>k in o?o[k]:(...args)=>undefined});}', 'constructor(){this.renderer={domElement:{height:720},setClearColor(){}};this.scene={add(){},remove(){}};this.perspective={fov:60};return new Proxy(this,{get:(o,k)=>k in o?o[k]:(...args)=>undefined});}');
let factory=readFileSync('scripts/native-simulation-api.js','utf8');factory=factory.slice(factory.indexOf('export function nativeTower('),factory.indexOf('export function nativeTowerClaim('));
factory=factory.replace('nativeTower(doc,cid,seed,map,wave=1,sheets={})','qaStage(doc,cid,seed,map,stage,sheets={})').replace("re.maps.set('endless',map)","re.maps.set(St[stage].map,map)");
factory=factory.replace('const events=new Proxy({},{get:()=>()=>{}});','const events=new Proxy({},{get:(target,key)=>target[key]??(()=>{})});');
factory=factory.replace('const game=e9(app,{},events,{char,seed,wave},events);','ew(seed);const game=new Is(app,Bc(char),{},hg(char),events,stage);game.charExp=new Pw(char,{jobCap:St[stage].jobCap,jobExp:St[stage].jobExp,count:1});game.look={look:char.look,equip:Qs(char),promotion:char.promotion};game.recomputeStats();');
source+='\n'+factory+'\nexport const stageQA={RI,ng,Fu,Wc,js,io,Ie,It,St,We,An,Bc,hg,Is,Mn,Au,q3,Ac,be,Eh,tg,Or,wh,G5,Km,ul,qw,Ew,we,qc,ig};';writeFileSync(resolve(work,'engine.mjs'),source);
const mod=await import(pathToFileURL(resolve(work,'engine.mjs'))),p=mod.stageQA;
if(process.env.QA_STAGE_INSPECT){console.log(JSON.stringify({methods:Object.getOwnPropertyNames(p.Is.prototype).filter(k=>/pick|cho|level|win|boss|story|rar|gate/i.test(k)),stages:Object.fromEntries(Object.entries(p.St).map(([k,s])=>[k,{map:s.map,story:s.story,runLength:s.runLength}]))}));process.exit(0)}
p.Mn.from=()=>p.Mn.EMPTY;
function character(job){p.ng(1);p.Fu({});const c={...p.RI(job,false),id:'stages-'+job,name:'QA '+job,job,slot:0,look:{gender:'m',hair:1,hairColor:0,cloth:0},record:{runs:0,wins:0,totalKills:0,bestTime:0,bestLevel:0,bestKills:0,totalTime:0}};p.Fu({'characters.v1':JSON.stringify([c]),'account.v1':JSON.stringify({inventory:[],cards:{},materials:{},kafra:0,unlocks:[]})});p.io(p.js()[0]);return p.Wc();}
function mapFor(stage){const name=p.St[stage].map,dir=resolve('client/assets/maps',name),meta=JSON.parse(readFileSync(resolve(dir,'map.json'),'utf8'));return {...meta,walk:{w:meta.collision.w,h:meta.collision.h,mask:new Uint8Array(readFileSync(resolve(dir,meta.collision.file)))},warps:meta.warps??[],fires:meta.fires??[],lights:meta.lights??[],name,ambient:null};}
const shared=await import(pathToFileURL(resolve(build,'soul_linker-B1Cg7XXW.js')));
const jobs=['gunslinger','taekwon','ninja','star_gladiator','soul_linker'],starters=Object.fromEntries(jobs.slice(0,3).map(j=>[j,character(j)])),docs={};
const fixturePath=existsSync(resolve(work,'docs.json'))?resolve(work,'docs.json'):resolve('docs/ai-team/evidence/extended-stages/fixtures.json'),savedDocs=existsSync(fixturePath)?JSON.parse(readFileSync(fixturePath,'utf8')):{};
for(const job of jobs){
 docs[job]=savedDocs[job];if(docs[job]){const chars=JSON.parse(docs[job]['characters.v1']);docs[job]['characters.v1']=JSON.stringify(chars.filter(c=>c.id==='stages-'+job));if(JSON.parse(docs[job]['characters.v1']).length)continue;}
 if(['star_gladiator','soul_linker'].includes(job)){const base=structuredClone(docs.taekwon),chars=JSON.parse(base['characters.v1']);chars[0].id='stages-'+job;base['characters.v1']=JSON.stringify(chars);const account=JSON.parse(base['account.v1']);for(const item of account.inventory)if(item.owner==='stages-taekwon')item.owner=chars[0].id;base['account.v1']=JSON.stringify(account);p.Fu(base);let c=p.js()[0];assert.ok(p.Ew(c,job));p.qw(c,{stage:'prt_castle',win:true,time:90,level:1,kills:1,bossKills:1,mvps:['high_orc'],killsBy:{high_orc:1},baseExp:0,jobExp:0,loot:[],cards:[],eggs:[]});p.io(c);assert.equal(c.job,job);assert.equal(c.jobLevel,1);const next=p.Wc();assert.ok(mod.nativeTransaction(base,{op:'secondJobsValidate',next,castle:true,growth:true}).ok);p.Fu(next);c=p.js()[0];c.jobLevel=50;if(job==='soul_linker'){c.stats.int=50;const gear={...p.Eh(1604,p.tg(1604,4)),quality:4,refine:10,tier:3,ilvl:99,affixes:p.wh(4,3,1604,job)};c.inventory.push(gear);p.G5(c,gear.uid);}p.io(c);docs[job]=p.Wc();continue;}
 p.Fu(starters[job]);const c=p.js()[0];c.level=99;c.jobLevel=50;c.stats[job==='gunslinger'?'dex':job==='ninja'?'int':'str']=50;c.stats.agi=30;
 const ids=[{gunslinger:13151,taekwon:1806,ninja:13006}[job],2306,2502,2402,2235,5087,5088];
 for(const id of ids){const gear={...p.Eh(id,p.tg(id,4)),quality:4,refine:10,tier:3,ilvl:99,affixes:p.wh(4,3,id,job)};c.inventory.push(gear);p.G5(c,gear.uid);}
 p.io(c);docs[job]=p.Wc();console.log(JSON.stringify({fixture:job,gs:p.ul(c),equipped:Object.keys(c.equipped),quality:4}));assert.ok(p.ul(c)>=340,'QA fixture meets final-stage GS');
}
writeFileSync(resolve(work,'docs.json'),JSON.stringify(docs));
const ordinary=Object.keys(p.St).filter(id=>id!=='endless'&&!p.St[id].story),cases=[];
for(const job of jobs)for(const stage of ordinary)cases.push({job,stage,rare:false,t3:false});
for(const job of jobs){cases.push({job,stage:'louyang',rare:true,t3:false});cases.push({job,stage:'geffen',rare:false,t3:true});}
const selected=cases.filter(c=>(!process.env.QA_STAGE||c.stage===process.env.QA_STAGE)&&(!process.env.QA_JOB||c.job===process.env.QA_JOB));
const report=[];
for(const {job,stage,rare,t3} of selected){
 const resultPath=resolve(work,`${job}-${stage}${rare?'-rare':''}${t3?'-t3':''}.json`);
 if(process.env.QA_STAGE_RESUME==='1'&&existsSync(resultPath)){const saved=JSON.parse(readFileSync(resultPath,'utf8'));if(saved.won&&saved.next&&JSON.parse(docs[job]['account.v1']).inventory.every(g=>JSON.parse(saved.next['account.v1']).inventory.some(v=>v.uid===g.uid))){saved.before??=docs[job];report.push(saved);console.log(JSON.stringify({job,stage,rare,t3,resumedAcceptedCase:true}));continue;}}
 p.Fu(docs[job]);const actor=p.js()[0];
 if(job==='taekwon'){const nodes=Object.values(p.It).filter(t=>t.job===job&&(t.branch===0||['taekwon.1.heel_dmg','taekwon.1.fist'].includes(t.id))).sort((a,b)=>a.branch-b.branch||a.row-b.row);for(let n=0;n<50;n++){const node=nodes.find(t=>shared.w(t,job,50,actor.talents));if(!node)break;actor.talents[node.id]=(actor.talents[node.id]??0)+1;}p.io(actor);}
 if(job==='ninja'){const nodes=Object.values(p.It).filter(t=>t.job===job).sort((a,b)=>(a.branch===1?0:a.branch+1)-(b.branch===1?0:b.branch+1)||a.row-b.row);for(let n=0;n<50;n++){const node=nodes.find(t=>shared.w(t,job,50,actor.talents));if(!node)break;actor.talents[node.id]=(actor.talents[node.id]??0)+1;}p.io(actor);}
 if(['star_gladiator','soul_linker'].includes(job)){actor.spec=0;const nodes=Object.values(p.It).filter(t=>t.job===job&&t.branch===0&&!/s[12]a/.test(t.id)).sort((a,b)=>b.row-a.row);for(let n=0;n<50;n++){const node=nodes.find(t=>shared.w(t,job,50,actor.talents,0));if(!node)break;actor.talents[node.id]=(actor.talents[node.id]??0)+1;}assert.ok(shared.co(actor.talents));p.io(actor);}
 const before=p.Wc(),g=mod.qaStage(before,'stages-'+job,12345,mapFor(stage),stage),decals=[],decal=()=>({dispose(){this.disposed=true},setTint(...rgb){if(rgb.join(',')==='0.6,0.2,0.8')decals.push(this)},setColor(){},position:{set(){}},scale:{set(){}}});g.groundSprite=decal;g.zoneDecal=decal;g.atmosphere=null;g.gloom=null;g.hall=null;g.player.view.addChild(new p.be);
 g.world3d.scene={add(){},remove(){}};g.world3d.renderer={domElement:{height:720}};g.world3d.perspective={fov:60};
 const addFx=g.addFx.bind(g);g.addFx=fx=>{if(fx)addFx(fx)}; // Missing decorative sprite in Node only; keep every real FX callback.
 const monster=mod.preservedRules.monsters,definition=p.St[stage],bossList=[...definition.bosses,...definition.rare?[definition.rare]:[]];
 g.serverDrops=true;g.dropCap={mob:4,card:4,boss:Object.fromEntries(bossList.map(b=>[monster[b.id].group??b.id,Math.max(1,monster[b.id].lootRolls??1)]))};
 g.setDifficulty({...p.An,...t3?{bossUp:1,revenge:1,totem:1,caster:1}:{}});g.rareAsk=async()=>rare;
 assert.ok(!g.loadout.missingWeapon);const hp=g.hp;g.hurtPlayer(1,undefined,true);assert.ok(g.hp<hp,'normal hurt path must reduce HP before protection');g.god=true;
 let choices=null,chest=null,won=null,damage=0;const spawned=new Set,spawn=g.spawnEnemy.bind(g),hit=g.damageEnemy.bind(g);
 g.spawnEnemy=(id,...args)=>{spawned.add(id);return spawn(id,...args)};g.damageEnemy=(e,n,opt)=>{const before=e.hp;const result=hit(e,n,opt);damage+=Math.max(0,before-e.hp);return result};
 g.events.onLevelUp=options=>choices=options;g.events.onChest=options=>chest=options;g.events.onSkillDeity=options=>g.chooseSkillDeity(options[0]);g.events.onDrop=()=>{g.state='playing'};g.events.onGameOver=win=>won=win;
 let frames=0,gateCrossed=false;const maxFrames=60*Number(process.env.QA_SECONDS||9800),start=performance.now();
 while(frames<maxFrames&&won===null){
  for(let k=0;k<600&&frames<maxFrames&&won===null;k++,frames++){
   const seal=rare?decals.find(d=>!d.disposed&&Number.isFinite(d.x)):null;
   if(seal){[g.player.x,g.player.y]=g.walk?.nearestWalkable(seal.x,seal.y)??[seal.x,seal.y];}
   else if(frames%60===0){const live=g.enemies.filter(e=>!e.dead&&!e.removed),supports=live.filter(e=>['kobold_banner','argiope_egg'].includes(e.def.id)),targets=supports.length?supports:live.filter(e=>e.def.boss),target=targets.sort((a,b)=>Math.hypot(a.x-g.player.x,a.y-g.player.y)-Math.hypot(b.x-g.player.x,b.y-g.player.y))[0];if(target){const point=g.walk?.nearestWalkable(target.x+45,target.y)??[target.x+45,target.y];[g.player.x,g.player.y]=point;}}
   g.tick(1/60);if(choices){const options=choices;choices=null;const priority={taekwon:['tornado_kick','heel_drop','roundhouse'],ninja:['flaming_petals','lightning_strike','huuma'],star_gladiator:['warmth_sun','solar_burst','heel_drop','tornado_kick'],soul_linker:['esma','estin','heel_drop','tornado_kick']}[job]??[];const score=c=>priority.includes(c.id)?30-priority.indexOf(c.id):['counter_kick','sprint','kaizel','kaahi','kaupe','union'].includes(c.id)?-10:0;g.choose([...options].sort((a,b)=>score(b)-score(a))[0]);}if(chest){const options=chest;chest=null;g.chooseChest(options[0]);}
   if(g.gate?.open&&!g.gate.crossed){const portal=g.map.warps[g.gate.down];g.player.x=(portal.from[0]+.5)*16;g.player.y=(portal.from[1]+.5)*16;g.keys.add('s');gateCrossed=true;}else g.keys.clear();
  }
  await Promise.resolve();
 }
 const result={job,stage,rare,t3,before,won,state:g.state,time:g.time,frames,kills:g.kills,bossKills:g.bossKills,mvps:g.mvpsKilled,damage,level:g.level,spawned:[...spawned],weapons:g.weapons.map(w=>({id:w.id,casts:w.casts})),drops:g.dropsOut(),disc:g.lootDisc(),killsBy:Object.fromEntries(g.killsBy),gateCrossed:gateCrossed&&g.gate.crossed,remainingBosses:g.bosses.filter(e=>!e.dead).map(e=>({id:e.def.id,hp:e.hp,maxHp:e.maxHp})),wallSeconds:(performance.now()-start)/1000};
 if(won){p.qw(p.js()[0],{stage,win:true,time:g.time,level:g.level,kills:g.kills,bossKills:g.bossKills,mvps:g.mvpsKilled,killsBy:result.killsBy,baseExp:g.charExp.base,jobExp:g.charExp.job,loot:[],cards:[],eggs:[]});result.next=p.Wc();assert.ok(JSON.parse(result.next['characters.v1'])[0].stagesCleared.includes(stage));}
 writeFileSync(resultPath,JSON.stringify(result,null,2));g.destroy();
 assert.equal(won,true,`${job}/${stage} must reach real victory: `+JSON.stringify({state:result.state,time:result.time,kills:result.kills,mvps:result.mvps}));assert.ok(damage>0&&result.kills>0);for(const boss of definition.bosses)assert.ok(spawned.has(boss.id),`${stage}: boss ${boss.id} must spawn`);if(rare)assert.ok(result.killsBy[definition.rare.id]>0,'rare boss must really die');
 report.push(result);console.log(JSON.stringify({job,stage,rare,t3,win:won,kills:result.kills,seconds:result.time,wallSeconds:result.wallSeconds}));
}
writeFileSync(resolve(work,'native.json'),JSON.stringify({ok:true,report,scope:'every tick at 1/60s through real victory; QA advanced gear, automatic choices, target/gate positioning and explicit god survival protection after normal hurt check; not balance, navigation or natural-player survival'},null,2));process.exit(0);

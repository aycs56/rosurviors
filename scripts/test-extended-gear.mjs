// Source coverage and real authoritative loot/party rules; no production account.
import './native-host.mjs';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
process.on('uncaughtException',e=>{console.error(e.message);console.error(e.stack?.split('\n').filter(s=>s.length<350).slice(1,6).join('\n'));process.exit(1)});
const work=resolve('var/extended-gear-test');mkdirSync(work,{recursive:true});
const engine=resolve(process.env.COFFEE_ENGINE_PATH||'native-engine.mjs'),build=resolve(dirname(engine),'client/build');
const source=readFileSync(engine,'utf8').replaceAll('from"./client/build/','from"'+pathToFileURL(build).href+'/');
writeFileSync(resolve(work,'engine.mjs'),source+'\nexport const gearQA={RI,ng,Fu,Wc,js,io,sy,Ao,Ae,Eh,tg,TE,Mh,xn,Or,ge,Mn,G5,Qs,Pa,rr};\n');
const mod=await import(pathToFileURL(resolve(work,'engine.mjs'))),p=mod.gearQA,r=mod.preservedRules;
const jobs=['gunslinger','taekwon','ninja'];
const additions=[['rocker',1801,80],['greatest_general',13301,30],['horong',13303,5],['petite',13001,5],['kobold_leader',13006,2],['goblin_steam',13156,5],['goblin_king_t',13160,2]];
for(const [mob,id,rate] of additions)assert.ok(r.drops[mob]?.some(d=>d.id===id&&d.rate===rate),`missing source: ${id} <- ${mob}`);
const staticRules=JSON.parse(readFileSync(resolve(dirname(engine),'client/rules.json'),'utf8'));assert.deepEqual(r.drops,staticRules.drops,'browser/native/static rules must agree');
assert.deepEqual(JSON.parse(JSON.stringify(r.items)),staticRules.items,'adding sources must not change item stats');
const defaults=JSON.parse(readFileSync('probability-defaults.json','utf8')).values,rates={version:0,values:defaults,targetCardCap:15,extendedTalentRules:1};
mod.localSetProbabilities(rates,'run');
function character(job){p.ng(1);p.Fu({});const c={...p.RI(job,false),id:'gear-'+job,name:'QA',job,slot:0,look:{gender:'m',hair:1,hairColor:0,cloth:0},record:{runs:0,wins:0,totalKills:0,bestTime:0,bestLevel:0,bestKills:0,totalTime:0}};p.Fu({'characters.v1':JSON.stringify([c]),'account.v1':JSON.stringify({inventory:[],cards:{},materials:{},kafra:0,unlocks:[]})});p.io(p.js()[0]);return p.Wc();}
const docs=Object.fromEntries(jobs.map(job=>[job,character(job)]));
const items=Object.values(r.items).filter(i=>i.jobs?.some(j=>jobs.includes(j))),exclusive=items.filter(i=>i.jobs.every(j=>jobs.includes(j)));
const stages=Object.entries(r.stages).map(([stage,s])=>({stage,mode:s.story?'story':stage==='endless'?'tower':s.season?'season':'normal',mobs:[...new Set([...s.waves.flatMap(w=>w.pool),...s.bosses.map(v=>v.id),...s.rare?[s.rare.id]:[]])]}));
const matrix=[];for(const item of items){const sources=[];for(const s of stages)if(['normal','season'].includes(s.mode))for(const mob of s.mobs)if(r.drops[mob]?.some(d=>d.id===item.id))sources.push({stage:s.stage,mob,rate:r.drops[mob].find(d=>d.id===item.id).rate});matrix.push({id:item.id,jobs:item.jobs,exclusive:exclusive.includes(item),sources,story:jobs.filter(j=>p.TE[j]?.includes(item.id)),starter:!!item.starter,season:item.season??null});}
assert.equal(exclusive.length,15);for(const item of matrix.filter(i=>i.exclusive))assert.ok(item.sources.length||item.story.length||item.starter,`unobtainable exclusive ${item.id}`);
function randomAt(value,fn){const old=Math.random;Math.random=()=>value;try{return fn()}finally{Math.random=old}}
const cases=[];
for(const item of matrix)for(const entry of item.sources){
 const {stage,mob}=entry,monster=r.monsters[mob],pool=r.drops[mob],weights=pool.map(d=>p.sy(d.id,d.rate,!!monster.boss)),index=pool.findIndex(d=>d.id===item.id),total=weights.reduce((a,b)=>a+b,0),roll=(weights.slice(0,index).reduce((a,b)=>a+b,0)+weights[index]/2)/total;
 assert.ok(weights[index]>0);const cap={mob:100,card:100,boss:{[monster.group??mob]:Math.max(1,monster.lootRolls??1)}};
 const body={op:'loot',kills:{[mob]:1},dr:{[mob]:[1,0]},disc:0},rows=jobs.map((job,i)=>({id:'qa-'+i,stage,character_id:'gear-'+job,request:{mult:1,t3:15},cap,reward_state:{profile:{character:JSON.parse(docs[job]['characters.v1'])[0],pets:{pets:{}}},checkpoint:{...body,dr:i?{}:body.dr,et:{}}}}));
 for(const job of jobs){const result=randomAt(roll,()=>mod.nativeTransaction(docs[job],body,{...rows[jobs.indexOf(job)],probabilities:rates}));assert.equal(result.granted.gear.length,1);assert.equal(result.granted.gear[0].itemId,item.id);assert.ok(JSON.parse(result.doc['account.v1']).inventory.some(g=>g.uid===result.granted.gear[0].uid));}
 const shared=randomAt(roll,()=>mod.nativeTransaction(docs.gunslinger,{op:'groupPool'},{group_pool:true,group_runs:rows,probabilities:rates})).pool.filter(g=>g.kind==='gear');assert.equal(shared.length,1);assert.equal(shared[0].ref,item.id);const expected=jobs.flatMap((j,i)=>item.jobs.includes(j)?[i]:[]);assert.deepEqual(shared[0].need,expected);assert.deepEqual(shared[0].eligible,[0,1,2]);
 for(const i of expected){const job=jobs[i],result=mod.nativeTransaction(docs[job],{op:'groupGrant'},{...rows[i],group_award:shared,probabilities:rates});assert.equal(result.granted.gear[0].itemId,item.id);assert.ok(p.Ao(rows[i].reward_state.profile.character,r.items[item.id]));assert.ok(JSON.parse(result.doc['account.v1']).inventory.some(g=>g.itemId===item.id));p.Fu(result.doc);const char=p.js()[0],gear=result.granted.gear[0];p.G5(char,gear.uid);assert.ok(Object.values(char.equipped).includes(gear.uid));p.io(char);p.Fu(p.Wc());assert.ok(Object.values(p.js()[0].equipped).includes(gear.uid));if(r.items[item.id].wtype){assert.equal(p.Pa[item.id].wtype,r.items[item.id].wtype);assert.ok(p.Pa[item.id].drop.includes(mob));assert.equal(p.Qs(p.js()[0]).weapon,item.id);}}
 cases.push({...entry,id:item.id,weight:weights[index],conditionalChance:weights[index]/total,roll,need:expected.map(i=>jobs[i])});
}
const storyFixtures=[];for(const job of jobs){const before=docs[job],c=JSON.parse(before['characters.v1'])[0],id=p.TE[job][0],gear={...p.Eh(id,p.tg(id,p.Or)),quality:p.Or,ilvl:p.Mh('sunken_story'),tier:p.xn('sunken_story')};c.storyWeapon=true;c.storyWeaponIds=[id];c.stagesCleared=['sunken_story'];const account=JSON.parse(before['account.v1']);const next={...before,'characters.v1':JSON.stringify([c]),'account.v1':JSON.stringify({...account,inventory:[...account.inventory,gear]})};const reward=mod.nativeTransaction(before,{op:'storyRewardSave',next},{id:'story',stage:'sunken_story',character_id:c.id,probabilities:rates});assert.equal(reward.reward.itemId,id);storyFixtures.push({job,char:c.id,before,next,reward:id});}
// Controlled seeded drops run the preserved kill -> drop -> pickup path.
// Search a successful deterministic seed instead of inflating production odds.
p.Mn.from=()=>p.Mn.EMPTY;
const meta=JSON.parse(readFileSync('client/assets/maps/endless/map.json','utf8')),map={...meta,walk:{w:meta.collision.w,h:meta.collision.h,mask:new Uint8Array(readFileSync('client/assets/maps/endless/'+meta.collision.file))},warps:meta.warps??[],fires:meta.fires??[],lights:meta.lights??[],name:'endless',ambient:null},runtime=[];
for(const entry of cases.filter(c=>additions.some(([mob,id])=>mob===c.mob&&id===c.id))){
 const {stage,mob,id}=entry,job=r.items[id].jobs[0],monster=r.monsters[mob],weights=r.drops[mob].map(d=>p.sy(d.id,d.rate,!!monster.boss)),total=weights.reduce((a,b)=>a+b,0),ix=r.drops[mob].findIndex(d=>d.id===id),lower=weights.slice(0,ix).reduce((a,b)=>a+b,0)/total,upper=lower+weights[ix]/total,chance=1-weights.reduce((n,w)=>n*(1-w),1);
 let seed=1;while(seed<2000000&&!(p.rr(seed,mob,1,0)<chance&&p.rr(seed,mob,1,2)>=lower&&p.rr(seed,mob,1,2)<upper))seed++;assert.ok(seed<2000000,'successful deterministic seed');
 const g=mod.nativeTower(docs[job],'gear-'+job,12345,map);g.endless=null;g.script=r.stages[stage];g.stageId=stage;g.serverDrops=true;g.dropCap={mob:100,card:100,boss:{[monster.group??mob]:Math.max(1,monster.lootRolls??1)}};g.dropSeed=seed;g.groundSprite=()=>({dispose(){}});g.addFx=()=>{};
 const e=g.spawnEnemy(mob,1,false,{x:g.player.x+30,y:g.player.y});g.killEnemy(e);assert.ok(g.pickups.some(drop=>drop.ref===id),`${id} kill must create its real pickup`);assert.ok(g.dropsOut()[mob][0].includes(1));runtime.push({stage,mob,id,seed,chance});g.destroy();
}
writeFileSync(resolve(work,'fixtures.json'),JSON.stringify({docs,cases,stories:storyFixtures},null,2));
writeFileSync(resolve(work,'native.json'),JSON.stringify({ok:true,items:matrix,stages,cases,additions,runtime,scope:'controlled RNG selects each real pool entry; three solo jobs plus shared Need and grant; successful deterministic seeds exercise actual kill/pickup; not natural frequency measurement'},null,2));
console.log(JSON.stringify({ok:true,exclusive:exclusive.length,related:items.length,sources:cases.length,soloCases:cases.length*3,stories:storyFixtures.length}));process.exit(0);

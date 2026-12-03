import './native-host.mjs';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=resolve('.'),enginePath=resolve(process.env.COFFEE_ENGINE_PATH),build=resolve(dirname(enginePath),'client/build');
const shared=await import(pathToFileURL(resolve(build,'soul_linker-B1Cg7XXW.js')));
const dir=resolve(root,'var/progression-rules-test');mkdirSync(dir,{recursive:true});
let source=readFileSync(enginePath,'utf8').replaceAll('from"./client/build/','from"'+pathToFileURL(build).href+'/');
source+='\nexport const progressionQA={Pw,qw,bI,RI,Is,ng,Fu,Wc,Qr,vh,zl};\n';
const probe=resolve(dir,'engine.mjs');writeFileSync(probe,source);const {progressionQA:p}=await import(pathToFileURL(probe));
assert.equal(p.zl,15,'Wiki target-card cap');
const defaults=JSON.parse(readFileSync('probability-defaults.json','utf8')).values;
shared.localSetProbabilities({version:0,values:defaults,targetCardCap:15},'run');
let targetSkills=0,upgrades=0;
for(const def of Object.values(shared.g)){
 if(typeof def.create!=='function')continue; // Passive definitions do not cast.
 const skill=def.create();
 const aspect=skill.cardsGive('targets')?'targets':skill.countUnit()==='objetivo'&&skill.cardsGive('count')?'count':null;
 if(!aspect)continue;
 assert.equal(skill.targetCardMax(),15,def.id+' advertised cap');
 let attempts=0;
 while(skill.up[aspect]<15&&attempts++<3000){const card=skill.rollPart(0);if(card?.aspect===aspect){skill.applyUpgrade(card);upgrades++;assert.ok(skill.up[aspect]<=15,def.id+' overshoot');}}
 assert.equal(skill.up[aspect],15,def.id+' reachable +15');
 for(let i=0;i<150;i++)assert.notEqual(skill.rollPart(4)?.aspect,aspect,def.id+' must stop offering targets');
 targetSkills++;
}
assert.ok(targetSkills>20);
// Compare complete seeded card sequences with the actual pre-upgrade build.
// This exercises RNG consumption past the old cap, which tower replay depends on.
const legacy=await import(pathToFileURL(resolve(root,'var/qa-progression-legacy/client/build/soul_linker-B1Cg7XXW.js')));
shared.localSetProbabilities({version:0,values:defaults},'run');
let legacyRolls=0;
for(const [id,def] of Object.entries(legacy.g)){
 if(typeof def.create!=='function')continue;
 const old=def.create(),next=shared.g[id].create();
 legacy.eg(12345);shared.eg(12345);
 assert.equal(next.targetCardMax(),old.targetCardMax(),id+' legacy cap');
 for(let n=0;n<200;n++){
  const a=old.rollPart(n%5),b=next.rollPart(n%5);
  assert.deepEqual(b,a,id+' legacy card '+n);if(a){old.applyUpgrade(a);next.applyUpgrade(b);}legacyRolls++;
 }
}
const xp=(base,job,version=1)=>({version,values:{base,job}});
const snapshot=(exp)=>({version:0,values:defaults,...exp?{experience:exp}:{}});
shared.localSetProbabilities(snapshot(xp(2,3)),'run');const frozen=shared.localProbabilitySnapshot();
shared.localSetProbabilities(snapshot(xp(9,8)),'current');assert.deepEqual(frozen.experience.values,{base:2,job:3});
frozen.experience.values.base=10;assert.equal(shared.localProbabilitySnapshot().experience.values.base,2);
shared.localSetProbabilities(snapshot(),'run');assert.deepEqual(shared.localExperienceValues(shared.localProbabilitySnapshot().experience),{base:1,job:1});
for(const invalid of [-1,100.001,.0001,NaN,Infinity,'2',true,null])assert.throws(()=>shared.localSetProbabilities(snapshot(xp(invalid,1)),'run'),/bad/);
function settle(experience,raw={baseExp:100,jobExp:200},job='swordsman'){
 const char={...p.RI(job,false),id:'progression-qa',name:'Progression QA',job,slot:0,look:{gender:'m',hair:0,hairColor:0,cloth:0},record:{runs:0,wins:0,totalKills:0,bestTime:0,bestLevel:0,bestKills:0,totalTime:0}};
 p.ng(1);p.Fu({'characters.v1':JSON.stringify([char]),'account.v1':JSON.stringify({inventory:[],materials:{},cards:{},kafra:0,unlocks:[]})});
 const input={time:1,level:1,kills:1,bossKills:0,mvps:[],stage:'prontera',win:false,loot:[],cards:[],eggs:[],...raw,experience};
 const before=structuredClone(input),result=p.qw(char,input);assert.deepEqual(input,before,'settlement must not re-scale raw saved totals');
 return {result,char,doc:p.Wc()};
}
for(const [base,job] of [[1,1],[2,1],[1,3],[2,3],[0,0],[100,100],[.125,.333]]){
 const {result,char,doc}=settle(xp(base,job));assert.equal(result.exp,Math.round(100*base));assert.equal(result.jobExp,Math.round(200*job));
 const stored=JSON.parse(doc['characters.v1']).find(c=>c.id===char.id);assert.equal(stored.exp,char.exp);assert.equal(stored.jobExp,char.jobExp);
}
assert.equal(settle(undefined).result.exp,100,'legacy runs stay 1x');
const saved={time:1,level:1,kills:1,bossKills:0,mvpsKilled:[],stage:'prontera',runLoot:[],runCards:[],runEggs:[],charExp:{base:100,job:200},experience:xp(2,3)};
assert.deepEqual(p.bI(JSON.parse(JSON.stringify(saved))).experience,xp(2,3),'recovery uses saved rates');
assert.equal(settle(p.bI(saved).experience).result.jobExp,600);
const baseSource=readFileSync('reference/main.js','utf8'),out=readFileSync(enginePath,'utf8');
const section=(s,a,b)=>s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a)));
assert.equal(section(out,'class Pw','const JI'),section(baseSource,'class Pw','const JI'),'raw experience and penalties unchanged');
assert.equal(section(out,'gainExp(e){','leveledUp(e){'),section(baseSource,'gainExp(e){','leveledUp(e){'),'in-run upgrade EXP unchanged');
console.log(JSON.stringify({ok:true,targetSkills,targetUpgrades:upgrades,legacyCardRolls:legacyRolls,experienceCombinations:7,legacyRecovery:true,independentRates:true}));
process.exit(0);

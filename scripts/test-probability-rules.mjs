// Runs probability contracts against the real generated shared/native rules.
import './native-host.mjs';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const enginePath=resolve(process.env.COFFEE_ENGINE_PATH||resolve(root,'native-engine.mjs'));
const build=resolve(dirname(enginePath),'client/build');
const definition=JSON.parse(readFileSync(resolve(root,'probability-defaults.json'),'utf8'));
const defaults=definition.values;
const rules=await import(pathToFileURL(resolve(build,'soul_linker-B1Cg7XXW.js')));
const {localSetProbabilities:set,localCurrentProbability:current,localRunProbability:runProbability,
  localProbabilitySnapshot:snapshot,localWeightedCosmetic:weighted}=rules;
assert.equal(typeof set,'function','Generate the probability-enabled engine before running this test');

const temp=resolve(root,'var/probability-rules-test');mkdirSync(temp,{recursive:true});
let source=readFileSync(enginePath,'utf8').replaceAll('from"./client/build/','from"'+pathToFileURL(build).href+'/');
source+='\nexport const probabilityQA={sy,nc,C_,RI,db};\n';
const probe=resolve(temp,'engine.mjs');writeFileSync(probe,source);
const engine=await import(pathToFileURL(probe));
const p=engine.probabilityQA;
const snap=(values,version=1)=>({version,values:{...values}});
const approx=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-12,`${actual} != ${expected}`);
const rng=(value,fn)=>{const before=Math.random;Math.random=()=>value;try{return fn();}finally{Math.random=before;}};

assert.equal(Object.keys(defaults).length,69);
assert.deepEqual(definition.pools.map(p=>p.cosmetics.length),[31,9,9]);
set(snap(defaults,0),'run');set(snap(defaults,0));
assert.deepEqual(Array.from({length:10},(_,i)=>p.nc(i+1)),[100,100,100,100,90,80,60,40,30,20]);
assert.equal(p.C_(),4);
approx(p.sy(2201,2,false),.00015);approx(p.sy(2201,2000,false),.0003);
approx(p.sy(2201,Math.sqrt(4000),false),.000225);
approx(p.sy(1104,2,true),.05);approx(p.sy(2201,2,true),.1);approx(p.sy(2201,2000,true),.15);
approx(runProbability('drop.normalCard'),.0001);approx(runProbability('drop.bossCard'),.001);

for(const value of [0,100]){
  const values=Object.fromEntries(Object.entries(defaults).map(([k,v])=>[k,k.startsWith('gacha.weight.')?v:value]));
  set(snap(values),'run');set(snap(values));
  for(const boss of [false,true])for(const id of [1104,2201])for(const weight of [1,2,100,2000,1e6])approx(p.sy(id,weight,boss),value/100);
  assert.equal(p.C_(),value?10:0);
  assert.equal(current('refine.10'),value);assert.equal(runProbability('drop.normalCard'),value/100);
}

let invalid=0;
for(const key of Object.keys(defaults))for(const value of [null,true,'1',NaN,Infinity,-1,key.startsWith('gacha.weight.')?.5:100.001]){
  assert.throws(()=>set(snap({...defaults,[key]:value})),/bad/);invalid++;
}
for(const values of [{...defaults,unknown:1},Object.fromEntries(Object.entries(defaults).slice(1)),
  {...defaults,'drop.normalGearMin':1,'drop.normalGearMax':0},
  {...defaults,...Object.fromEntries(definition.pools[0].cosmetics.map(c=>['gacha.weight.0.'+c.id,0]))}])assert.throws(()=>set(snap(values)),/bad/);
for(const version of [-1,.5,NaN,Infinity,Number.MAX_SAFE_INTEGER+1])assert.throws(()=>set(snap(defaults,version)),/bad/);

const old=snap({...defaults,'drop.normalCard':0},41);set(old,'run');old.values['drop.normalCard']=100;
set(snap({...defaults,'drop.normalCard':100},42));
assert.equal(snapshot().version,41);assert.equal(runProbability('drop.normalCard'),0);
assert.equal(snapshot('current').version,42);assert.equal(current('drop.normalCard'),100);
const escaped=snapshot();escaped.values['drop.normalCard']=99;assert.equal(runProbability('drop.normalCard'),0);
set(JSON.parse(JSON.stringify(snapshot())),'run');assert.equal(runProbability('drop.normalCard'),0);

let weightedCases=0;
for(const pool of definition.pools){
  const ids=pool.cosmetics.map(c=>c.id),weights=Object.fromEntries(ids.map(id=>[`gacha.weight.${pool.ball}.${id}`,0]));
  weights[`gacha.weight.${pool.ball}.${ids[1]}`]=1;weights[`gacha.weight.${pool.ball}.${ids.at(-1)}`]=3;
  set(snap({...defaults,...weights}));
  for(const [roll,expected] of [[0,ids[1]],[.249999,ids[1]],[.25,ids.at(-1)],[.999999,ids.at(-1)]]){
    assert.equal(weighted(pool.ball,ids,()=>roll),expected);weightedCases++;
  }
  assert.throws(()=>weighted(pool.ball,[999999],()=>0),/bad/);
}

const character={...p.RI('swordsman',false),id:'probability-offline',name:'Probability QA',job:'swordsman',
  look:{gender:'m',hair:0,hairColor:0,cloth:0},slot:0,starterGiven:true};
const documentFor=(inventory=[],materials={})=>({'characters.v1':JSON.stringify([character]),
  'account.v1':JSON.stringify({inventory,materials,cards:{},kafra:0,unlocks:[]})});
let gachaCases=0;
for(const pool of definition.pools){
  const chosen=pool.cosmetics.at(-1).id,weights=Object.fromEntries(pool.cosmetics.map(c=>[`gacha.weight.${pool.ball}.${c.id}`,c.id===chosen?1:0]));
  for(const cardRate of [0,100]){
    const values={...defaults,...weights,[`gacha.${pool.ball}`]:cardRate};
    const reply=rng(.5,()=>engine.nativeTransaction(documentFor([],{[pool.currency]:100}),{op:'gacha',char:character.id,ball:pool.ball,count:100},{probabilities:snap(values)}));
    assert.equal(reply.got.length,100);
    if(cardRate===0){
      assert.ok(reply.got.every(g=>g.kind==='cosmetic'&&g.id===chosen));
      assert.equal(reply.got.filter(g=>g.dup).length,99);
      assert.equal(JSON.parse(reply.doc['account.v1']).materials[pool.fragment],99);
      assert.deepEqual(JSON.parse(reply.doc['cosmetics.v1']).owned,[chosen]);
    }else{
      assert.ok(reply.got.every(g=>g.kind==='card'&&pool.cards.some(c=>c.id===g.id)));
      assert.equal(Object.values(JSON.parse(reply.doc['account.v1']).cards).reduce((a,b)=>a+b,0),100);
    }
    gachaCases++;
  }
}

let refineCases=0;
for(const value of [0,100])for(const level of [0,4,9]){
  const uid='refine-fixture',gear={uid,itemId:1104,cards:[],quality:0,refine:level,affixes:[],ilvl:1,tier:1};
  const ore=p.db('weapon',level+1),values={...defaults,[`refine.${level+1}`]:value};
  const reply=rng(value?.999999:0,()=>engine.nativeTransaction(documentFor([gear],{[ore]:2}),{op:'refine',uid},{probabilities:snap(values)}));
  const account=JSON.parse(reply.doc['account.v1']);
  assert.equal(reply.ok,!!value);assert.equal(account.materials[ore],1);
  if(value)assert.equal(account.inventory[0].refine,level+1);else assert.equal(account.inventory.length,0);
  refineCases++;
}

console.log(JSON.stringify({ok:true,settings:69,invalidNumericCases:invalid,weightedCases,gachaCases,refineCases,snapshotIsolation:true}));
process.exit(0);

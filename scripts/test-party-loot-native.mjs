import './native-host.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const {nativeTransaction}=await import(pathToFileURL(resolve(process.env.COFFEE_ENGINE_PATH||'native-engine.mjs')));
const doc=JSON.parse(readFileSync('var/run-settlement-test/story-fixture.json','utf8')).before;
const character=JSON.parse(doc['characters.v1'])[0];
const rates={version:0,values:JSON.parse(readFileSync('probability-defaults.json','utf8')).values};
const profile=job=>({character:{...character,job,look:{...character.look,gender:'m'}},pets:{pets:{}}});
const row=(i,job)=>({id:'test-'+i,stage:'prontera',character_id:character.id,request:{mult:1},cap:{mob:4,card:4,boss:{}},reward_state:{
 profile:profile(job),checkpoint:{kills:{poring:30},dr:{},disc:0,et:{poring:[0,0,0]}}
}});
const original=Math.random;
const roll=(rows,value)=>{Math.random=()=>value;try{return nativeTransaction(doc,{op:'groupPool'},{group_pool:true,group_runs:rows,probabilities:rates}).pool;}finally{Math.random=original;}};
const rows=[row(0,'swordsman'),row(1,'mage'),row(2,'acolyte')];
rows[0].reward_state.checkpoint.et.poring=[0,0,30];
const chance=-Math.expm1(30*Math.log1p(-.0001/2.75));
assert.equal(roll(rows,chance/2).filter(d=>d.kind==='egg').length,1);
assert.equal(roll(rows,chance*2).filter(d=>d.kind==='egg').length,0,'three replicas must not triple the egg probability');
rows[0].reward_state.profile.pets.pets.poring={intimacy:250};
let pool=roll(rows,0);assert.deepEqual(pool.find(d=>d.kind==='egg').eligible,[1,2]);
for(const r of rows)r.reward_state.profile.pets.pets.poring={intimacy:250};
assert.equal(roll(rows,0).filter(d=>d.kind==='egg').length,0);
rows[0].reward_state.checkpoint.dr={poring:[1,1]};
pool=roll(rows,0);assert.equal(pool.filter(d=>d.kind==='gear').length,1);assert.equal(pool.filter(d=>d.kind==='card').length,1);
assert.deepEqual(pool.find(d=>d.kind==='card').need,[0,1,2]);
assert.deepEqual(pool.find(d=>d.kind==='gear').need,[0,1],'acolyte cannot Need a dagger');
assert.throws(()=>nativeTransaction(doc,{op:'groupPool'},{probabilities:rates}),/bad/);
assert.throws(()=>nativeTransaction(doc,{op:'groupGrant',group_award:pool},{probabilities:rates}),/bad/);
const rules=JSON.parse(readFileSync('client/rules.json','utf8'));
const fixtures=JSON.parse(readFileSync('var/run-settlement-test/all-stage-fixture.json','utf8')).stages;
const stages=[];
for(const [stage,fixture] of Object.entries(fixtures))if(!fixture.story){
 const mob=fixture.gear[0],definition=rules.stages[stage],members=[row(0,'mage'),row(1,'acolyte')];
 for(const [i,r] of members.entries()){
  r.stage=stage;r.cap.boss=Object.fromEntries(definition.bosses.map(b=>[rules.monsters[b.id].group??b.id,Math.max(1,rules.monsters[b.id].lootRolls??1)]));
  r.reward_state.checkpoint={kills:{[mob]:1},dr:i?{}:{[mob]:[1,0]},disc:0,et:{}};
 }
 assert.equal(roll(members,.5).filter(d=>d.kind==='gear').length,1,stage+' shared reward');stages.push(stage);
}
assert.equal(stages.length,10);
console.log(JSON.stringify({ok:true,stages,checks:['exact three-player egg probability','replicated kills do not multiply eggs','owned-pet exclusions','one shared card and gear','card Need for every member','class-specific gear Need','internal operation authorization','all ten non-story stage shared pools']}));
process.exit(0);

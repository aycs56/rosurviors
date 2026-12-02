import './native-host.mjs';
import assert from 'node:assert/strict';
import {nativeTransaction, nativeSecondJobLoadout} from '../native-engine.mjs';
import * as rules from '../client/build/soul_linker-B1Cg7XXW.js';

const first={id:'unlock-qa',name:'Unlock QA',job:'mage',slot:0,level:30,exp:0,jobLevel:50,jobExp:0,
  stats:{str:1,agi:1,vit:1,int:1,dex:1,luk:1},talents:{},look:{gender:'m',hair:0,hairColor:0,cloth:0},equipped:{},levelRules:5};
const doc=c=>({'characters.v1':JSON.stringify([c]),'account.v1':JSON.stringify({inventory:[],cards:{},kafra:0,materials:{},unlocks:[]})});
const validate=(before,next)=>nativeTransaction(before,{op:'secondJobsValidate',next});
assert.ok(validate(doc(first),doc(first)).ok);
for(const before of [doc(first),{}]) {
  for(const change of [{spec:0},{talents:{'wizard.0.s1':1}},{talents:{'swordsman.0.sword_mastery':1}}]) {
    assert.throws(()=>validate(before,doc({...first,...change})),/bad/,'Unpromoted character cannot allocate another job\'s talents/spec');
  }
}
let checked=0;
for(const job of rules.c.filter(c=>c.rank===2)) {
  const inherited=Object.values(rules.d).find(t=>t.job===job.base&&t.row===0);
  const promoted={...first,job:job.base,promotion:job.id,talents:{[inherited.id]:1}};
  const migrated=nativeTransaction(doc(promoted),{op:'secondJobsMigrate'}).doc;
  const c=JSON.parse(migrated['characters.v1'])[0];
  assert.equal(c.job,job.id);assert.equal(c.jobLevel,1);
  for(const branch of [0,1,2]) {
    const root=Object.values(rules.d).find(t=>t.job===job.id&&t.branch===branch&&t.row===0&&t.learn);
    const allocated=doc({...c,spec:branch,talents:{...c.talents,[root.id]:1}});
    assert.ok(validate(migrated,allocated).ok);
    const loadout=nativeSecondJobLoadout(allocated,c.id);
    assert.ok(loadout.learned.includes(root.learn));
    assert.equal(JSON.parse(allocated['characters.v1'])[0].talents[inherited.id],1);
    assert.throws(()=>validate(migrated,doc({...c,spec:(branch+1)%3,talents:{...c.talents,[root.id]:1}})),/bad/);
    assert.throws(()=>validate(migrated,doc({...c,spec:branch,talents:{...c.talents,[root.id]:root.maxRank+1}})),/bad/);
    checked++;
  }
}
console.log(`PASS rank-1 forgery/registration boundaries and ${checked} promoted specialization allocations with inherited talents`);
process.exit(0);

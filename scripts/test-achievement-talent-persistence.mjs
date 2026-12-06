import './native-host.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
const dir=resolve('var/pet-stage-qa');mkdirSync(dir,{recursive:true});
const engine=resolve(dir,'points-engine.mjs');
writeFileSync(engine,readFileSync('native-engine.mjs','utf8').replaceAll('from"./client/build/','from"../../client/build/')+
 '\nexport const pointsQA={init:doc=>{ng(1);Fu(doc)},qw,zP,ab,kv,It,io,it,Wc,Fu,wa,tC,CI,bb,TI,EI,Ga,Rc,vh};');
const {pointsQA:q,nativeTransaction:tx}=await import(pathToFileURL(engine));
const character={id:'points-qa',name:'QAPoints',slot:0,job:'mage',promotion:'wizard',level:50,exp:0,jobLevel:50,jobExp:0,
 levelRules:5,look:{gender:'m',hair:0,hairColor:0,cloth:0},stats:{str:1,agi:1,vit:1,int:1,dex:1,luk:1},talents:{'mage.0.firebolt_dmg':1},equipped:{},
 record:{runs:0,wins:0,totalKills:0,bestKills:0,bestTime:0,bestLevel:0},starterGiven:true};
const doc=tx({'characters.v1':JSON.stringify([character]),'account.v1':JSON.stringify({inventory:[],cards:{},materials:{},kafra:0,unlocks:[]}),
 'pets.v1':JSON.stringify({pets:{rocker:{intimacy:1000,at:1}}}),
 'achievements.v1':JSON.stringify({kills:{poring:999},totalKills:999,runs:0,wins:0,stages:[],promotions:[],jobs:[],maxLevel:0,maxJobLevel:0,perks:{},perksOff:[],seen:[],dyes:[]})}, {op:'secondJobsMigrate'}).doc;
test('achievement threshold, exact spending, limits, and save roundtrip',()=>{
 q.init(doc);const before=q.wa(),earned=q.tC(before),c=q.it('points-qa');
 q.qw(c,{time:1,level:1,kills:1,killsBy:{poring:1},mvps:[],stage:'prontera',win:false,loot:[],cards:[],eggs:[],baseExp:0,jobExp:0});
 const state=q.wa();assert.equal(state.kills.poring,1000);assert.equal(state.totalKills,1000);assert.equal(state.runs,1);
 assert.ok(q.Rc(q.Ga.find(a=>a.id==='hunt_poring'),state));assert.ok(q.Rc(q.Ga.find(a=>a.id==='kills_1000'),state));assert.ok(q.tC(state)>earned);
 const points=q.tC(state);q.EI();q.EI();assert.equal(q.tC(q.wa()),points);
 const free=q.bb(q.wa());assert.ok(q.TI('reroll'));assert.equal(q.bb(q.wa()),free-3);assert.equal(q.wa().perks.reroll,1);
 while(q.TI('reroll')){}const capped=JSON.stringify(q.wa());assert.equal(q.TI('reroll'),false);assert.equal(JSON.stringify(q.wa()),capped);
 const stored=q.Wc();q.Fu(stored);assert.equal(JSON.stringify(q.wa()),capped);assert.equal(q.tC(q.wa()),points);assert.ok(q.bb(q.wa())>=0);
});
test('current job gains and spends one talent point without consuming inherited points',()=>{
 q.init(doc);let c=q.it('points-qa');c.spec=0;q.io(c);c=q.it(c.id);
 const inherited=Object.fromEntries(Object.entries(c.talents).filter(([id])=>q.It[id].job==='mage'));
 const current=q.zP(c.job,c.jobLevel,c.talents,c.job),base=q.zP(c.job,c.jobLevel,c.talents,'mage');
 q.qw(c,{time:1,level:1,kills:0,killsBy:{},mvps:[],stage:'prontera',win:false,loot:[],cards:[],eggs:[],baseExp:0,jobExp:q.vh(c.jobLevel)});
 c=q.it(c.id);assert.equal(c.jobLevel,2);assert.equal(q.zP(c.job,c.jobLevel,c.talents,c.job),current+1);
 const talent=Object.values(q.It).find(t=>t.job===c.job&&q.ab(t,c.job,c.jobLevel,c.talents,q.kv(c)));
 assert.ok(talent);c.talents[talent.id]=(c.talents[talent.id]??0)+1;q.io(c);
 q.Fu(q.Wc());c=q.it(c.id);assert.equal(c.talents[talent.id],1);assert.equal(q.zP(c.job,c.jobLevel,c.talents,c.job),current);
 assert.equal(q.zP(c.job,c.jobLevel,c.talents,'mage'),base);
 assert.deepEqual(Object.fromEntries(Object.entries(c.talents).filter(([id])=>q.It[id].job==='mage')),inherited);
});
